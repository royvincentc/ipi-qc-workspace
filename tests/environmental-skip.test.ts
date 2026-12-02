import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp} from 'node:fs/promises';
import path from 'node:path';
import {resultIssues,overallAnalystRemarks} from '../shared/model.js';
process.env.DEMO_MODE='true';process.env.DEMO_DB_PATH=await mkdtemp(path.resolve('.data/skip-test-'));
process.env.PRIVATE_STORAGE=await mkdtemp(path.resolve('tmp/skip-storage-'));
const {db,migrate,close}=await import('../server/db.js');
const {getConfiguration,saveConfiguration}=await import('../server/configuration.js');
const {publishEnvironmentalProfile}=await import('../server/environmental.js');
const {resolveReportSetup,createAutomaticDraft,getDraft,saveDraft}=await import('../server/reports.js');
const {equipmentSelectionSchema}=await import('../shared/environmental.js');
const {reportRows}=await import('../server/template.js');
await migrate();after(close);
const actor={email:'fixture@example.test',name:'Fixture Analyst',role:'administrator' as const};
test('skipped points are pre-marked N/A per method and one-method equipment types are selectable',async()=>{
 const current=await getConfiguration(),config=structuredClone(current.value);
 config.products.push({id:'skip-product',name:'Fixture Skip Product',category:'EM',code:'',active:true,aliases:[]});
 for(const id of ['SPC','MY']){const item=config.tests.find(t=>t.id===id)!;if(!item.categories.includes('EM'))item.categories.push('EM');}
 if(!config.tests.some(t=>t.id==='ACCUPOINT'))config.tests.push({...config.tests.find(t=>t.id==='SPC')!,id:'ACCUPOINT',name:'Accupoint',reportLabel:'Accupoint',shortName:'Accupoint',sheetHeader:'',sheetColumn:null,unit:'RLU',categories:['EM'],active:true});
 await saveConfiguration(config,current.revision,actor.email);
 const template={id:'skip-layout',name:'Skip fixture',category:'EM',family:'environmental-grouped-5c',verified:true,revision:'layout-1',path:'unused.docx',manifest:{tokens:['tests','test','location','criterion','value','remarks'],requiredFields:['analysisDate']}};
 const sample={id:'skip-sample',ml:'ML-EM-26-0002',name:'Fixture Skip Product',batch:'FIXTURE',received:'2026-10-09',category:'EM',context:'Regular',status:'',remarks:'',fields:{facility:'PF1',area:'Filling'},source:{fingerprint:'source-skip',observedAt:'2026-10-09',raw:[]}};
 const row={test:'SPC',label:'SPC',type:'numeric',location:'Nozzle 4',unit:'cfu/mL',criterion:'Not more than 100 cfu/mL',source:'skip-evidence',sourceLocation:'Table 1',date:'2026-10-01',dateBasis:'owner-confirmed',revision:'row-1'};
 await db.query('INSERT INTO files(id,data) VALUES($1,$2)',['skip-evidence',JSON.stringify({kind:'reference'})]);
 await db.query('INSERT INTO templates(id,data) VALUES($1,$2)',[template.id,JSON.stringify(template)]);
 await db.query('INSERT INTO samples(id,data) VALUES($1,$2)',[sample.id,JSON.stringify(sample)]);
 const accupoint={id:'accupoint',name:'Accupoint',method:'accupoint',mode:'surface',templateId:template.id,templateRevision:template.revision,instances:[{...row,test:'ACCUPOINT',label:'Accupoint',unit:'RLU',criterion:'Not more than 100 RLU'}]};
 const spcmy={id:'spcmy',name:'SPCMY',method:'spc-my',mode:'surface',templateId:template.id,templateRevision:template.revision,instances:[row,{...row,test:'MY',label:'MY',criterion:'Not more than 30 cfu/mL'}]};
 const base={name:'Fixture skip',productId:'skip-product',product:sample.name,facility:'PF1',area:'Filling',context:'Regular',equipmentSet:'Nozzle',effectiveFrom:'2026-10-01',evidenceIds:['skip-evidence']};
 await publishEnvironmentalProfile({...base,outputs:[accupoint,spcmy]},actor.email);
 // Hose is defined for SPCMY only.
 await publishEnvironmentalProfile({...base,name:'Fixture hose',equipmentSet:'Hose',outputs:[{...spcmy,instances:spcmy.instances.map(i=>({...i,location:'Hose 1'}))}]},actor.email);
 const catalog=(await resolveReportSetup(sample.id,{},true)).environmental!.equipment!;
 const hose=catalog.items.find(i=>i.id==='hose')!;assert.equal(hose.issue,undefined,'a type defined for one method is selectable');
 assert.deepEqual(hose.parameters.map(p=>p.method),['spc-my','spc-my']);
 const select=(extra:object,equipment=[{id:'nozzle',quantity:5}])=>({equipmentRevision:catalog.revision,equipment,...extra});
 const members=async(selection:object)=>{const primary=await createAutomaticDraft(sample.id,actor,selection);return Promise.all(primary.environmentalSession!.members.map(m=>getDraft(m.draftId)));};
 const na=(draft:Awaited<ReturnType<typeof getDraft>>)=>draft.results.filter(r=>r.state==='not_tested'&&r.reason==='N/A').map(r=>r.location!);
 assert.equal(equipmentSelectionSchema.safeParse({skip:{accupoint:Array(301).fill('x')}}).success,false);

 // Absent skip: nothing is pre-marked.
 const plain=await members(select({}));assert.deepEqual(plain.map(na),[[],[]]);assert.equal(plain[0].environmentalSnapshot!.equipment!.skip,undefined);

 // Herbycin-like: all points SPCMY, only some Accupoint (case, spacing and unknown labels tolerated).
 const herbycin=await members(select({skip:{accupoint:['nozzle 3',' NOZZLE  4 ','Nozzle 5','No such point']}}));
 assert.deepEqual(na(herbycin[0]),['Nozzle 3','Nozzle 4','Nozzle 5']);assert.deepEqual(na(herbycin[1]),[]);
 assert.deepEqual(herbycin[0].environmentalSnapshot!.equipment!.skip,{accupoint:['nozzle 3',' NOZZLE  4 ','Nozzle 5','No such point']});
 assert.equal(herbycin[0].results.length,5,'every point stays in the report');
 assert.deepEqual(reportRows(herbycin[0],template as any).filter(r=>r.value==='————').map(r=>r.location),['Nozzle 3','Nozzle 4','Nozzle 5'],'N/A points print as em-dashes');
 assert.deepEqual(na(herbycin[1]),[]);
 assert.equal(overallAnalystRemarks(herbycin[0]),'');
 const accupointDone=await saveDraft(herbycin[0].id,herbycin[0].revision,herbycin[0].results.map(r=>r.state==='not_tested'?r:{...r,state:'entered' as const,value:'5',unit:'RLU'}),herbycin[0].fields,actor.email);
 assert.deepEqual(resultIssues(accupointDone),[]);assert.equal(overallAnalystRemarks(accupointDone),'Passed','N/A points do not block the overall remark');
 const failedOne=await saveDraft(accupointDone.id,accupointDone.revision,accupointDone.results.map(r=>r.location==='Nozzle 1'?{...r,value:'500'}:r),accupointDone.fields,actor.email);
 assert.match(overallAnalystRemarks(failedOne),/^Failed in Accupoint for Nozzle 1/);

 // Disjoint subsets per method; the shared snapshot is identical.
 const disjoint=await members(select({skip:{accupoint:['Nozzle 1','Nozzle 2'],spcmy:['Nozzle 3','Nozzle 4','Nozzle 5']}}));
 assert.deepEqual(na(disjoint[0]),['Nozzle 1','Nozzle 2']);assert.deepEqual([...new Set(na(disjoint[1]))],['Nozzle 3','Nozzle 4','Nozzle 5']);assert.equal(na(disjoint[1]).length,6);

 // Skipping every point of a method is still allowed.
 const all=await members(select({skip:{accupoint:['Nozzle 1','Nozzle 2','Nozzle 3','Nozzle 4','Nozzle 5']}}));assert.equal(na(all[0]).length,5);assert.equal(overallAnalystRemarks(all[0]),'');

 // One-method-only type: Hose gets SPCMY rows only; Accupoint keeps the nozzle rows.
 const mixed=await members(select({},[{id:'nozzle',quantity:2},{id:'hose',quantity:1}]));
 assert.deepEqual(mixed.map(d=>d.results.filter(r=>r.location==='Hose 1').length),[0,2]);assert.deepEqual(mixed.map(d=>d.results.length),[2,6]);
 // Without any Accupoint definition among the selected types there is nothing to pair.
 await assert.rejects(createAutomaticDraft(sample.id,actor,select({},[{id:'hose',quantity:1}])),/approved Accupoint definition/);
});
