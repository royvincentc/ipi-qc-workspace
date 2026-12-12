import {reportDateRange} from './report-dates.js';
import {environmentalProductKey} from './environmental-routing.js';
// Frozen migration defaults. Runtime catalogs are served by the configuration service.
export const categories:Record<string,string> = {SFG:'Semi-Finished Goods',FG:'Finished Goods',WS:'Water',RM:'Raw Material',ST:'Product Stability',MIS:'Miscellaneous',EM:'Environmental Monitoring'} as const;
export type Category = string;
export type Role = 'administrator'|'analyst'|'viewer';
export interface User {email:string;name:string;role:Role}
export interface Source {spreadsheetId:string;sheetId:number;sheet:string;section:string;row:number;range:string;fingerprint:string;observedAt:string;url:string;mappingRevision:string;raw:unknown[];active?:boolean}
export interface Sample {configurationRevision?:number;categoryLabel?:string;id:string;category:Category;ml:string;name:string;batch:string;received:string;status:string;remarks:string;context:string;source:Source;fields:Record<string,string>;duplicate?:boolean}
export interface Criterion {test:string;label:string;type:'numeric'|'finding';unit:string;criterion:string;source:string;sourceLocation:string;date:string;dateBasis:'release'|'analysis'|'owner-confirmed';revision:string;stage?:string;location?:string;replicate?:string;channel?:'active-air'|'passive-air';instanceId?:string;block?:string}
export interface Specification {active?:boolean;previousId?:string;id:string;product:string;category:Category;context:string;revision:string;tests:Criterion[];issues:string[];source:string}
export interface ResultSource {spreadsheetId:string;url:string;sheetId:number;sheet:string;row:number;range:string;fingerprint:string;observedAt:string;ml:string;raw:string[];remarks?:string;analyst?:string}
export interface Result {test:string;location?:string;stage?:string;replicate?:string;channel?:'active-air'|'passive-air';instanceId?:string;block?:string;state:'not_entered'|'not_tested'|'entered';value:string;sourceValue?:string;sourceHeader?:string;qualifier:''|'='|'<'|'<='|'Nmt';unit:string;reason:string;remarks:string;remarkMode?:'automatic'|'manual'}
export interface Draft {configurationRevision?:number;configurationSnapshot?:import('./configuration').Configuration;templateSnapshot?:Template;environmentalSnapshot?:import('./environmental.js').EnvironmentalSnapshot;id:string;sampleId:string;sample:Sample;specification:Specification;templateId:string;templateRevision:string;revision:number;results:Result[];resultSource?:ResultSource;resultLookup?:'matched'|'not_found'|'demo';fields:Record<string,string>;updatedAt:string;analyst:string}
export type DraftSummary=Pick<Draft,'id'|'revision'|'updatedAt'> & {sample:Pick<Sample,'name'|'ml'>;outputName?:string;sessionId?:string};
export interface Draft {environmentalSession?:{id:string;members:{draftId:string;outputId:string;name:string;method:'accupoint'|'spc-my'|'microbial'}[]}}
export interface EnvironmentalSessionReview {id:string;members:{draftId:string;name:string;method:string;revision:number;issues:string[]}[]}
export interface TemplateManifest extends Record<string,unknown>{appliesToProducts?:string[];defaultForCategory?:boolean;rowGrouping?:{mergeColumns:number[]};blocks?:Record<string,{mergeColumns:number[]}>}
export interface Template {id:string;name:string;family:string;category:Category;revision:string;path:string;manifest:TemplateManifest;verified:boolean;demo?:boolean;active?:boolean}
export interface ReportSetup {sample:Sample;specification:Specification;template?:Omit<Template,'path'>;applicableTests:string[];prefilledFields:Record<string,string>;productOptions?:{id:string;name:string}[];layoutResolution?:import('./environmental.js').LayoutResolution;environmental?:import('./environmental.js').EnvironmentalSetup}
export const testLabels:Record<string,string>={SPC:'Standard Plate Count (SPC)',MY:'Molds and Yeast',PA:'P.aeruginosa',SA:'S.aureus',CA:'C.albicans',EC:'E. coli',SAL:'Salmonella',ENT:'Enterobacteriaceae',COL:'Coliform'};
/** The workbook uses short IDs; reports show the organism names. */
export function reportTestLabel(test:string,fallback=''){
 const labels:Record<string,string>={PA:'P.aeruginosa',SA:'S.aureus',CA:'C.albicans',EC:'E.coli',SAL:'Salmonella',ENT:'Enterobacteriaceae'};
 return labels[test]||fallback||testLabels[test]||test;
}
export function resultKey(r:Pick<Result,'test'|'location'|'stage'|'replicate'|'instanceId'>){return r.instanceId||[r.test,r.location||'',r.stage||'',r.replicate||''].join('|');}
export function microbiologyLimit(test:string,criterion?:string){if(criterion!==undefined)return (/^\s*Nmt\b/i.test(criterion)||(['SPC','MY'].includes(test)&&/^\s*Not\s+more\s+than\s*\d/i.test(criterion)))?criterion.trim():undefined;return test==='SPC'?'Nmt 100 cfu/mL':test==='MY'||test==='ENT'?'Nmt 10 cfu/mL':undefined;}
export function microbiologyResultLimit(test:Criterion){return 'Nmt 10 '+(test.unit||'cfu/mL');}
export function fixedResultLimit(test:Criterion,category?:string,surfaceSpcMy=false){
 if(test.test==='SPC'||test.test==='MY')return microbiologyResultLimit(test);
 const limit=microbiologyLimit(test.test,test.criterion);
 return limit&&(surfaceSpcMy||['SFG','FG','ST','MIS'].includes(category||'')?microbiologyResultLimit(test):limit);
}
const numericAcceptanceLimit=(criterion:string)=>criterion.match(/^\s*(?:Nmt|Not\s+more\s+than)\s+((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)(?=\s|$)/i);
export function hasAutomaticAnalystRemark(test:Criterion){
 return test.type==='finding'?/^(positive|negative)$/i.test(test.criterion.trim()):Boolean(numericAcceptanceLimit(test.criterion));
}
export function suggestedAnalystRemark(test:Criterion,r:Result):string{
 if(r.state!=='entered')return '';
 if(test.type==='finding')return ['Positive','Negative'].includes(r.value)&&['positive','negative'].includes(test.criterion.trim().toLowerCase())?(r.value.toLowerCase()===test.criterion.trim().toLowerCase()?'Passed':'Failed'):'';
 const limit=numericAcceptanceLimit(test.criterion);
 if(!limit)return '';
 if(/^\s*(?:TNTC|too\s+numerous\s+to\s+count)\b/i.test(r.value))return 'Failed';
 const maximum=Number(limit[1].replace(/,/g,''));
 if(r.qualifier==='Nmt')return 10<=maximum?'Passed':'Failed';
 if(r.qualifier!==''&&r.qualifier!=='=')return '';
 if(!/^\d+(?:\.\d+)?$/.test(r.value.trim()))return '';
 // Actual results at the standard's boundary fail in the requested workflow.
 return Number(r.value)<maximum?'Passed':'Failed';
}
/** Source text is evidence: normalize recognized values only for the existing evaluator. */
export function automaticAnalystRemark(test:Criterion,r:Result):string{
 if(!hasAutomaticAnalystRemark(test))return '';
 if(r.state!=='entered'||(!r.value.trim()&&r.qualifier!=='Nmt'))return '';
 let normalized=r;
 if(r.sourceValue!==undefined&&r.value===r.sourceValue&&r.qualifier===''){
  if(test.type==='finding'){
   const finding=r.value.trim().toLowerCase();
   if(finding==='positive'||finding==='negative')normalized={...r,value:finding==='positive'?'Positive':'Negative'};
  }else{
   const value=r.value.trim().match(/^((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)\s*(.*)$/);
   const unit=(text:string)=>text.toLowerCase().replace(/\s+/g,'');
   if(value&&(!value[2]||unit(value[2])===unit(test.unit)))normalized={...r,value:value[1].replace(/,/g,'')};
  }
 }
 // Owner-requested fallback applies only to entered results the evaluator cannot interpret.
 return suggestedAnalystRemark(test,normalized)||'Passed';
}
export function updateResultRemark(test:Criterion,original:Result,patch:Partial<Result>):Result{
 const next={...original,...patch};
 const mode=patch.remarkMode??('remarks' in patch?'manual':original.remarkMode||(original.remarks?'manual':'automatic'));
 return {...next,remarkMode:mode,remarks:mode==='automatic'?automaticAnalystRemark(test,next):next.remarks};
}
export const evaluationRemark='————';
export function isEvaluationMonitoring(d:Pick<Draft,'sample'|'environmentalSnapshot'>){
 if(d.sample?.category!=='EM'&&!d.environmentalSnapshot)return false;
 return ['herbycinsyrup','herbycincoolingmouthspray','herbycinmouthspray','drwongsappledrink','drwongsapplefruitjuice'].includes(environmentalProductKey(d.environmentalSnapshot?.profile?.product||d.sample?.name||''));
}
export function initializeResultRemarks(d:Pick<Draft,'sample'|'specification'|'results'|'environmentalSnapshot'>):Result[]{
 if(isEvaluationMonitoring(d))return d.results.map(r=>({...r,remarks:evaluationRemark,remarkMode:'automatic'}));
 return d.results.map(r=>{
  const test=d.specification.tests.find(t=>resultKey(t)===resultKey(r));
  return test?updateResultRemark(test,r,{remarkMode:r.remarkMode||(r.remarks?'manual':'automatic')}):r;
 });
}
export function overallAnalystRemarks(d:Pick<Draft,'sample'|'specification'|'results'|'environmentalSnapshot'>):string{
 if(isEvaluationMonitoring(d))return 'FOR EVALUATION';
 const output=d.environmentalSnapshot?.output;
 // Swab points marked N/A are neither passed nor failed; they must not block the overall remark.
 const applicable=(r?:Result)=>!r||!isSwabNotApplicable(d,r);
 if(output?.mode==='surface'&&['accupoint','spc-my'].includes(output.method)){
  const rows=d.specification.tests.map(t=>({test:t,result:d.results.find(r=>resultKey(r)===resultKey(t))})).filter(({result:r})=>applicable(r));
  const failed=rows.filter(({result:r})=>r?.state==='entered'&&r.remarks.trim().toLowerCase()==='failed').map(({test:t})=>`Failed in ${t.label}${t.location?' for '+[t.location,t.stage,t.replicate,t.channel].filter(Boolean).join(' · '):''}`);
  if(failed.length)return failed.length===1?failed[0]:failed.slice(0,-1).join(', ')+', and '+failed[failed.length-1];
  return rows.length&&rows.every(({result:r})=>r?.state==='entered'&&r.remarks.trim().toLowerCase()==='passed')?'Passed':'';
 }
 const rows=d.specification.tests.map(t=>({test:t,result:d.results.find(r=>resultKey(r)===resultKey(t))}));
 const failed=[...new Set(rows.filter(({result:r})=>r?.state==='entered'&&r.remarks.trim().toLowerCase()==='failed').map(({test:t})=>t.label))];
 if(failed.length)return 'Failed in '+failed.join(', ');
 return rows.length&&rows.every(({result:r})=>r?.state==='entered'&&r.remarks.trim().toLowerCase()==='passed')?'PASSED':'';
}
export function isSurfaceSpcMy(d:Pick<Draft,'environmentalSnapshot'>){return d.environmentalSnapshot?.output.mode==='surface'&&d.environmentalSnapshot.output.method==='spc-my';}
export function isEnvironmentalSample(sample:Pick<Sample,'category'|'ml'>){
 return sample.category==='EM'||/^ML-EM-\d{2}-\d{4}$/i.test(sample.ml?.trim());
}
// Categories whose report cc line needs the analyst to pick one value.
export const ccChoices:Partial<Record<string,{key:string;label:string;options:{value:string;label:string}[]}>>={
 SFG:{key:'ccPf',label:'cc: production floor',options:[{value:'PF1',label:'PF1'},{value:'PF2',label:'PF2'}]},
 ST:{key:'ccLab',label:'cc: QC-FP lab',options:[{value:'1',label:'Lab 1'},{value:'2',label:'Lab 2'}]},
};
// Fixed report cc line per category. Empty keeps the template's own line (or the choice is still missing).
export function reportCcLine(d:Pick<Draft,'sample'|'fields'>):string{
 if(!d.sample)return '';
 const category=isEnvironmentalSample(d.sample)?'EM':d.sample.category,choice=ccChoices[category];
 const picked=choice?.options.find(o=>o.value===d.fields[choice.key])?.value;
 if(category==='SFG')return picked?`cc. File, ${picked}, QAD`:'';
 if(category==='ST')return picked?`cc. File, QC-FP (Lab ${picked})`:'';
 return category==='FG'?'cc. File':category==='RM'||category==='EM'?'cc. File, QAD':'';
}
export function missingCcChoice(d:Pick<Draft,'sample'|'fields'>):string{
 const choice=d.sample&&ccChoices[d.sample.category];
 return choice&&!reportCcLine(d)?`Choose ${choice.options.map(o=>o.label).join(' or ')} for the cc line`:'';
}
export function canMarkSwabNotApplicable(d:Pick<Draft,'sample'|'environmentalSnapshot'>,r:Pick<Result,'test'|'location'|'channel'>){
 return ['ACCUPOINT','SPC','MY'].includes(r.test)&&Boolean(r.location)&&!r.channel&&(d.environmentalSnapshot?d.environmentalSnapshot.output.mode==='surface':Boolean(d.sample&&isEnvironmentalSample(d.sample)));
}
export function isSwabNotApplicable(d:Pick<Draft,'sample'|'environmentalSnapshot'>,r:Result){
 return r.state==='not_tested'&&r.reason==='N/A'&&canMarkSwabNotApplicable(d,r);
}
export function zeroCountResult(test:Criterion){return `0 ${test.unit||'cfu/mL'}`;}
/** TNTC is a complete count result: no number, no unit suffix. */
export const isTntc=(value:string)=>/^\s*(?:TNTC|too\s+numerous\s+to\s+count)\s*$/i.test(value);
export function resultDisplayValue(test:Criterion,r:Result,category?:string,surfaceSpcMy=false){
 const value=r.value.trim();
 if(test.type==='numeric'&&isTntc(value))return 'TNTC';
 if(test.test==='SPC'||test.test==='MY'){
  const zero=value.match(/^0+(?:\.0+)?\s*(.*)$/);
  const unit=(text:string)=>text.toLowerCase().replace(/\s+/g,'');
  if((r.qualifier===''||r.qualifier==='=')&&zero&&(!zero[1]||unit(zero[1])===unit(test.unit)))return category==='EM'||surfaceSpcMy?zeroCountResult(test):microbiologyResultLimit(test);
 }
 if(r.sourceValue!==undefined&&r.value===r.sourceValue)return r.sourceValue;
 const limit=fixedResultLimit(test,category,surfaceSpcMy);
 if(limit&&r.qualifier==='Nmt')return limit;
 if(limit&&value&&(r.qualifier===''||r.qualifier==='='))return test.unit&&value.toLocaleLowerCase().endsWith(test.unit.toLocaleLowerCase())?value:`${value} ${test.unit}`.trim();
 return [test.test==='ACCUPOINT'&&r.qualifier==='='?'':r.qualifier,r.value,r.unit].filter(Boolean).join(' ');
}
export function resultIssues(d:Draft):string[]{
 const issues:string[]=[];
 for(const t of d.specification.tests){const r=d.results.find(x=>resultKey(x)===resultKey(t));const label=[t.label,t.location,t.stage].filter(Boolean).join(' · ');
  if(!t.criterion||!t.source||!t.date) issues.push(`${label}: unresolved criterion source`);
  if(r&&isSwabNotApplicable(d,r))continue;
  if(!r||r.state!=='entered') {issues.push(`${label}: result required`);continue;}
  if(!isEvaluationMonitoring(d)&&!hasAutomaticAnalystRemark(t)&&!['passed','failed'].includes(r.remarks.trim().toLowerCase()))issues.push(`${label}: select Passed or Failed manually; no acceptance limit is available.`);
  if(d.sample.category==='SFG'&&!['passed','failed'].includes(r.remarks.trim().toLocaleLowerCase()))issues.push(`${label}: select Passed or Failed so the Semi-Finished Goods report format can be chosen.`);
  const unchangedSourceValue=r.sourceValue!==undefined&&r.value===r.sourceValue;
  if(!unchangedSourceValue){
  if(r.unit!==t.unit) issues.push(`${label}: unit must be ${t.unit}`);
  if(t.type==='numeric'&&isTntc(r.value)){/* TNTC is a valid count result */}
  else if(t.type==='numeric'&&fixedResultLimit(t)){if(r.qualifier==='Nmt'&&r.value.trim()) issues.push(`${label}: fixed limit results do not need a value`);else if(r.qualifier!=='Nmt'&&(!/^\d+(\.\d+)?$/.test(r.value.trim())||!Number.isFinite(Number(r.value)))) issues.push(`${label}: enter a non-negative number`);}
   else if(t.type==='numeric'&&(!/^\d+(\.\d+)?$/.test(r.value)||!Number.isFinite(Number(r.value)))) issues.push(`${label}: enter a non-negative number`);
   if(t.type==='finding'&&!['Positive','Negative'].includes(r.value)) issues.push(`${label}: choose Positive or Negative`);
  }
 }
 return issues;
}
export function reportIssues(d:Draft):string[]{
 const issues=[...d.specification.issues,...resultIssues(d)];
 if(!d.fields.analysisDate)issues.push('Analysis date is required');
 const format=d.configurationSnapshot?.general.dateFormat||'en-PH';
 if(d.fields.analysisDate&&!reportDateRange(d.fields.analysisDate,format))issues.push('Analysis date: enter a valid date');
 const manufacture=d.fields['date.mfd']||d.fields.manufactureDate;
 const expiry=d.fields['exp.date']||d.fields.expiryDate;
 const manufactureRange=manufacture?reportDateRange(manufacture,format,true):undefined;
 const expiryRange=expiry?reportDateRange(expiry,format,true):undefined;
 if(manufacture&&!manufactureRange)issues.push('Manufacture date: use MM/DD/YYYY or MM/YYYY');
 if(expiry&&!expiryRange)issues.push('Expiry date: use MM/DD/YYYY or MM/YYYY');
 if(manufactureRange&&expiryRange&&expiryRange.end<manufactureRange.start)issues.push('Expiry date cannot be earlier than manufacture date');
 const reportTokens=(d.templateSnapshot?.manifest.tokens||[]) as string[];
 const reportRequired=(d.templateSnapshot?.manifest.requiredFields||[]) as string[];
 const sourceFields=d.sample?.fields||{};
 const page=[d.fields.page,d.fields.pageNumber,sourceFields.pageNumber,sourceFields.page].map(value=>String(value??'').trim()).find(Boolean)||'';
 const mic=[d.fields.mic,sourceFields.mic].map(value=>String(value??'').trim()).find(Boolean)||'';
 if((reportTokens.includes('mic')||reportRequired.includes('mic'))&&!mic)issues.push('MIC could not be found in the IPI Results MIC tab.');
 if((reportTokens.includes('page')||reportRequired.includes('page'))&&!page)issues.push('Page number is required');
 for(const key of reportRequired){if(['analysisDate','logbook','logbookReference','mic','page'].includes(key))continue;const value=d.fields[key];if(!value?.trim())issues.push(`${key.replace(/([A-Z])/g,' $1')}: required report detail`);}
 const cc=missingCcChoice(d);if(cc)issues.push(cc);
 return issues;
}
