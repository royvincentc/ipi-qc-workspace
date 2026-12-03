import {ConfigurationProvider,useConfiguration} from './configuration';
import {Dashboard,SampleSearch,Intake} from './workspace';
import {useState,lazy,Suspense,useEffect,useRef} from 'react';
import {Link,Route,Routes,useLocation} from 'react-router-dom';
import {Plus,Search,ArrowRight,X,RefreshCw} from './components/LabIcons';
import {api} from './api';
import {Session,Notice,useLoad,Loading,ErrorBox,PageTitle} from './ui';
import { FloatingAssistant } from './FloatingAssistant';
import {RouteExperience,SelectionMotion} from './Experience';
import {NAV_ITEMS} from './shell/navigation';
import {Rail} from './shell/Rail';
import {TopBar} from './shell/TopBar';
import {MobileDock} from './shell/MobileDock';
import Dialog from './dialog';
import {isConstrainedDevice} from './motion';
import {LoginFilm,LoginConnecting,WorkspaceArrival,hasLoginHandoff,rememberLoginHandoff} from './LoginFilm';
const AdminCenter=lazy(()=>import('./admin'));
const SampleDetailRoute=lazy(()=>import('./pages').then(module=>({default:module.SampleDetail})));
const ReportsRoute=lazy(()=>import('./reports').then(module=>({default:module.Reports})));
const ReportEditorRoute=lazy(()=>import('./reports').then(module=>({default:module.ReportEditor})));
const AssistantRoute=lazy(()=>import('./AssistantPage').then(module=>({default:module.AssistantPage})));
const FileLibraryRoute=lazy(()=>import('./library'));
const OosRoute=lazy(()=>import('./oos'));
const WorksheetRoute=lazy(()=>import('./worksheet'));
const SharedToolsRoute=lazy(()=>import('./collaboration'));
const SharedEditorRoute=lazy(()=>import('./collaboration').then(module=>({default:module.SharedEditor})));

function DeploymentUpdate(){
  const [update,setUpdate]=useState<string>();
  const currentBuild=useRef<string|undefined>(undefined);
  const announcedBuild=useRef<string|undefined>(undefined);
  useEffect(()=>{
    let active=true;
    const storageKey='ipi:last-deployment-build';
    const rememberedBuild=()=>{try{return window.localStorage.getItem(storageKey)||undefined;}catch{return undefined;}};
    const remember=(id:string)=>{try{window.localStorage.setItem(storageKey,id);}catch{/* Storage is optional for this convenience notice. */}};
    const check=async()=>{
      if(document.visibilityState==='hidden')return;
      try{
        const build=await api<{id:string|null}>('/build');
        if(!active||!build.id)return;
        if(!currentBuild.current){
          currentBuild.current=build.id;
          // A reload may happen after a deployment completed. Remembering the
          // build makes that update visible instead of silently treating it as
          // the first poll of a new session.
          if(rememberedBuild()&&rememberedBuild()!==build.id){announcedBuild.current=build.id;setUpdate(build.id);}
          remember(build.id);
          return;
        }
        if(build.id!==currentBuild.current&&build.id!==announcedBuild.current){announcedBuild.current=build.id;remember(build.id);setUpdate(build.id);}
      }catch{/* Deployment detection must never interrupt laboratory work. */}
    };
    void check();
    const timer=window.setInterval(check,30_000);
    const onVisibility=()=>void check();
    document.addEventListener('visibilitychange',onVisibility);
    return()=>{active=false;window.clearInterval(timer);document.removeEventListener('visibilitychange',onVisibility);};
  },[]);
  if(!update)return null;
  return <aside className="deployment-update" role="status" aria-live="polite" aria-label="Workspace update ready">
    <div className="deployment-signal" aria-hidden="true"><span/><span/><span/></div>
    <div className="deployment-copy"><span className="deployment-kicker">WORKSPACE UPDATE READY</span><strong>A newer version is live.</strong><p>Save any open edits, then reload to use the update.</p></div>
    <div className="deployment-actions"><button className="icon-button deployment-dismiss" onClick={()=>setUpdate(undefined)} aria-label="Dismiss update notice"><X size={16}/></button><button className="button primary deployment-reload" onClick={()=>window.location.reload()}><RefreshCw size={16}/> Reload update</button></div>
  </aside>;
}

function CommandPalette({open,onClose,isAdmin,canLog}:{open:boolean;onClose:()=>void;isAdmin:boolean;canLog:boolean}) {
  const [query,setQuery]=useState('');
  const [items,setItems]=useState<any[]>([]);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const input=useRef<HTMLInputElement>(null);
  useEffect(()=>{
    if(!open||query.trim().length<2){setItems([]);setBusy(false);setError('');return;}
    let active=true;setBusy(true);setItems([]);setError('');
    const timer=setTimeout(()=>api(`/search?q=${encodeURIComponent(query)}&limit=6`).then(result=>{if(active)setItems(result.items);}).catch(e=>{if(active){setItems([]);setError(e.message||'Search could not load. Try again.');}}).finally(()=>{if(active)setBusy(false);}),250);
    return()=>{active=false;clearTimeout(timer);};
  },[open,query]);
  useEffect(()=>{if(!open)setQuery('');},[open]);
  // A frame later: StrictMode re-runs Dialog's showModal() after this effect, which would move focus to Close.
  useEffect(()=>{if(!open)return;const frame=requestAnimationFrame(()=>input.current?.focus());return()=>cancelAnimationFrame(frame);},[open]);
  if (!open) return null;
  const term=query.trim().toLowerCase();
  const destinations=NAV_ITEMS.filter(item=>item.key!=='intake'&&(!item.adminOnly||isAdmin)&&(!term||item.label.toLowerCase().includes(term)));
  const searching=term.length>=2;
  return (
    <Dialog title="Find a sample" onClose={onClose} className="sample-search-dialog">
      <div className="cmd-palette" onKeyDown={event=>{if(event.key!=='ArrowDown'&&event.key!=='ArrowUp')return;const links=Array.from(event.currentTarget.querySelectorAll<HTMLElement>('.cmd-results a'));if(!links.length)return;event.preventDefault();const index=links.indexOf(document.activeElement as HTMLElement);const next=index<0?(event.key==='ArrowDown'?0:links.length-1):(index+(event.key==='ArrowDown'?1:-1)+links.length)%links.length;links[next]?.focus();}}>
        <div className="cmd-input-row"><Search size={21} aria-hidden="true"/><input ref={input} autoFocus className="cmd-input" aria-label="Find a sample anywhere" aria-describedby="sample-search-hint" placeholder="ML number, sample, product, batch or page…" value={query} onChange={event=>setQuery(event.target.value)}/>{query?<button type="button" className="icon-button" onClick={()=>{setQuery('');input.current?.focus();}} aria-label="Clear search"><X size={18}/></button>:null}</div>
        <div className="cmd-search-meta" id="sample-search-hint"><span>Search across all months</span><span>2 characters minimum</span></div>
        <div className="cmd-results">
          {searching?<section className="cmd-group" aria-label="Samples">
            <h3 className="cmd-group-label">Samples</h3>
            {error?<ErrorBox message={error}/>:null}
            {!busy&&!error&&items.length>0?<span className="sr-only" role="status">{items.length} sample matches shown</span>:null}
            {busy?<Loading compact label="Searching samples…"/>:error?null:items.length?items.map(sample=><Link key={sample.id} className="cmd-sample" to={`/samples/${sample.id}`} viewTransition onClick={onClose}><strong>{sample.ml}</strong><span>{sample.name||'Incomplete record'}</span><small>{sample.categoryLabel||sample.category}{sample.batch?` · Batch ${sample.batch}`:''}</small></Link>):<p role="status">No matching samples. Try another ML number, product or batch.</p>}
            <Link className="cmd-all-results" to={`/samples?q=${encodeURIComponent(query)}`} viewTransition onClick={onClose}>View all search results <ArrowRight size={15}/></Link>
          </section>:null}
          {destinations.length?<section className="cmd-group" aria-label="Destinations">
            <h3 className="cmd-group-label">Destinations</h3>
            {destinations.map(({key,path,label,icon:Icon})=><Link key={key} className="cmd-item" to={path} viewTransition onClick={onClose}><Icon size={18}/><span>{label}</span></Link>)}
          </section>:null}
          {canLog?<section className="cmd-group" aria-label="Actions">
            <h3 className="cmd-group-label">Actions</h3>
            <Link className="cmd-item" to="/new" viewTransition onClick={onClose}><Plus size={18}/><span>Log a new sample</span></Link>
          </section>:null}
        </div>
        <div className="cmd-footer" aria-hidden="true"><span><kbd>↑</kbd><kbd>↓</kbd> move</span><span><kbd>⏎</kbd> open</span><span><kbd>esc</kbd> close</span></div>
      </div>
    </Dialog>
  );
}

function Workspace({data}:{data:any}){
  const {config}=useConfiguration();
  const [notice,setNotice]=useState<{text:string;error:boolean}|null>(null);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [lowPerformanceMode]=useState(isConstrainedDevice);
  const [syncing,setSyncing]=useState(false);
  const location=useLocation();
  const platform=(navigator as Navigator & {userAgentData?:{platform?:string}}).userAgentData?.platform||navigator.platform;
  const searchShortcut=/mac|iphone|ipad/i.test(platform)?'⌘K':'Ctrl+K';

  const notify=(text:string,error=false)=>{setNotice({text,error});};

  const syncWithDatabase=async()=>{
    if(syncing)return;
    setSyncing(true);
    try{
      const result=await api<{sources?:{count?:number;message?:string};library?:{count?:number;removed?:number};errors?:string[]}>('/sync-all','POST');
      const summary=result.errors?.length
        ?`Updated ${result.sources?.count||0} sheet records and ${result.library?.count||0} Drive files. Issues: ${result.errors.join(' · ')}`
        :result.sources?.message||`Synced ${result.sources?.count||0} sheet records and ${result.library?.count||0} Drive files${result.library?.removed?`; removed ${result.library.removed} no longer in Drive`:''}.`;
      notify(summary,Boolean(result.errors?.length));
    }catch(e:any){notify(e.message,true);}
    finally{window.dispatchEvent(new Event('ipi:sync-complete'));setSyncing(false);}
  };

  useEffect(() => {
    if (notice) {
      const timer = setTimeout(() => setNotice(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [notice]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setCmdOpen(o => !o);
      }
      if (e.key === 'Escape') setCmdOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);
  return (
    <Session.Provider value={data}>
      <Notice.Provider value={notify}>
        <div className={`app app-workspace reception-motion ${lowPerformanceMode?'app-low-performance':''} ${location.pathname==='/'?'app-dashboard':''}`}>
                    <RouteExperience/>
          <SelectionMotion/>
          <a className="skip-to-content" href="#workspace-main">Skip to workspace</a>
          <Rail appName={config.value.general.appName} isAdmin={data.user.role==='administrator'} syncing={syncing} onSync={()=>void syncWithDatabase()}/>

          <div className="main-wrapper">
            <TopBar user={data.user} demo={Boolean(data.demo)} syncing={syncing} searchShortcut={searchShortcut} onSearch={()=>setCmdOpen(true)}/>

            {data.demo && (
              <div className="demo-banner" style={{background: 'var(--color-warning-bg)', color: 'var(--color-warning)', padding: '8px 24px', fontSize: '11px', textAlign: 'center'}}>
                Local preview <span aria-hidden="true">&middot;</span> Imported logbook snapshots may be included. Google writes are disabled.
              </div>
            )}

            <div className="workspace-content">
              <main id="workspace-main" tabIndex={-1} className="route-stage" key={location.pathname}>
                <Suspense fallback={<Loading/>}><Routes>
                  <Route path="/" element={<Dashboard/>}/>
                  <Route path="/new" element={<Intake/>}/>
                  <Route path="/samples" element={<SampleSearch/>}/>
                  <Route path="/worksheet" element={<WorksheetRoute/>}/>
                  <Route path="/samples/:id" element={<SampleDetailRoute/>}/>
                  <Route path="/reports" element={<ReportsRoute/>}/>
                  <Route path="/reports/:id" element={<ReportEditorRoute/>}/>
                  <Route path="/library" element={<FileLibraryRoute/>}/>
                  <Route path="/oos" element={<OosRoute/>}/>
                  <Route path="/shared" element={<SharedToolsRoute/>}/>
                  <Route path="/shared/:id" element={<SharedEditorRoute/>}/>
                  <Route path="/assistant" element={<AssistantRoute/>}/>
                  <Route path="/settings" element={data.user.role==='administrator'?<Suspense fallback={<Loading/>}><AdminCenter/></Suspense>:<><PageTitle glyph="settings" title="Settings" description="Administrator access is required to manage this workspace."/><ErrorBox message="Administrator access required"/></>}/>
                  <Route path="*" element={<><PageTitle title="Page not found" description="This address does not match a workspace page." action={<Link className="button secondary" to="/">Return to dashboard</Link>}/><ErrorBox message="Page not found"/></>}/>
                </Routes></Suspense>
              </main>
            </div>
          </div>

          <MobileDock user={data.user} demo={Boolean(data.demo)} syncing={syncing} onSync={()=>void syncWithDatabase()}/>
          <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} isAdmin={data.user.role==='administrator'} canLog={data.user.role!=='viewer'} />
          {location.pathname==='/worksheet'?null:<FloatingAssistant />}
          <DeploymentUpdate />

          {notice && (
            <div className={`toast ${notice.error?'bad':''}`} role={notice.error?'alert':'status'}>
              <span>{notice.text}</span>
              <button onClick={()=>setNotice(null)} aria-label="Dismiss notification">&times;</button>
            </div>
          )}
        </div>
      </Notice.Provider>
    </Session.Provider>
  );
}

export default function App(){
  const location = useLocation();
  const {data,error,reload}=useLoad(()=>api('/me'));
  const forceLogin = location.pathname === '/login' || new URLSearchParams(location.search).get('view') === 'login';
  if(!data || forceLogin){
    if(!error && !data && !forceLogin) return hasLoginHandoff()?<LoginConnecting/>:<Loading/>;
    const signIn=(!error&&forceLogin) || error==='Sign in to access the workspace'||error.includes('session expired');
    return (
      <div className="login-screen login-refined">
        <aside className="login-story" aria-label="IPI QC Microbiology">
          <div className="login-story-brand">
            <span className="login-wordmark">ipi<b>.</b></span>
            <span className="login-brand-division">QC Microbiology</span>
          </div>
          <div className="login-story-showcase">
            <h2>Care in every<br/>detail.</h2>
            <p>One workspace for the work behind every sample.</p>
          </div>
          <LoginFilm controls/>
          <div className="login-story-footer">
            <span>International Pharmaceuticals, Inc.</span>
            <span>Quality Control Division</span>
          </div>
        </aside>
        <section className="login-panel" aria-label="Sign in to IPI Micro-QC">
          <main className="login-card" aria-labelledby="login-heading">
            <h1 id="login-heading">{data?.user?'Welcome back.':'Sign in.'}</h1>
            <p className="login-kicker">Your laboratory, in focus.<br/>Continue to sample intake, worksheets, and report preparation.</p>
            {data?.user ? (
              <div className="login-authenticated-badge">
                <p className="login-authenticated-status">Active session</p>
                <div className="login-authenticated-user">
                  <span className="login-user-name">{data.user.name || data.user.email}</span>
                  <span className="login-user-email">{data.user.email}</span>
                </div>
                <Link to="/" onClick={rememberLoginHandoff} className="button primary login-enter-button">Enter laboratory workspace <ArrowRight size={18} aria-hidden="true"/></Link>
              </div>
            ) : signIn ? (
              <>
                <a className="login-google-button" href="/api/auth/login" onClick={rememberLoginHandoff}>
                  <svg className="google-mark" viewBox="0 0 48 48" aria-hidden="true"><path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.4 9.4 0 0 1-4.1 6.2v5.1h6.6c3.9-3.6 6.1-8.9 6.1-15Z"/><path fill="#34A853" d="M24 44c5.5 0 10.1-1.8 13.5-4.8l-6.6-5.1c-1.8 1.2-4.1 2-6.9 2-5.3 0-9.8-3.6-11.4-8.4H5.8V33A20 20 0 0 0 24 44Z"/><path fill="#FBBC05" d="M12.6 27.7a12 12 0 0 1 0-7.4V15H5.8a20 20 0 0 0 0 17.9l6.8-5.2Z"/><path fill="#EA4335" d="M24 11.9c3 0 5.7 1 7.8 3.1l5.9-5.9C34.1 5.8 29.5 4 24 4A20 20 0 0 0 5.8 15l6.8 5.3c1.6-4.8 6.1-8.4 11.4-8.4Z"/></svg>
                  <span>Sign in with Google</span>
                  <ArrowRight className="login-button-arrow" size={15} aria-hidden="true" />
                </a>
                <div className="login-access-note">
                  <span className="login-access-indicator" aria-hidden="true" />
                  <p>Use your authorized Google account.</p>
                </div>
              </>
            ) : (
              <div className="login-error-state">
                <ErrorBox message={error || 'Unable to connect to laboratory API'}/>
                <div className="login-error-actions">
                  <button type="button" className="button primary" onClick={reload}>Retry connection</button>
                </div>
              </div>
            )}
            <div className="login-card-footer">Access managed by your administrator.</div>
          </main>
        </section>
      </div>
    );
  }
  return <ConfigurationProvider loading={hasLoginHandoff()?<LoginConnecting/>:undefined}><WorkspaceArrival><Workspace data={data}/></WorkspaceArrival></ConfigurationProvider>;
}

