import {useState} from 'react';
import {NavLink} from 'react-router-dom';
import {LabIconSync} from '../components/LabIcons';
import {GROUP_LABELS,NAV_ITEMS,type NavGroup} from './navigation';

const PIN_KEY='ipi.rail.pinned';
const readPinned=()=>{try{return window.localStorage.getItem(PIN_KEY)==='true';}catch{return false;}};

export function Rail({appName,isAdmin,syncing,onSync}:{appName:string;isAdmin:boolean;syncing:boolean;onSync:()=>void}){
  const [pinned,setPinned]=useState(readPinned);
  const togglePin=()=>{
    const next=!pinned;
    setPinned(next);
    try{window.localStorage.setItem(PIN_KEY,String(next));}catch{/* Pinning is a per-device convenience. */}
  };
  const items=NAV_ITEMS.filter(item=>item.rail&&(!item.adminOnly||isAdmin));
  const groups:NavGroup[]=['work','outputs','team'];
  return <aside className={`shell-rail ${pinned?'is-pinned':''}`} aria-label="Workspace navigation">
    <div className="rail-head">
      <div className="rail-brand" title={appName}>
        <span className="rail-blob" aria-hidden="true"/>
        <span className="rail-label rail-brand-name">ipi<b>.</b><small>Microbiology</small></span>
      </div>
      <button type="button" className="rail-pin" aria-pressed={pinned} aria-label={pinned?'Unpin navigation':'Pin navigation open'} title={pinned?'Unpin navigation':'Pin navigation open'} onClick={togglePin}>
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M5.5 2h5l-.8 4.2 2.3 2.3H4l2.3-2.3zM8 8.5V14" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" strokeLinecap="round"/></svg>
      </button>
    </div>
    {groups.map(group=><nav key={group} className="rail-group" aria-label={GROUP_LABELS[group]}>
      <span className="rail-group-label" aria-hidden="true">{GROUP_LABELS[group]}</span>
      {items.filter(item=>item.group===group).map(({key,path,label,icon:Icon})=>
        <NavLink key={key} to={path} end={path==='/'} viewTransition title={label} aria-label={label} className="rail-link">
          <Icon size={20}/><span className="rail-label">{label}</span>
        </NavLink>)}
    </nav>)}
    <nav className="rail-group rail-system" aria-label={GROUP_LABELS.system}>
      <span className="rail-group-label" aria-hidden="true">{GROUP_LABELS.system}</span>
      <button type="button" className={`rail-link rail-sync ${syncing?'is-syncing':''}`} title="Sync with Database" aria-label="Sync with Database" aria-busy={syncing} disabled={syncing} onClick={onSync}>
        <LabIconSync size={20}/><span className="rail-label">{syncing?'Syncing…':'Sync with Database'}</span>
      </button>
      {items.filter(item=>item.group==='system').map(({key,path,label,icon:Icon})=>
        <NavLink key={key} to={path} viewTransition title={label} aria-label={label} className="rail-link">
          <Icon size={20}/><span className="rail-label">{label}</span>
        </NavLink>)}
    </nav>
  </aside>;
}
