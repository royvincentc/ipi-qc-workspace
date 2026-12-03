import {Fragment,useEffect,useId,useRef,useState,type CSSProperties,type ReactNode,type MouseEvent} from 'react';
import {PixelField} from './scene/PixelField';
import {useWorkspaceMotion} from './motion';

const intentKey='ipi.login.handoff';
const HEADLINES=['Log the sample.','Read the plate.','Prepare the report.'];

export function hasLoginHandoff(){
  try{
    const timestamp=Number(sessionStorage.getItem(intentKey));
    return timestamp>0&&Date.now()-timestamp>=0&&Date.now()-timestamp<10*60_000;
  }catch{return false;}
}

export function rememberLoginHandoff(event:MouseEvent<HTMLAnchorElement>){
  if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  try{sessionStorage.setItem(intentKey,String(Date.now()));}catch{/* Sign-in works without browser storage. */}
}

/** Letter-split headline, one of three lines per visit; screen readers get the plain sentence. */
export function LoginHeadline(){
  const [line]=useState(()=>HEADLINES[Math.floor(Math.random()*HEADLINES.length)]);
  let index=0;
  return <p className="login-headline">
    <span className="sr-only">{line}</span>
    <span aria-hidden="true">{line.split(' ').map((word,w)=><Fragment key={w}>{w?' ':''}<span className="login-word">
      {[...word].map(letter=><span key={index} className={`login-letter${letter==='.'?' is-stop':''}`} style={{'--i':index++} as CSSProperties}>{letter}</span>)}
    </span></Fragment>)}</span>
  </p>;
}

/** Three neon/sun circles merging through an SVG goo filter. */
function GooLoader(){
  const id=`goo-${useId().replace(/[^\w-]/g,'')}`;
  return <svg className="goo-loader" viewBox="0 0 120 120" aria-hidden="true">
    <defs><filter id={id}>
      <feGaussianBlur in="SourceGraphic" stdDeviation="7" result="blur"/>
      <feColorMatrix in="blur" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 20 -8"/>
    </filter></defs>
    <g filter={`url(#${id})`}>
      <circle className="goo-dot is-a" cx="60" cy="60" r="20"/>
      <circle className="goo-dot is-b" cx="60" cy="60" r="16"/>
      <circle className="goo-dot is-c" cx="60" cy="60" r="13"/>
    </g>
  </svg>;
}

export function Loading({label='Preparing your workspace',compact=false}:{label?:string;compact?:boolean}){
  return <div className={`loading-state culture-loading${compact?' is-compact':''}`} role="status" aria-live="polite"><GooLoader/><span>{label}</span></div>;
}

export function LoginConnecting(){
  return <div className="login-connecting"><PixelField mode="settle" className="login-grid-edge"/><Loading label="Connecting to your workspace…"/></div>;
}

export function WorkspaceArrival({children}:{children:ReactNode}){
  const [arriving,setArriving]=useState(hasLoginHandoff);
  const [phase,setPhase]=useState<'cover'|'reveal'>('cover');
  const motion=useWorkspaceMotion();
  const focusAfterArrival=useRef(arriving);
  useEffect(()=>{
    try{sessionStorage.removeItem(intentKey);}catch{/* This marker never grants access. */}
    if(arriving)return;
    if(focusAfterArrival.current&&(document.activeElement===document.body||!document.activeElement))document.getElementById('workspace-main')?.focus({preventScroll:true});
    focusAfterArrival.current=false;
  },[arriving]);
  // Reduced motion (also switched on mid-reveal) or the motion preference off: enter at once.
  useEffect(()=>{if(arriving&&!motion.animate)setArriving(false);},[arriving,motion.animate]);
  useEffect(()=>{
    if(!arriving)return;
    // A stalled animation (hidden tab, failed canvas) must never leave the authenticated workspace covered.
    const timer=window.setTimeout(()=>setArriving(false),2500);
    return()=>window.clearTimeout(timer);
  },[arriving]);
  const covering=arriving&&motion.animate;
  return <><div className="workspace-arrival-content" inert={covering||undefined}>{children}</div>{covering&&<div className={`login-arrival is-${phase}`}>
    <div className="login-arrival-grid" aria-hidden="true">
      <PixelField mode={phase} onDone={phase==='cover'?()=>setPhase('reveal'):()=>setArriving(false)}/>
    </div>
    <button type="button" onClick={()=>setArriving(false)}>Skip animation</button>
  </div>}</>;
}
