import {useEffect,useRef,useState} from 'react';

// Each fact: a short hook, then the "aha". Keep them verifiable; no sample data is used here.
const facts:[string,string][]=[
 ['Microbiology’s favourite jelly came from a kitchen.','Fanny Hesse suggested agar in 1881 because it held her fruit jellies firm in summer heat. Gelatin melted; agar did not.'],
 ['Penicillin began as a contaminated plate.','In 1928 Alexander Fleming came back from holiday to find mould clearing the Staphylococcus around it.'],
 ['Your endotoxin test runs on crab blood.','The LAL test uses horseshoe crab blood cells, which clot when they meet bacterial endotoxin.'],
 ['Autoclaves work because of pressure, not just heat.','At about 1 bar above atmospheric, steam reaches 121 °C. Open-pot boiling never gets past 100 °C.'],
 ['HEPA filters catch the tiniest particles more easily.','0.3 µm is their hardest size. Smaller particles zig-zag by diffusion and get trapped more readily.'],
 ['The stethoscope was invented out of politeness.','In 1816 René Laennec rolled paper into a tube rather than press his ear to a patient’s chest.'],
 ['A single E. coli can become a billion overnight.','In ideal broth it divides roughly every 20 minutes. Thirty doublings is about ten hours.'],
 ['You carry about as many bacteria as human cells.','Current estimates put both near 30 to 40 trillion, so the ratio is close to one to one.'],
 ['PCR exists thanks to a Yellowstone hot spring.','Taq polymerase from Thermus aquaticus survives the heat cycles that would wreck most enzymes.'],
 ['The first X-ray of a person showed a wedding ring.','Wilhelm Röntgen imaged his wife Anna Bertha’s hand in 1895. Her ring is plainly visible.'],
 ['Handwashing was once a radical idea.','In 1847 Ignaz Semmelweis had doctors scrub with chlorinated lime, and maternal deaths on his ward fell sharply.'],
 ['The Petri dish is named after an assistant.','Julius Richard Petri designed it in 1887 while working in Robert Koch’s lab.'],
 ['One pacemaker patient outlived his surgeon and inventor.','Arne Larsson received the first implanted pacemaker in 1958 and used 26 devices over his life.'],
 ['Pulse oximeters read colour, not oxygen.','Oxygenated and deoxygenated haemoglobin absorb red and infrared light differently. Takuo Aoyagi used that in 1974.'],
 ['CRISPR started as a bacterial immune system.','Bacteria store snippets of viral DNA as a memory, then use Cas enzymes to cut matching invaders.'],
 ['Some bacteria shrug off a thousand lethal doses.','Deinococcus radiodurans repairs its shattered DNA after radiation far beyond what kills a human.'],
 ['MRI images you through the water in your body.','It maps how hydrogen nuclei realign in a strong magnetic field. No ionising radiation is involved.'],
 ['Smallpox is the only human disease ever eradicated.','The World Health Assembly declared it gone in 1980, after a global vaccination campaign.'],
];

const palettes=[['#ff2070','#fcff1a','#7cf2d4'],['#ff2070','#9b7bff','#fcff1a'],['#fcff1a','#7cf2d4','#ff8a3d'],['#ff4d8f','#59c3ff','#f6f7f2']];
const modes=['colonies','flow','cells'] as const;
const shuffled=()=>facts.map(f=>[Math.random(),f] as const).sort((a,b)=>a[0]-b[0]).map(x=>x[1]);

// Seeded generative canvas: a different mode, palette and density on every mount.
function useArt(canvas:React.RefObject<HTMLCanvasElement|null>){
 useEffect(()=>{
  const el=canvas.current,ctx=el?.getContext('2d');if(!el||!ctx)return;
  const mode=modes[Math.floor(Math.random()*modes.length)],colors=palettes[Math.floor(Math.random()*palettes.length)];
  const still=matchMedia('(prefers-reduced-motion: reduce)').matches,seed=Math.random()*1000,dpr=Math.min(devicePixelRatio||1,2);
  let w=0,h=0,frame=0,raf=0;
  const pick=()=>colors[Math.floor(Math.random()*colors.length)];
  const resize=()=>{w=el.clientWidth;h=el.clientHeight;el.width=w*dpr;el.height=h*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);ctx.fillStyle='#0c0e09';ctx.fillRect(0,0,w,h);};
  resize();
  const n=mode==='flow'?260:mode==='cells'?22:14;
  const dots=Array.from({length:n},()=>({x:Math.random()*w,y:Math.random()*h,r:mode==='colonies'?0:4+Math.random()*16,max:10+Math.random()*Math.min(w,h)*.22,c:pick(),a:Math.random()*Math.PI*2,v:.2+Math.random()*.6,born:Math.random()*240}));
  const step=()=>{
   frame++;const t=frame/60;
   if(mode==='flow'){
    ctx.fillStyle='rgba(12,14,9,.06)';ctx.fillRect(0,0,w,h);
    for(const d of dots){const a=Math.sin(d.x*.006+seed)*2+Math.cos(d.y*.007+t*.3)*2;d.x+=Math.cos(a)*d.v*1.6;d.y+=Math.sin(a)*d.v*1.6;
     if(d.x<0||d.x>w||d.y<0||d.y>h){d.x=Math.random()*w;d.y=Math.random()*h;}
     ctx.fillStyle=d.c;ctx.globalAlpha=.9;ctx.fillRect(d.x,d.y,2,2);}
   }else if(mode==='colonies'){
    ctx.fillStyle='rgba(12,14,9,.04)';ctx.fillRect(0,0,w,h);
    for(const d of dots){if(frame<d.born)continue;
     if(d.r>=d.max){Object.assign(d,{x:Math.random()*w,y:Math.random()*h,r:0,max:10+Math.random()*Math.min(w,h)*.22,c:pick()});}
     d.r+=d.v*.35;ctx.globalAlpha=.9*(1-d.r/d.max);ctx.strokeStyle=d.c;ctx.lineWidth=1.6;
     ctx.beginPath();for(let i=0;i<=48;i++){const a=i/48*Math.PI*2,rr=d.r*(1+.08*Math.sin(a*6+seed+d.a));i?ctx.lineTo(d.x+Math.cos(a)*rr,d.y+Math.sin(a)*rr):ctx.moveTo(d.x+Math.cos(a)*rr,d.y+Math.sin(a)*rr);}ctx.stroke();}
   }else{
    ctx.fillStyle='rgba(12,14,9,.22)';ctx.fillRect(0,0,w,h);
    for(const d of dots){d.a+=(Math.sin(t+d.born)*.04);d.x=(d.x+Math.cos(d.a)*d.v+w)%w;d.y=(d.y+Math.sin(d.a)*d.v+h)%h;
     ctx.globalAlpha=.85;ctx.strokeStyle=d.c;ctx.lineWidth=1.5;ctx.beginPath();ctx.ellipse(d.x,d.y,d.r*1.6,d.r,d.a,0,Math.PI*2);ctx.stroke();
     ctx.globalAlpha=.25;ctx.fillStyle=d.c;ctx.beginPath();ctx.arc(d.x+Math.cos(d.a)*d.r*.5,d.y,d.r*.35,0,Math.PI*2);ctx.fill();}
   }
   ctx.globalAlpha=1;
  };
  if(still){for(let i=0;i<240;i++)step();}
  else{const loop=()=>{step();raf=requestAnimationFrame(loop);};loop();}
  const observer=new ResizeObserver(()=>{if(el.clientWidth!==w)resize();if(still)for(let i=0;i<240;i++)step();});observer.observe(el);
  return ()=>{cancelAnimationFrame(raf);observer.disconnect();};
 },[canvas]);
}

export function LoadingBanner(){
 const canvas=useRef<HTMLCanvasElement>(null),[deck]=useState(shuffled),[index,setIndex]=useState(0);
 useArt(canvas);
 useEffect(()=>{const timer=setTimeout(()=>setIndex(i=>(i+1)%deck.length),14000);return ()=>clearTimeout(timer);},[index,deck.length]);
 const [hook,aha]=deck[index];
 return <section className="loading-banner" aria-label="Something to read while your report prepares">
  <canvas ref={canvas} className="loading-banner-art" aria-hidden="true"/>
  <div className="loading-banner-copy" key={index}>
   <span className="loading-banner-kicker">Did you know · {index+1} of {deck.length}</span>
   <h2>{hook.split(' ').map((word,i)=><span key={i} style={{animationDelay:`${i*55}ms`}}>{word}</span>).flatMap((word,i)=>i?[' ',word]:[word])}</h2>
   <p style={{animationDelay:`${hook.split(' ').length*55+250}ms`}}>{aha}</p>
  </div>
  <button type="button" className="loading-banner-next" onClick={()=>setIndex(i=>(i+1)%deck.length)}>Another fact</button>
 </section>;
}
