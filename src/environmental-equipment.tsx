import {useId,useState} from 'react';
import {Minus,Plus,Layers,Check} from './components/LabIcons';
import type {EquipmentCatalog,EquipmentQuantity,EquipmentSkip as PointSkip} from '../shared/environmental';
import {SearchInput} from './ui';

const methods=[['accupoint','Accupoint'],['spcmy','SPCMY']] as const;
const labelKey=(label:string)=>label.trim().toLowerCase();
export const pointLabels=(catalog:EquipmentCatalog,value:EquipmentQuantity[])=>value.filter(q=>Number.isInteger(q.quantity)&&q.quantity>0&&q.quantity<=300).flatMap(q=>{const name=catalog.items.find(i=>i.id===q.id)?.name;return Array.from({length:q.quantity},(_,i)=>q.labels?.[i]??`${name} ${i+1}`);});
/** Keeps only skipped labels still in the selection, in point order; undefined when every point is swabbed so requests omit it. */
export function activeSkip(skip:PointSkip,labels:string[]):PointSkip|undefined{
 const next:PointSkip={};
 for(const [method] of methods){const keys=new Set((skip[method]||[]).map(labelKey)),list=labels.filter(l=>keys.has(labelKey(l)));if(list.length)next[method]=list;}
 return Object.keys(next).length?next:undefined;
}

export function EnvironmentalEquipment({catalog,value,disabled,onChange,skip={},onSkipChange=()=>{}}:{catalog:EquipmentCatalog;value:EquipmentQuantity[];disabled:boolean;onChange:(value:EquipmentQuantity[])=>void;skip?:PointSkip;onSkipChange?:(skip:PointSkip)=>void}){
 const labels=pointLabels(catalog,value),skipped=Object.fromEntries(methods.map(([m])=>[m,new Set((skip[m]||[]).map(labelKey))])) as Record<keyof PointSkip,Set<string>>;
 const swabbed=(method:keyof PointSkip)=>labels.filter(l=>!skipped[method].has(labelKey(l))).length;
 const tick=(method:keyof PointSkip,label:string,on:boolean)=>onSkipChange({...skip,[method]:on?(skip[method]||[]).filter(l=>labelKey(l)!==labelKey(label)):[...(skip[method]||[]),label]});
 const id=useId(),[query,setQuery]=useState(''),[quantityText,setQuantityText]=useState<Record<string,string>>({}),[manualId,setManualId]=useState(''),[manualQuantity,setManualQuantity]=useState('1');
 const selected=value.filter(q=>q.quantity>0),total=selected.reduce((n,q)=>n+q.quantity,0);
 const change=(equipmentId:string,quantity:number)=>{
  setQuantityText(text=>{const next={...text};delete next[equipmentId];return next;});
  const current=value.find(q=>q.id===equipmentId),item=catalog.items.find(i=>i.id===equipmentId)!;
  const labels=current?.labels&&Number.isInteger(quantity)&&quantity>0&&quantity<=300?Array.from({length:quantity},(_,index)=>current.labels?.[index]||`${item.name} ${index+1}`):undefined;
  onChange([...value.filter(q=>q.id!==equipmentId),...(quantity!==0?[{id:equipmentId,quantity,...(labels?{labels}:{})}]:[])]);
 };
 const available=catalog.items.filter(item=>!value.some(q=>q.id===item.id&&q.quantity>0));
 const visible=catalog.items.filter(item=>(!item.issue||item.defaultQuantity>0||value.some(q=>q.id===item.id))&&(value.some(q=>q.id===item.id)||item.name.toLowerCase().includes(query.toLowerCase())));
 const manualItem=available.find(item=>item.id===manualId),quantity=Number(manualQuantity);
 return <section className="equipment-picker" aria-labelledby={id+'-title'}>
  <header className="equipment-picker-head"><div><h2 id={id+'-title'}>Equipment sampled</h2><p>Select each equipment type, then enter how many were sampled.</p></div><Layers size={24} aria-hidden="true"/></header>
  {catalog.items.length>6?<SearchInput value={query} onChange={setQuery} placeholder="Find equipment…"/>:null}
  <div className="equipment-list">
   {visible.map(item=>{const quantity=value.find(q=>q.id===item.id)?.quantity||0;return <div className="equipment-choice" data-selected={quantity>0} key={item.id}>
    <label className="equipment-include"><input type="checkbox" checked={quantity!==0} disabled={disabled||(Boolean(item.issue)&&quantity===0)} onChange={e=>change(item.id,e.target.checked?1:0)}/><span><strong>{item.name}</strong><small>{item.issue||'Accupoint + SPCMY'}</small></span></label>
    {quantity!==0?<div className="equipment-quantity"><button type="button" className="icon-button" disabled={disabled} aria-label={`Reduce ${item.name} quantity`} onClick={()=>change(item.id,Math.max(0,quantity-1))}><Minus size={16}/></button><input aria-label={`${item.name} quantity`} type="number" inputMode="numeric" min={1} max={300} step={1} disabled={disabled} value={quantityText[item.id]??quantity} onChange={e=>{const text=e.target.value;if(text!=='')change(item.id,Number(text));setQuantityText(old=>({...old,[item.id]:text}));}} onBlur={()=>setQuantityText(text=>{const next={...text};delete next[item.id];return next;})}/><button type="button" className="icon-button" disabled={disabled||quantity>=300} aria-label={`Increase ${item.name} quantity`} onClick={()=>change(item.id,quantity+1)}><Plus size={16}/></button></div>:null}
    {quantity>0?<details className="equipment-standards"><summary>Approved parameters</summary>{item.parameters.map((p,index)=><p key={index}><strong>{p.method==='accupoint'?'Accupoint':'SPCMY'} · {p.label}</strong><span>{p.criterion}</span></p>)}</details>:null}
   </div>;})}
   {!visible.length?<p className="muted">No equipment matches this search.</p>:null}
  </div>
  <details className="equipment-manual"><summary>Add equipment manually</summary><p className="muted">Equipment found in scanned records appears here automatically. Choose an item and its sampled quantity; both method tables use its approved parameters for this activity.</p><div className="form-grid">
   <label className="field"><span>Equipment to add</span><select value={manualId} disabled={disabled||!available.length} aria-describedby={id+'-manual-status'} onChange={e=>setManualId(e.target.value)}><option value="">{available.length?'Choose scanned equipment…':'All discovered equipment is already selected'}</option>{available.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
   <label className="field"><span>Quantity to add</span><input type="number" inputMode="numeric" min={1} max={300} step={1} value={manualQuantity} disabled={disabled} onChange={e=>setManualQuantity(e.target.value)}/></label>
   <button type="button" className="button secondary" disabled={disabled||!manualItem||Boolean(manualItem.issue)||!Number.isInteger(quantity)||quantity<1||quantity>300} onClick={()=>{change(manualId,quantity);setManualId('');setManualQuantity('1');}}>Add equipment <Plus size={16}/></button>
  </div><p id={id+'-manual-status'} className="muted" role="status">{manualItem?.issue||(!available.length?'All discovered equipment is already selected. Change its quantity above.':'Choose equipment and enter how many were sampled. Point labels can be edited below.')}</p></details>
  <div className="equipment-count" role="status" aria-live="polite"><Check size={17} aria-hidden="true"/><span>{selected.length?`${selected.length} equipment types · ${total} sampling points`:'Select equipment to start'}<small>Every point appears in both method reports; points not swabbed for a method print as not tested. Measurements stay separate.</small></span></div>
  {selected.length?<details className="equipment-labels"><summary>Edit equipment point labels <span>Optional</span></summary><p className="muted">Numbers are labels within this session. Enter the observed equipment identifiers here when they differ. Untick a method for points not swabbed with it.</p>
   <div className="equipment-method-summary"><p><span>Accupoint: {swabbed('accupoint')} of {labels.length}</span><span>SPCMY: {swabbed('spcmy')} of {labels.length}</span></p><div>
    <button type="button" className="button secondary small" disabled={disabled} onClick={()=>onSkipChange({...skip,spcmy:[]})}>All SPCMY</button>
    <button type="button" className="button secondary small" disabled={disabled} onClick={()=>onSkipChange({...skip,accupoint:[...(skip.spcmy||[])]})}>Same as SPCMY</button>
    <button type="button" className="button secondary small" disabled={disabled} onClick={()=>onSkipChange({...skip,accupoint:labels})}>Clear Accupoint</button>
   </div></div>
   {selected.filter(q=>Number.isInteger(q.quantity)&&q.quantity<=300).map(q=>{const item=catalog.items.find(i=>i.id===q.id)!;return <fieldset key={q.id}><legend>{item.name}</legend><div className="equipment-label-grid">{Array.from({length:q.quantity},(_,index)=>{const label=q.labels?.[index]??`${item.name} ${index+1}`;return <div className="equipment-point" key={index}><label><span>Point {index+1}</span><input disabled={disabled} maxLength={200} value={label} onChange={e=>{const labels=Array.from({length:q.quantity},(_,i)=>q.labels?.[i]??`${item.name} ${i+1}`);labels[index]=e.target.value;onSkipChange(Object.fromEntries(methods.map(([m])=>[m,(skip[m]||[]).map(l=>labelKey(l)===labelKey(label)?e.target.value:l)])));onChange(value.map(item=>item.id===q.id?{...item,labels}:item));}}/></label>
    <div className="equipment-point-methods">{methods.map(([method,name])=><label key={method}><input type="checkbox" disabled={disabled} aria-label={`${label || `Point ${index+1}`} swabbed for ${name}`} checked={!skipped[method].has(labelKey(label))} onChange={e=>tick(method,label,e.target.checked)}/><span>{name}</span></label>)}</div></div>;})}</div></fieldset>;})}</details>:null}
 </section>;
}
