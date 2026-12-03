import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {useWorkspaceMotion} from '../motion';

/** ambient: corner patches dissolve and regrow; settle: patches fade in once; cover: a diagonal wave fills the
 *  screen; reveal: an opaque field dissolves outward from the centre. Transitions call onDone when finished. */
export type PixelMode='ambient'|'settle'|'cover'|'reveal';

const CELL=14;
const DURATION={ambient:0,settle:800,cover:450,reveal:450};
const NEON='255,32,112',SUN='252,255,26',OBSIDIAN='#0c0e09';
const hash=(x:number,y:number)=>{const s=Math.sin(x*127.1+y*311.7)*43758.5453;return s-Math.floor(s);};
const clamp=(v:number)=>v<0?0:v>1?1:v;

type Cell={x:number;y:number;rgb:string;weight:number;member:boolean;alpha:number;period:number;phase:number;diagonal:number;radial:number};

function layout(cols:number,rows:number):Cell[]{
  const cells:Cell[]=[];
  for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){
    // Ragged patches: the reach of each 3x3 block is jittered, measured from the nearest corner.
    const reach=8+10*hash(Math.floor(c/3),Math.floor(r/3)+40);
    const weight=clamp(1-Math.hypot(Math.min(c,cols-1-c)*.85,Math.min(r,rows-1-r))/reach);
    const noise=hash(c,r);
    cells.push({x:c*CELL,y:r*CELL,rgb:hash(c+9,r)<.72?NEON:SUN,weight,member:noise<weight*1.2,
      alpha:.06+.12*weight*hash(r,c+3),period:3500+6500*hash(c+1,r+7),phase:hash(c+5,r+2),
      diagonal:Math.min(1,(c+r)/Math.max(1,cols+rows-2)*.9+.1*hash(c+4,r+13)),
      radial:Math.min(1,Math.hypot((c+.5)/cols-.5,(r+.5)/rows-.5)/.7071*.85+.15*hash(c+2,r+11))});
  }
  return cells;
}

function draw(ctx:CanvasRenderingContext2D,cells:Cell[],width:number,height:number,mode:PixelMode,time:number,progress:number,hair:number){
  ctx.clearRect(0,0,width,height);
  if(mode==='cover'){ctx.fillStyle=OBSIDIAN;ctx.fillRect(0,0,width,height);}
  for(const cell of cells){
    let alpha=0;
    // Transitions: a narrow, ragged front of bright cells; behind it the cover settles to obsidian, the reveal opens.
    if(mode==='cover'){
      const local=clamp((progress-cell.diagonal*.78)/.22);
      alpha=local>0&&local<1?(1-local)*(.35+.6*cell.phase):local>=1&&cell.member?cell.alpha:0;
    }else if(mode==='reveal'){
      const local=clamp((progress-cell.radial*.82)/.18);
      if(local>=1)continue;
      ctx.fillStyle=OBSIDIAN;
      ctx.fillRect(cell.x,cell.y,CELL,CELL);
      alpha=local>0?(1-local)*(.4+.55*cell.phase):cell.member?cell.alpha:0;
    }else if(cell.member){
      const life=.5+.5*Math.sin((time/cell.period+cell.phase)*Math.PI*2);
      alpha=cell.alpha*clamp((life-.3)/.45);
      if(mode==='settle')alpha*=clamp((progress-(1-cell.weight)*.5)/.5);
    }
    if(alpha<.004)continue;
    ctx.fillStyle=`rgba(${cell.rgb},${alpha})`;
    ctx.fillRect(cell.x,cell.y,CELL,CELL);
    ctx.strokeStyle=`rgba(${cell.rgb},${Math.min(1,alpha*2.2)})`;
    ctx.strokeRect(cell.x+hair/2,cell.y+hair/2,CELL-hair,CELL-hair);
  }
}

export function PixelField({mode='ambient',onDone,className}:{mode?:PixelMode;onDone?:()=>void;className?:string}){
  const motion=useWorkspaceMotion();
  const canvasRef=useRef<HTMLCanvasElement>(null);
  const done=useRef(onDone);
  done.current=onDone;
  const [inView,setInView]=useState(true);
  const scene=useRef<{render(time:number,progress:number):void}|null>(null);
  const elapsed=useRef(0);
  const still=!motion.animate;

  useEffect(()=>{
    const canvas=canvasRef.current;
    if(!canvas)return;
    const observer=new IntersectionObserver(([entry])=>setInView(entry.isIntersecting));
    observer.observe(canvas);
    return()=>observer.disconnect();
  },[]);

  // Layout effect: the first frame paints before the browser does, so cover/reveal never flash what is beneath.
  useLayoutEffect(()=>{
    const canvas=canvasRef.current,ctx=canvas?.getContext('2d');
    if(!canvas||!ctx)return;
    let cells:Cell[]=[],width=0,height=0,ratio=1,last=[0,still?1:0];
    const render=(time:number,progress:number)=>{last=[time,progress];draw(ctx,cells,width,height,mode,time,progress,1/ratio);};
    const resize=()=>{
      width=canvas.clientWidth;height=canvas.clientHeight;ratio=Math.min(devicePixelRatio||1,2);
      canvas.width=Math.max(1,Math.round(width*ratio));canvas.height=Math.max(1,Math.round(height*ratio));
      ctx.setTransform(ratio,0,0,ratio,0,0);ctx.lineWidth=1/ratio;
      cells=layout(Math.ceil(width/CELL),Math.ceil(height/CELL));
      render(last[0],last[1]);
    };
    elapsed.current=0;
    resize();
    scene.current={render};
    const sizes=new ResizeObserver(resize);
    sizes.observe(canvas);
    return()=>{sizes.disconnect();scene.current=null;};
  },[mode,still]);

  // Transitions under reduced motion (or the motion preference off) jump to their final frame.
  useEffect(()=>{
    if(mode!=='ambient'&&still)done.current?.();
  },[mode,still]);

  const running=!still&&inView&&motion.visible;
  useEffect(()=>{
    if(!running)return;
    const duration=DURATION[mode];
    let frame=0,last=performance.now();
    const tick=(now:number)=>{
      elapsed.current+=Math.min(now-last,100);last=now;
      const progress=duration?clamp(elapsed.current/duration):1;
      scene.current?.render(elapsed.current,progress);
      if(duration&&progress>=1){if(mode!=='settle')done.current?.();return;}
      frame=requestAnimationFrame(tick);
    };
    frame=requestAnimationFrame(tick);
    return()=>cancelAnimationFrame(frame);
  },[mode,running]);

  return <canvas ref={canvasRef} className={`pixel-field pixel-field--${mode}${className?` ${className}`:''}`} aria-hidden="true"/>;
}
