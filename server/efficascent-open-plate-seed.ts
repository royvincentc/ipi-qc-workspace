import {mkdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {db} from './db.js';
import {getConfiguration} from './configuration.js';
import {environmentalProfiles,publishEnvironmentalProfile} from './environmental.js';
import {privatePath,worker} from './reports.js';
import {documentContext,environmentalProductKey} from '../shared/environmental-routing.js';
import {environmentalKey,processArea,type EnvironmentalOutput} from '../shared/environmental.js';
import type {Template} from '../shared/model.js';

const actor='system:owner-authorized-efficascent-open-plate';
const productName='Efficascent Boost Pain Relief Massage Roll On';
const referenceId='efficascent-filling-open-plate-eyb12',file='efficascent-filling-open-plate-eyb12.docx',date='2026-02-10';
// Room positions and limits come from the archived 2026 Efficascent Filling open plate reports (e.g. EYB12, EYB15).
const locations=['Area 1 - Near Door','Area 2 - Center','Area 3 - End'];
const criteria={SPC:'Not more than 100 cfu',MY:'Not more than 30 cfu'} as const;
const labels={SPC:'Standard Plate Count (SPC)',MY:'Molds and Yeast'} as const;

/** Efficascent Filling samples the room with an open plate; restore that pattern when no approved one exists. */
export async function seedEfficascentOpenPlatePattern(){
 const result={published:[] as string[],held:[] as string[]};
 const {value:config}=await getConfiguration();
 const products=config.products.filter(p=>p.active&&!documentContext(p.name)&&environmentalProductKey(p.name)===environmentalProductKey(productName)&&config.sampleTypes.some(t=>t.id===p.category&&t.active&&t.register==='environmental'));
 if(!products.length)return result;
 if((['SPC','MY'] as const).some(id=>!config.tests.some(t=>t.id===id&&t.active&&products.every(p=>t.categories.includes(p.category))))){result.held.push('Enable the active SPC and MY tests for the environmental sample type before registering the Efficascent open plate pattern.');return result;}
 const templates=(await db.query('SELECT data FROM templates')).rows.map(r=>r.data as Template);
 const profiles=await environmentalProfiles();
 for(const product of products){
  const name=`${product.name} · Open Plate`;
  const scope=(p:typeof profiles[number])=>p.productId===product.id&&p.category===product.category&&environmentalKey(p.facility)==='pf2'&&processArea(p.area)==='filling';
  // Never overlap or replace an open plate pattern an administrator already approved, or one they retired.
  if(profiles.some(p=>scope(p)&&(p.evidenceIds.includes(referenceId)||p.active&&p.outputs.some(o=>o.mode==='open-plate'))))continue;
  const layouts=templates.filter(t=>t.category===product.category&&t.family==='environmental-grouped-5c'&&t.active!==false&&t.verified);
  if(layouts.length!==1){result.held.push(`${name}: one active approved grouped layout is required.`);continue;}
  const layout=layouts[0],target=privatePath(`references/${referenceId}.docx`);
  await mkdir(path.dirname(target),{recursive:true});
  await writeFile(target,await readFile(new URL(`./evidence/${file}`,import.meta.url)));
  const evidence=await worker(['inventory','--input',target]);
  await db.query('INSERT INTO files(id,data) VALUES($1,$2) ON CONFLICT(id) DO NOTHING',[referenceId,JSON.stringify({id:referenceId,kind:'reference',name:`Efficascent Boost Filling open plate · ${file}`,path:`references/${referenceId}.docx`,evidence,createdAt:new Date().toISOString()})]);
  const output:EnvironmentalOutput={id:'open-plate',name:'Envi Open Plate',method:'spc-my',mode:'open-plate',templateId:layout.id,templateRevision:layout.revision,
   instances:(['SPC','MY'] as const).flatMap(test=>locations.map(location=>({test,label:config.tests.find(t=>t.id===test)?.reportLabel||labels[test],location,stage:'',replicate:'',block:'tests',type:'numeric' as const,unit:'cfu',criterion:criteria[test],source:referenceId,sourceLocation:`${file} · ${location}`,date,dateBasis:'analysis' as const,revision:referenceId})))};
  try{
   // Blank context so the pattern serves Regular and N/A logbook categories.
   const published=await publishEnvironmentalProfile({name,productId:product.id,product:product.name,category:product.category,facility:'PF2',area:'Filling',context:'',equipmentSet:'Open Plate',effectiveFrom:'0001-01-01',evidenceIds:[referenceId],outputs:[output]},actor);
   profiles.push(published);result.published.push(name);
  }catch(error){result.held.push(`${name}: ${(error as Error).message}`);}
 }
 return result;
}
