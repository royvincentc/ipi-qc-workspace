import {useRef,useState,type PointerEvent} from 'react';
import {NavLink} from 'react-router-dom';
import {LabIconSync,LogOut,Menu,Plus} from '../components/LabIcons';
import {api} from '../api';
import {NAV_ITEMS} from './navigation';

type User={name:string;role:string};
const dockItem=(key:string)=>NAV_ITEMS.find(item=>item.key===key)!;
const SHORT:Record<string,string>={overview:'Overview',samples:'Samples',reports:'Reports'};

export function MobileDock({user,demo,syncing,onSync}:{user:User;demo:boolean;syncing:boolean;onSync:()=>void}){
  const sheet=useRef<HTMLDialogElement>(null);
  const more=useRef<HTMLButtonElement>(null);
  const drag=useRef<{y:number;dy:number}|null>(null);
  const [open,setOpen]=useState(false);
  const isAdmin=user.role==='administrator';
  const show=()=>{sheet.current?.showModal();setOpen(true);};
  const close=()=>sheet.current?.close();
  // Swipe down on the sheet handle area to dismiss.
  const onPointerDown=(event:PointerEvent<HTMLDialogElement>)=>{if((event.target as HTMLElement).closest('a,button'))return;drag.current={y:event.clientY,dy:0};event.currentTarget.setPointerCapture(event.pointerId);};
  const onPointerMove=(event:PointerEvent<HTMLDialogElement>)=>{if(!drag.current)return;drag.current.dy=Math.max(0,event.clientY-drag.current.y);event.currentTarget.style.translate=`0 ${drag.current.dy}px`;};
  const onPointerUp=(event:PointerEvent<HTMLDialogElement>)=>{if(!drag.current)return;const {dy}=drag.current;drag.current=null;event.currentTarget.style.translate='';if(dy>80)close();};
  const link=(key:string)=>{const {path,icon:Icon}=dockItem(key);return <NavLink key={key} to={path} end={path==='/'} viewTransition className="dock-link"><Icon size={22}/><span>{SHORT[key]}</span></NavLink>;};
  const rest=NAV_ITEMS.filter(item=>!item.dock&&(!item.adminOnly||isAdmin));
  return <>
    <nav className="shell-dock" aria-label="Main destinations">
      {link('overview')}
      {link('samples')}
      {user.role!=='viewer'?<NavLink to="/new" viewTransition className="dock-fab" aria-label="Log sample"><Plus size={26}/></NavLink>:null}
      {link('reports')}
      <button ref={more} type="button" className="dock-link mobile-menu-button" aria-haspopup="dialog" aria-expanded={open} onClick={show}><Menu size={22}/><span>More</span></button>
    </nav>
    <dialog ref={sheet} className="more-sheet" aria-label="More destinations" onClose={()=>{setOpen(false);more.current?.focus();}}
      onClick={event=>{if(event.target===event.currentTarget)close();}}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
      <div className="sheet-handle" aria-hidden="true"/>
      <nav className="sheet-grid" aria-label="More destinations">
        {rest.map(({key,path,label,icon:Icon})=><NavLink key={key} to={path} viewTransition className="sheet-link" onClick={close}><Icon size={22}/><span>{label}</span></NavLink>)}
        <button type="button" className={`sheet-link ${syncing?'is-syncing':''}`} disabled={syncing} aria-busy={syncing} onClick={onSync}><LabIconSync size={22}/><span>{syncing?'Syncing…':'Sync with Database'}</span></button>
      </nav>
      <div className="sheet-account">
        <span className="topbar-avatar" aria-hidden="true">{user.name.slice(0,2).toUpperCase()}</span>
        <div><strong>{user.name}</strong><small><span className="sheet-role">{user.role}</span>{demo?' · Local demo, Google writes disabled':''}</small></div>
        {demo?null:<button type="button" className="button secondary small" onClick={()=>api('/auth/logout','POST').then(()=>window.location.reload())}><LogOut size={15}/> Sign out</button>}
      </div>
    </dialog>
  </>;
}
