import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp} from 'node:fs/promises';
import path from 'node:path';
process.env.DEMO_MODE='true';
process.env.DEMO_DB_PATH=await mkdtemp(path.resolve('.data/efficascent-seed-test-'));
process.env.PRIVATE_STORAGE=await mkdtemp(path.resolve('tmp/efficascent-seed-storage-'));
const {db,migrate,close}=await import('../server/db.js');
const {getConfiguration,saveConfiguration}=await import('../server/configuration.js');
const {environmentalProfiles}=await import('../server/environmental.js');
const {seedEfficascentOpenPlatePattern}=await import('../server/efficascent-open-plate-seed.js');
await migrate();after(close);
const actor={email:'fixture@example.test'};
test('Efficascent Filling open plate pattern is restored once and not duplicated',async()=>{
 const initial=await getConfiguration();
 assert.deepEqual(await seedEfficascentOpenPlatePattern(),{published:[],held:[]});
 const config=structuredClone(initial.value);
 config.products.push({id:'effi',name:'Efficascent Boost Pain Relief Massage Roll On',category:'EM',code:'',active:true,aliases:[]});
 await saveConfiguration(config,initial.revision,actor.email);
 assert.match((await seedEfficascentOpenPlatePattern()).held[0],/one active approved grouped layout/);
 const template={id:'effi-layout',name:'Approved grouped fixture',category:'EM',family:'environmental-grouped-5c',verified:true,active:true,revision:'1',path:'unused.docx',manifest:{tokens:['tests','test','location','criterion','value','remarks'],requiredFields:['analysisDate'],adaptiveBlocks:true}};
 await db.query('INSERT INTO templates(id,data) VALUES($1,$2)',[template.id,JSON.stringify(template)]);
 const first=await seedEfficascentOpenPlatePattern();assert.deepEqual(first.held,[]);assert.equal(first.published.length,1);
 const [profile]=await environmentalProfiles();
 assert.equal(profile.facility,'PF2');assert.equal(profile.context,'');
 assert.equal(profile.outputs.length,1);assert.equal(profile.outputs[0].mode,'open-plate');
 assert.deepEqual(profile.outputs[0].instances.map(i=>`${i.test}|${i.location}|${i.criterion}`),[
  'SPC|Area 1 - Near Door|Not more than 100 cfu','SPC|Area 2 - Center|Not more than 100 cfu','SPC|Area 3 - End|Not more than 100 cfu',
  'MY|Area 1 - Near Door|Not more than 30 cfu','MY|Area 2 - Center|Not more than 30 cfu','MY|Area 3 - End|Not more than 30 cfu']);
 assert.deepEqual(await seedEfficascentOpenPlatePattern(),{published:[],held:[]});assert.equal((await environmentalProfiles()).length,1);
});
