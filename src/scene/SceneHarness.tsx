import {BlobField} from './BlobField';

/** DEV-only stage (main.tsx ?scene=preview|record): BlobField alone, with a spacer in preview to test off-screen pausing. */
export function SceneHarness({scene}:{scene:string}){
  const variant=new URLSearchParams(location.search).get('variant')==='hero'?'hero':'login';
  const height=variant==='hero'&&scene!=='record'?240:'100vh';
  return <div style={{background:'#0c0e09',minHeight:'100vh'}}>
    <div style={{height}}><BlobField variant={variant}/></div>
    {scene==='preview'&&<div style={{height:'200vh'}}/>}
  </div>;
}
