import {mock,test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {allocate,column,currentTabs,holdsType,isYearlyTab,mappings,normalizeHeader,sectionRows,sourceLayout,type Sheet} from '../server/domain.js';
import {collectSourceSections} from '../server/source-sync.js';
import type {SampleType} from '../shared/configuration.js';
import type {Category,Sample} from '../shared/model.js';

// The 2027 incoming logbook: one tab per sample type, headers on row 1, and a month row before each block of 120 rows.
const goods=['Date Received','ML Number','Sample Name','Sample Name Suffix','Batch/Lot No.','Batch/Lot Size','Fill Vol./Wt.','DATE MDF','EXP DATE','Requested by','Page Number','Category','No.','RECEIVED BY','ANALYZED BY','DATE \nANALYZED','PROCEED BY / \nREAD BY','DATE \nRELEASED','STATUS','REMARKS'];
const signoff=goods.slice(13);
const tabs={
 FG:['Finished Goods',goods],
 SFG:['Semi-Finished Goods',goods],
 WS:['Water',['Date Received','Sample Name','Batch/Lot No.','Batch/Lot Size','Fill Vol./Wt.','DATE MDF','EXP DATE','Requested by','Page Number','ML Number',...signoff]],
 ST:['Product Stability',['Date Received','Sample Name','Sample Name Suffix','Type','Batch/Lot No.','Batch/Lot Size','Fill Vol./Wt.','DATE MDF','EXP DATE','Requested by','Page Number','ML Number',...signoff]],
 RM:['Raw Materials',['Date Received','Sample Name','Sample Name Suffix','Batch No.','Batch/Lot Size','Fill Vol./Wt.','DATE MDF','EXP DATE','Supplier','Sampled / Requested by','Page Number','ML Number',...signoff]],
 MIS:['Miscellaneous',['Date Received','Sample Name','Sample Name Suffix','Batch No.','Batch/Lot Size','Fill Vol./Wt.','DATE MDF','EXP DATE','Requested by','Page Number','ML Number',...signoff]]
} as Record<string,[string,string[]]>;
const incoming=Object.keys(tabs) as Category[];
const months=['JANUARY','FEBRUARY','MARCH','APRIL','MAY','JUNE','JULY','AUGUST','SEPTEMBER','OCTOBER','NOVEMBER','DECEMBER'];
const zone='Asia/Manila',at=(day:string)=>new Date(`${day}T01:00:00Z`);
const monthStart=(month:number)=>2+(month-1)*121;
function yearly(c:Category):Sheet{
 const rows:unknown[][]=Array.from({length:1453},()=>[]);rows[0]=[...tabs[c][1]];
 months.forEach((month,i)=>rows[monthStart(i+1)-1]=[`${month} 2027`]);
 return {id:100+incoming.indexOf(c),name:tabs[c][0],rows,merges:[],rowCount:rows.length};
}
function december():Sheet{
 const rows:unknown[][]=[[],[],[]],merges:string[]=[];
 for(const c of incoming){const m=mappings[c];rows[1][m.start]=m.title;m.headers.forEach((header,i)=>rows[2][m.start+i]=header);merges.push(m.merge);}
 return {id:1,name:'December 2026',rows,merges,rowCount:403};
}
const book=()=>[december(),...incoming.map(yearly)];
const tab=(sheets:Sheet[],c:Category)=>sheets.find(s=>s.name===tabs[c][0])!;
function put(s:Sheet,c:Category,row:number,sequence:number){
 const {fields}=sourceLayout(s,c),values:unknown[]=[];
 values[fields.received]='01/02/2027';values[fields.name]='Example sample';values[fields.batch]='B1';values[fields.ml]=`ML-${c}-27-${String(sequence).padStart(4,'0')}`;
 s.rows[row-1]=values;
}

if(!process.execArgv.includes('--experimental-test-module-mocks')){
 test('December 2026 still uses its monthly tab',()=>{for(const c of incoming)assert.equal(allocate(book(),c,at('2026-12-31'),zone).sheet.name,'December 2026');});
 test('every field maps to its own header in each yearly tab',()=>{
  const key=(value:unknown)=>normalizeHeader(value).replace('batchlotno','batchno').replace('sampledrequestedby','requestedby');
  for(const c of incoming){const layout=sourceLayout(yearly(c),c);assert.deepEqual([layout.start,layout.header,layout.first],[0,1,2]);for(const [field,i] of Object.entries(layout.fields))assert.equal(key(tabs[c][1][i]),key(mappings[c].headers[mappings[c].fields[field]]),`${c} ${field}`);}
 });
 test('new samples go into the current month block and numbering continues across months',()=>{
  for(const c of incoming){
   const sheets=book(),s=tab(sheets,c);
   const first=allocate(sheets,c,at('2027-01-01'),zone);
   assert.deepEqual([first.sheet.name,first.row,first.ml],[s.name,3,`ML-${c}-27-0001`]);
   put(s,c,3,1);
   assert.equal(allocate(sheets,c,at('2027-01-31'),zone).row,4);
   const february=allocate(sheets,c,at('2027-02-01'),zone);
   assert.deepEqual([february.row,february.ml],[monthStart(2)+1,`ML-${c}-27-0002`]);
   assert.equal(allocate(sheets,c,at('2027-12-31'),zone).row,monthStart(12)+1);
  }
 });
 test('a full month block never spills into the next month',()=>{
  const sheets=book(),s=tab(sheets,'FG');
  for(let row=3;row<monthStart(2);row++)put(s,'FG',row,row-2);
  assert.throws(()=>allocate(sheets,'FG',at('2027-01-31'),zone),/No verified empty data row/);
  assert.equal(allocate(sheets,'FG',at('2027-02-01'),zone).ml,'ML-FG-27-0121');
 });
 test('month rows are not samples and samples above the first month row are refused',()=>{
  const sheets=book(),s=tab(sheets,'WS');
  assert.equal(sectionRows(s,'WS',undefined,sourceLayout(s,'WS')).some(row=>row.occupied),false);
  s.rows.splice(1,0,[]);put(s,'WS',2,1);
  assert.throws(()=>allocate(sheets,'WS',at('2027-01-02'),zone),/above the first month row/);
 });
 test('changed headers, merged cells and repeated or missing month rows block writes',()=>{
  const attempt=(change:(s:Sheet)=>void)=>()=>{const sheets=book();change(tab(sheets,'RM'));return allocate(sheets,'RM',at('2027-01-02'),zone);};
  assert.throws(attempt(s=>{s.rows[0][1]='Renamed';}),/approved Raw Material headers: Sample Name/);
  assert.throws(attempt(s=>{s.rows[0][2]='Sample Name';}),/approved/);
  assert.throws(attempt(s=>{s.merges=['A5:B5'];}),/merged/);
  assert.throws(attempt(s=>{s.rows[50]=['JANUARY 2027'];}),/repeated or out of order/);
  assert.throws(attempt(s=>{s.rows[1]=[];}),/current-month/);
 });
 test('each yearly tab is read only for its own sample type',()=>{
  const types=[...incoming,'EM'].map(id=>({id,name:id==='EM'?'Environmental Monitoring':tabs[id][0],register:id==='EM'?'environmental':'incoming',layout:{...mappings[id],acceptedTitles:[],extraMerges:[]}} as unknown as SampleType));
  const sheets=book().slice(1);
  for(const c of incoming)put(tab(sheets,c),c,3,1);
  for(const type of types.slice(0,-1))assert.equal(currentTabs(sheets,type.id,type,at('2027-01-02'),zone).length,1);
  assert.equal(sheets.some(s=>holdsType(s,'EM',types.at(-1))),false);
  const result=collectSourceSections(sheets,types,zone,(s,type,row,values,layout)=>({ml:values[layout.fields.ml],category:type.id}) as Sample,at('2027-01-02'));
  assert.deepEqual(result.errors,[]);
  assert.deepEqual(result.records.map(r=>r.ml).sort(),incoming.map(c=>`ML-${c}-27-0001`).sort());
 });
 test('other tabs are not mistaken for a yearly tab',()=>{
  assert.equal(isYearlyTab(december()),false);
  assert.equal(isYearlyTab({name:'Home',rows:[['Date Received']]}),false);
 });
 test('saving through Google with isolated module mocks',()=>{
  execFileSync(process.execPath,['--experimental-test-module-mocks','--import','tsx','--test',fileURLToPath(import.meta.url)],{env:{...process.env,NODE_TEST_CONTEXT:undefined,TSX_DISABLE_CACHE:'1'},encoding:'utf8'});
 });
}else{
 // Runs the real intake code and the real Sheets client against an in-memory workbook.
 const id='yearly-logbook-test',url=`https://docs.google.com/spreadsheets/d/${id}/edit`;
 const sheets=[...book(),{id:900,name:'Home',rows:[['Dashboard']],merges:[],rowCount:20}];
 const requests:string[]=[],submissions=new Map<string,any>(),samples=new Map<string,Sample>();
 const position=(cell:string)=>{const [,letters,row]=cell.match(/^([A-Z]+)(\d+)$/)!;return {column:[...letters].reduce((n,c)=>n*26+c.charCodeAt(0)-64,0)-1,row:Number(row)-1};};
 async function request({url,method,data}:{url:string;method:string;data?:any}){
  const path=decodeURIComponent(url.split('/spreadsheets/')[1]);
  if(!path.includes('/values/'))return {data:{properties:{title:'Logbook'},sheets:sheets.map(s=>({properties:{sheetId:s.id,title:s.name,gridProperties:{rowCount:s.rowCount,columnCount:s.name==='December 2026'?186:Math.max(...s.rows.map(r=>r.length))}},merges:s.merges.map(m=>{const [a,b]=m.split(':').map(position);return {startColumnIndex:a.column,startRowIndex:a.row,endColumnIndex:b.column+1,endRowIndex:b.row+1};})}))}};
  const [,name,range]=path.match(/\/values\/'(.+)'!([A-Z0-9:]+)\?/)!,[from,to=from]=range.split(':').map(position),s=sheets.find(s=>s.name===name)!;
  requests.push(`${method} ${name}!${range}`);
  if(method==='PUT'){(s.rows[from.row]??=[])[from.column]=data.values[0][0];return {data:{}};}
  return {data:{values:s.rows.slice(from.row,to.row+1).map(row=>Array.from({length:to.column-from.column+1},(_,i)=>String(row[from.column+i]??'')))}};
 }
 async function query(sql:string,args:any[]=[]){
  if(sql.startsWith('SELECT * FROM submissions')||sql.startsWith('SELECT workbook,category,state'))return {rows:submissions.has(args[0])?[structuredClone(submissions.get(args[0]))]:[]};
  if(/^SELECT (id,)?ml(,data)? FROM submissions WHERE workbook/.test(sql))return {rows:[...submissions.values()].filter(r=>r.category===args[1]&&r.ml&&r.state!=='complete').map(r=>structuredClone(r))};
  if(sql.startsWith('INSERT INTO submissions')){const [key,payload_hash,workbook,category,state,ml,data]=args;submissions.set(key,{id:key,payload_hash,workbook,category,state,ml,data:JSON.parse(data)});return {rows:[]};}
  if(sql.startsWith('UPDATE submissions')){const row=submissions.get(args.at(-1));row.state=sql.match(/state='(\w+)'/)![1];if(args.length>1)row.data=JSON.parse(args[0]);return {rows:[]};}
  if(sql.startsWith('SELECT id,data FROM samples'))return {rows:[]};
  if(sql.startsWith('INSERT INTO samples')){samples.set(args[1],JSON.parse(args[2]));return {rows:[]};}
  throw new Error(`Unexpected SQL: ${sql}`);
 }
 const types=incoming.map(c=>({id:c,name:tabs[c][0],active:true,order:0,register:'incoming',fields:['received','name','batch'].map(key=>({key,label:key,type:'text',active:true,required:true})),layout:{...mappings[c],acceptedTitles:[],extraMerges:[]},numbering:{prefix:`ML-${c}`,separator:'-',yearDigits:2,padding:4},legacyNumbering:[],applicability:'managed',applicabilitySheet:c}));
 const managed={revision:1,value:{general:{timezone:zone},sampleTypes:types,products:[],lookups:[]}};
 const settings:Record<string,unknown>={connections:{incoming:url,environmental:'',writesEnabled:true,reservationsReconciled:true,manualIntakeCoordinated:true}};
 mock.module('google-auth-library',{namedExports:{GoogleAuth:class{async getClient(){return {request};}}}});
 mock.module(new URL('../server/db.js',import.meta.url),{namedExports:{demo:false,db:{query},locked:(_:string,run:()=>unknown)=>run(),tryLocked:(_:string,run:()=>unknown)=>run(),audit:async()=>{},setting:async(key:string,fallback:unknown)=>settings[key]??fallback,setSetting:async()=>{}}});
 mock.module(new URL('../server/configuration.js',import.meta.url),{namedExports:{getConfiguration:async()=>managed,sourceTypes:async()=>types,saveConfiguration:async()=>managed}});
 mock.timers.enable({apis:['Date'],now:at('2027-01-02')});
 const intake=await import('../server/samples.js');
 test('a prepared sample of every type is saved and confirmed in its own tab',async()=>{
  for(const c of incoming)for(const sequence of [1,2]){
   const key=`${c}-${sequence}`,input={submissionId:key,category:c,fields:{received:'2027-01-02',name:'Example sample',batch:`B${sequence}`}};
   await intake.prepareSample('Analyst',input,'batch',sequence);
   const sample=await intake.commitPreparedSample(key,'Analyst'),row=2+sequence,ml=`ML-${c}-27-000${sequence}`;
   assert.equal(submissions.get(key).state,'complete',c);
   assert.deepEqual([sample.ml,sample.name,sample.batch,sample.source.sheet,sample.source.row],[ml,'Example sample',`B${sequence}`,tabs[c][0],row]);
   const s=tab(sheets,c),{fields,end}=sourceLayout(s,c);
   assert.equal(s.rows[row-1][fields.ml],ml);assert.equal(s.rows[row-1][fields.receivedBy],'Analyst');
   assert.equal(sample.source.range,`A${row}:${column(end)}${row}`);
  }
  assert.equal(sheets[0].rows.length,3,'December stays untouched');
  assert.equal(requests.some(r=>r.includes('Home!')),false);
 });
}
