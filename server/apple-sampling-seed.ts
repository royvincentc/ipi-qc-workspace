import {mkdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {db} from './db.js';
import {getConfiguration} from './configuration.js';
import {environmentalProfiles,publishEnvironmentalProfile} from './environmental.js';
import {privatePath,worker} from './reports.js';
import {documentContext,environmentalProductKey} from '../shared/environmental-routing.js';
import {environmentalKey,processArea,type EnvironmentalOutput} from '../shared/environmental.js';
import type {Template} from '../shared/model.js';

const actor='system:owner-authorized-apple-sampling';
/** Peeling/Fermentation are activities inside the product name; both products share the same equipment. */
const productKeys=['drswongsappledrink','drswongsapplefruitjuice'];
const activityOf=(name:string)=>/\(\s*peeling\s*\)/i.test(name)?'Peeling':/\(\s*ferm\w*\s*\)/i.test(name)?'Fermentation':'';
const productKey=(name:string)=>environmentalProductKey(name).replace(/(?:peeling|ferm\w*)$/,'');

// Locations are the owner-confirmed PF1 routine, from the 2024-2026 Apple Drink and Apple Fruit Juice
// Accupoint/SPCMY reports plus the 10 Dec 2026 RFAFs. Order follows the source reports.
const motorPump=['Motor Pump Port','Motor Pump Inlet Hose','Motor Pump Outlet Hose'];
const holdingDrums=['Holding Drum 1 Surface','Holding Drum 1 Port','Holding Drum 2 Surface','Holding Drum 2 Port'];
export const APPLE_PATTERN_SETS=[
 {area:'Compounding',equipmentSet:'Peeling',activity:'Peeling',referenceId:'apple-compounding-peeling-fyh06',file:'apple-compounding-peeling-fyh06.docx',date:'2026-08-27',
  locations:['Stainless Drum 1','Stainless Drum 2','Stainless Drum 3','Spatula','Stainless Pail','Stainless Beaker','Stainless Basin 1','Stainless Basin 2','Steam Kettle 01 Surface','Steam Kettle 01 Port','Extraction Machine Surface','Extraction Machine Port','Apple Peeler','Apple Holder','Apple Slicer','Apple Crusher Surface','Apple Crusher Port',...holdingDrums,...motorPump]},
 // Mixing Tank is on the RFAFs but not in the archive; it is an ordinary equipment choice (set the quantity to 0 to leave it out).
 {area:'Compounding',equipmentSet:'Fermentation',activity:'Fermentation',referenceId:'apple-compounding-fermentation-fyh04',file:'apple-compounding-fermentation-fyh04.docx',date:'2026-09-04',
  locations:['Steam Kettle 01 Surface','Steam Kettle 01 Port',...holdingDrums,...motorPump,'Dip Stick 1','Dip Stick 2','Dip Stick 3','Thermometer','Mixing Tank']},
 {area:'Filling',equipmentSet:'Filling',activity:'',referenceId:'apple-filling-fyh06',file:'apple-filling-fyh06.docx',date:'2026-09-16',
  locations:['Filling Tank','Nozzle','Motor Pump Hose','Motor Pump to Filter Port']},
] as const;

export async function seedAppleSamplingPatterns(){
 const result={published:[] as string[],held:[] as string[]};
 const {value:config}=await getConfiguration();
 const products=config.products.filter(p=>p.active&&!documentContext(p.name)&&productKeys.includes(productKey(p.name))&&config.sampleTypes.some(t=>t.id===p.category&&t.active&&t.register==='environmental'));
 if(!products.length)return result;
 const labels={ACCUPOINT:'Neogen Accupoint (Rapid Testing)',SPC:'Standard Plate Count (SPC)',MY:'Molds and Yeast'} as const;
 for(const id of Object.keys(labels))if(!config.tests.some(t=>t.id===id&&t.active)||products.some(p=>!config.tests.find(t=>t.id===id)!.categories.includes(p.category))){result.held.push(`Enable the active ACCUPOINT, SPC and MY tests for the environmental sample type before registering Apple patterns.`);return result;}
 const templates=(await db.query('SELECT data FROM templates')).rows.map(r=>r.data as Template);
 const profiles=await environmentalProfiles();
 for(const product of products){
  const activity=activityOf(product.name);
  for(const set of APPLE_PATTERN_SETS.filter(s=>!activity||!s.activity||s.activity===activity)){
   const name=`${product.name} · ${set.equipmentSet}`;
   // Never overlap or replace a pattern an administrator already approved for this equipment set.
   if(profiles.some(p=>p.productId===product.id&&p.category===product.category&&environmentalKey(p.facility)==='pf1'&&processArea(p.area)===processArea(set.area)&&environmentalKey(p.equipmentSet)===environmentalKey(set.equipmentSet)&&(p.active||p.evidenceIds.includes(set.referenceId))))continue;
   const layouts=templates.filter(t=>t.category===product.category&&t.family==='environmental-grouped-5c'&&t.active!==false&&t.verified);
   if(layouts.length!==1){result.held.push(`${name}: one active approved grouped layout is required.`);continue;}
   const layout=layouts[0],file=`references/${set.referenceId}.docx`,target=privatePath(file);
   await mkdir(path.dirname(target),{recursive:true});
   await writeFile(target,await readFile(new URL(`./evidence/${set.file}`,import.meta.url)));
   const evidence=await worker(['inventory','--input',target]);
   await db.query('INSERT INTO files(id,data) VALUES($1,$2) ON CONFLICT(id) DO NOTHING',[set.referenceId,JSON.stringify({id:set.referenceId,kind:'reference',name:`Dr. S. Wong's Apple ${set.area} (${set.equipmentSet}) · ${set.file}`,path:file,evidence,createdAt:new Date().toISOString()})]);
   const outputs:EnvironmentalOutput[]=(['accupoint','spc-my'] as const).map(method=>({id:method==='accupoint'?'accupoint':'spcmy',name:method==='accupoint'?'ACCUPOINT':'SPCMY',method,mode:'surface',templateId:layout.id,templateRevision:layout.revision,
    instances:(method==='accupoint'?['ACCUPOINT'] as const:['SPC','MY'] as const).flatMap(test=>set.locations.map(location=>({test,label:config.tests.find(t=>t.id===test)?.reportLabel||labels[test],location,stage:'',replicate:'',block:'tests',type:'numeric' as const,unit:test==='ACCUPOINT'?'RLU':'cfu/mL',criterion:'FOR EVALUATION',source:set.referenceId,sourceLocation:`${set.file} · ${location}`,date:set.date,dateBasis:'analysis' as const,revision:set.referenceId})))}));
   try{
    // Blank context so the pattern serves Regular and N/A logbook categories; Pilot/Demo-style activities need their own approval.
    const published=await publishEnvironmentalProfile({name,productId:product.id,product:product.name,category:product.category,facility:'PF1',area:set.area,context:'',equipmentSet:set.equipmentSet,effectiveFrom:'0001-01-01',evidenceIds:[set.referenceId],outputs},actor);
    profiles.push(published);result.published.push(name);
   }catch(error){result.held.push(`${name}: ${(error as Error).message}`);}
  }
 }
 return result;
}
