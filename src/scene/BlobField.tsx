import {useEffect,useRef,useState} from 'react';
import {isConstrainedDevice,useWorkspaceMotion} from '../motion';
import {BLOBS,BLOBS_NEON,FRAG,VERT} from './blob.frag.glsl';

type Variant='login'|'hero';
type Mode='webgl'|'video'|'poster';
type Scene={draw(t:number):void;resize():void};

const PERIOD=12;
const DPR_CAP=1.5;
const RENDER_SCALE=.75;
const PARALLAX_PX=12;
const POSTER='/media/blob-poster.webp';
const TAU=Math.PI*2;

// [x across the width 0..1, y in height units (up), radius, depth 0..1]; first BLOBS_NEON are neon, the rest ink.
const LAYOUTS:Record<Variant,number[][]>={
  login:[
    [.16,.2,.25,.7],[.3,-.12,.2,.4],[.1,-.36,.16,.9],[.63,.28,.18,.5],[.8,-.16,.27,.8],[.94,.3,.15,.3],[.5,-.4,.13,.6],[.45,.06,.11,.2],
    [.38,.3,.21,.6],[.22,.02,.14,1],[.66,-.02,.22,.3],[.9,-.42,.16,.7],[.03,.42,.13,.4],[.57,.47,.12,.9],
  ],
  hero:[
    [.52,-.36,.34,.6],[.62,.26,.42,.4],[.75,-.3,.46,.8],[.88,.32,.4,.5],[1,-.14,.48,.9],[.69,.64,.22,.3],[.95,-.64,.28,.7],[.46,.42,.2,.2],
    [.57,0,.26,.5],[.7,.05,.32,.9],[.82,-.02,.36,.3],[.94,.14,.3,.7],[1.04,.52,.3,.6],[.8,-.62,.25,1],
  ],
};

/** Blob centres/radii at time t, periodic with PERIOD (integer frequencies), in shader units (height = 1). */
function blobs(variant:Variant,t:number,aspect:number,parallax:[number,number],out:Float32Array){
  const phase=(t/PERIOD)%1;
  LAYOUTS[variant].forEach(([x,y,r,depth],i)=>{
    const seed=i*2.399963,fx=1+(i%2),fy=1+((i+1)%2),amp=variant==='hero'?.05:.075;
    out[i*4]=(x-.5)*aspect+amp*(1+i%3*.4)*Math.sin(TAU*fx*phase+seed)+parallax[0]*(.4+.6*depth);
    out[i*4+1]=y+amp*Math.cos(TAU*fy*phase+seed*1.3)+parallax[1]*(.4+.6*depth);
    out[i*4+2]=r*(1+.07*Math.sin(TAU*(1+i%3)*phase+seed*.7));
    out[i*4+3]=depth*.12;
  });
  return out;
}

function compile(gl:WebGL2RenderingContext,type:number,source:string){
  const shader=gl.createShader(type)!;
  gl.shaderSource(shader,source);
  gl.compileShader(shader);
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(shader)??'shader compile failed');
  return shader;
}

function createScene(canvas:HTMLCanvasElement,variant:Variant,record:boolean,parallax:[number,number]):Scene|null{
  const gl=canvas.getContext('webgl2',{antialias:false,alpha:false,depth:false,stencil:false,powerPreference:'low-power',preserveDrawingBuffer:record});
  if(!gl)return null;
  const program=gl.createProgram()!;
  gl.attachShader(program,compile(gl,gl.VERTEX_SHADER,VERT));
  gl.attachShader(program,compile(gl,gl.FRAGMENT_SHADER,FRAG));
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(program)??'shader link failed');
  gl.useProgram(program);
  const at=(name:string)=>gl.getUniformLocation(program,name);
  const [uRes,uBlob]=[at('uRes'),at('uBlob')];
  // Video encoding destroys stipple, so recorded media is smooth and gets CSS grain back on playback.
  gl.uniform1f(at('uGrain'),record?0:1);
  gl.uniform1f(at('uHero'),variant==='hero'?1:0);
  const data=new Float32Array(BLOBS*4);
  const scale=record?1:RENDER_SCALE;
  return {
    resize(){
      const ratio=Math.min(devicePixelRatio||1,DPR_CAP)*scale;
      canvas.width=Math.max(1,Math.round(canvas.clientWidth*ratio));
      canvas.height=Math.max(1,Math.round(canvas.clientHeight*ratio));
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.uniform2f(uRes,canvas.width,canvas.height);
    },
    draw(t){
      const h=canvas.clientHeight||1;
      gl.uniform4fv(uBlob,blobs(variant,t,canvas.width/canvas.height,[parallax[0]/h,-parallax[1]/h],data));
      gl.drawArrays(gl.TRIANGLES,0,3);
    },
  };
}

const recordMode=()=>import.meta.env.DEV&&new URLSearchParams(location.search).get('scene')==='record';

function initialMode():'webgl'|'video'{
  if(recordMode())return 'webgl';
  return isConstrainedDevice()||innerWidth<768?'video':'webgl';
}

/** Grainy neon/sun metaball scene: live WebGL2, else a recorded loop, else a still poster. */
export function BlobField({variant,className}:{variant:Variant;className?:string}){
  const motion=useWorkspaceMotion();
  const saveData=Boolean((navigator as Navigator&{connection?:{saveData?:boolean}}).connection?.saveData);
  const [base,setBase]=useState(initialMode);
  const mode:Mode=(motion.reduced||saveData)&&!recordMode()?'poster':base;
  const root=useRef<HTMLDivElement>(null);
  const canvasRef=useRef<HTMLCanvasElement>(null);
  const videoRef=useRef<HTMLVideoElement>(null);
  const scene=useRef<Scene|null>(null);
  const time=useRef(0);
  const [inView,setInView]=useState(true);
  const running=mode!=='poster'&&inView&&motion.visible&&motion.enabled;

  useEffect(()=>{
    const element=root.current;
    if(!element)return;
    const observer=new IntersectionObserver(([entry])=>setInView(entry.isIntersecting));
    observer.observe(element);
    return()=>observer.disconnect();
  },[]);

  // WebGL lifetime: built once per webgl mount; a lost context drops to the video loop (its poster covers the swap).
  const pointer=useRef<[number,number]>([0,0]);
  useEffect(()=>{
    const canvas=canvasRef.current;
    if(mode!=='webgl'||!canvas)return;
    const record=recordMode();
    let created:Scene|null=null;
    try{created=createScene(canvas,variant,record,pointer.current);}
    catch(error){if(import.meta.env.DEV)console.warn('BlobField shader failed; using video',error);}
    if(!created){setBase('video');return;}
    scene.current=created;
    created.resize();
    created.draw(time.current);
    const lost=(event:Event)=>{event.preventDefault();scene.current=null;setBase('video');};
    canvas.addEventListener('webglcontextlost',lost);
    const sizes=new ResizeObserver(()=>{created.resize();created.draw(time.current);});
    sizes.observe(canvas);
    if(record)(window as unknown as {__blobScene?:unknown}).__blobScene={canvas,render:(t:number)=>created.draw(t)};
    return()=>{canvas.removeEventListener('webglcontextlost',lost);sizes.disconnect();scene.current=null;};
  },[mode,variant]);

  // Frame loop: only while visible, on screen and motion is allowed. Record mode is driven by the recorder instead.
  useEffect(()=>{
    if(mode!=='webgl'||!running||recordMode())return;
    const target:[number,number]=[0,0];
    const fine=matchMedia('(pointer: fine)').matches&&innerWidth>=1024;
    const move=(event:PointerEvent)=>{target[0]=(event.clientX/innerWidth-.5)*2*PARALLAX_PX;target[1]=(event.clientY/innerHeight-.5)*2*PARALLAX_PX;};
    if(fine)addEventListener('pointermove',move,{passive:true});
    let frame=0,last=performance.now();
    const tick=(now:number)=>{
      time.current=(time.current+Math.min(now-last,100)/1000)%PERIOD;
      last=now;
      pointer.current[0]+=(target[0]-pointer.current[0])*.06;
      pointer.current[1]+=(target[1]-pointer.current[1])*.06;
      scene.current?.draw(time.current);
      const element=root.current as (HTMLDivElement&{blobFrames?:number})|null;
      if(element)element.blobFrames=(element.blobFrames??0)+1;
      frame=requestAnimationFrame(tick);
    };
    frame=requestAnimationFrame(tick);
    return()=>{cancelAnimationFrame(frame);removeEventListener('pointermove',move);};
  },[mode,running]);

  useEffect(()=>{
    const video=videoRef.current;
    if(mode!=='video'||!video)return;
    if(running)void video.play().catch(()=>{/* Autoplay refused: the poster stays. */});
    else video.pause();
  },[mode,running]);

  return <div ref={root} className={`blob-field blob-field--${variant}${className?` ${className}`:''}`} data-mode={mode} aria-hidden="true">
    {mode==='webgl'&&<canvas ref={canvasRef}/>}
    {mode==='video'&&<video ref={videoRef} muted loop playsInline autoPlay preload="auto" poster={POSTER}>
      <source src="/media/blob-loop.webm" type="video/webm"/>
      <source src="/media/blob-loop.mp4" type="video/mp4"/>
    </video>}
    {mode==='poster'&&<img src={POSTER} alt="" decoding="async"/>}
  </div>;
}
