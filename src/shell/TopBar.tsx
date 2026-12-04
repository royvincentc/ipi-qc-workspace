import {useEffect,useRef,useState} from 'react';
import {Link,useLocation} from 'react-router-dom';
import {Search,ChevronDown,LogOut,Plus} from '../components/LabIcons';
import {api} from '../api';
import {Loading} from '../ui';
import {GROUP_LABELS,NAV_ITEMS,routeKeyFor} from './navigation';

type User={name:string;role:string};

export function TopBar({user,demo,syncing,searchShortcut,onSearch}:{user:User;demo:boolean;syncing:boolean;searchShortcut:string;onSearch:()=>void}){
  const {pathname}=useLocation();
  const [accountOpen,setAccountOpen]=useState(false);
  const accountMenu=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const outside=(event:PointerEvent)=>{if(!accountMenu.current?.contains(event.target as Node))setAccountOpen(false);};
    const escape=(event:KeyboardEvent)=>{if(event.key==='Escape')setAccountOpen(false);};
    document.addEventListener('pointerdown',outside);window.addEventListener('keydown',escape);
    return()=>{document.removeEventListener('pointerdown',outside);window.removeEventListener('keydown',escape);};
  },[]);
  const item=NAV_ITEMS.find(entry=>entry.key===routeKeyFor(pathname));
  const nested=item&&item.path!=='/'&&pathname!==item.path;
  return <header className="shell-topbar">
    <div className="topbar-title">
      <span className="topbar-crumb">{item?<>{GROUP_LABELS[item.group]}{nested?<><span aria-hidden="true"> / </span><Link to={item.path} viewTransition>{item.label}</Link></>:null}</>:'Workspace'}</span>
      <span className="topbar-page">{item?(nested?'Record':item.label):'Not found'}</span>
    </div>
    <button type="button" className="topbar-search" onClick={onSearch} aria-label={`Open global sample search (${searchShortcut})`} title={`Find a sample · ${searchShortcut}`}>
      <Search size={17}/><span>Find a sample, page or action</span><kbd>{searchShortcut}</kbd>
    </button>
    <div className="topbar-actions">
      {syncing?<Loading compact label="Syncing sources"/>:null}
      {user.role!=='viewer'?<Link to="/new" viewTransition className="topbar-primary"><Plus size={17}/><span>Log sample</span></Link>:null}
      <span className={`topbar-status ${demo?'is-demo':''}`} title={demo?'Local workspace. External writes are disabled.':'Authenticated live workspace'}>
        <i aria-hidden="true"/>{demo?'Demo':'Live'}
      </span>
      <div className="account-menu-anchor" ref={accountMenu}>
        <button type="button" className="account-trigger" aria-label={`Account menu for ${user.name}`} aria-haspopup="menu" aria-expanded={accountOpen} onClick={()=>setAccountOpen(value=>!value)}>
          <span className="topbar-avatar">{user.name.slice(0,2).toUpperCase()}</span>
          <ChevronDown size={13} className="account-chevron"/>
        </button>
        {accountOpen?<div className="account-menu" role="menu" aria-label="Account">
          <strong>{user.name}</strong><span className="account-role">{user.role}</span>
          {demo?<span className="account-demo-note">Local demo · Google writes disabled</span>:<button type="button" role="menuitem" onClick={()=>api('/auth/logout','POST').then(()=>window.location.reload())}><LogOut size={15}/> Sign out</button>}
        </div>:null}
      </div>
    </div>
  </header>;
}
