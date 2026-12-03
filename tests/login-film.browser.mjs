import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {build} from 'esbuild';
import {chromium} from '@playwright/test';
import {loadStyles} from './css-cascade.mjs';

const styles=await loadStyles({exclude:['tailwind.css']});
const bundle=await build({
  write:false,bundle:true,format:'iife',jsx:'automatic',loader:{'.css':'empty'},define:{'process.env.NODE_ENV':'"production"'},
  stdin:{resolveDir:process.cwd(),loader:'tsx',contents:`
    import React from 'react';
    import {createRoot} from 'react-dom/client';
    import {Loading,LoginConnecting,WorkspaceArrival} from './src/LoginFilm';
    const root=createRoot(document.getElementById('root'));
    let arrivalKey=0;
    window.loading=()=>root.render(<Loading/>);
    window.connecting=()=>root.render(<LoginConnecting/>);
    window.arrival=()=>{
      sessionStorage.setItem('ipi.login.handoff',String(Date.now()));
      root.render(<WorkspaceArrival key={++arrivalKey}><main id="workspace-main" tabIndex={-1}>Ready workspace</main></WorkspaceArrival>);
    };
    window.loading();
  `},
});
const released=()=>!document.querySelector('.login-arrival')&&!document.querySelector('[inert]');
const browser=await chromium.launch({channel:'msedge',headless:true,args:['--no-proxy-server']});
try{
  await mkdir('output/playwright',{recursive:true});
  for(const width of [1440,390]){
    const page=await browser.newPage({viewport:{width,height:900}});
    const errors=[];page.on('pageerror',error=>errors.push(error.message));
    await page.route('**/*',route=>route.abort());
    await page.route('http://ipi.test/',route=>route.fulfill({contentType:'text/html',body:'<html data-theme="dark"><body><div id="root"></div></body></html>'}));
    await page.goto('http://ipi.test/');
    for(const css of styles)await page.addStyleTag({content:css});
    await page.addScriptTag({content:bundle.outputFiles[0].text});

    // Loader: three goo circles that move, and hold still under reduced motion.
    await page.getByRole('status').filter({hasText:'Preparing your workspace'}).waitFor();
    assert.equal(await page.locator('.culture-loading .goo-dot').count(),3,'three-circle goo loader');
    assert.ok(await page.locator('.goo-dot').first().evaluate(el=>el.getAnimations().length>0),'loader animates');
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.waitForFunction(()=>[...document.querySelectorAll('.goo-loader *')].every(el=>!el.getAnimations().length),null,{timeout:1000})
      .catch(()=>assert.fail('reduced motion holds the loader still'));

    // Connecting: the corner pixel field sits behind a transparent loader.
    await page.evaluate(()=>window.connecting());
    await page.getByRole('status').filter({hasText:'Connecting to your workspace'}).waitFor();
    assert.equal(await page.locator('.login-connecting canvas.login-grid-edge').count(),1);
    assert.equal(await page.locator('.culture-loading').evaluate(el=>getComputedStyle(el).backgroundColor),'rgba(0, 0, 0, 0)','loading surface lets the grid remain visible');
    await page.screenshot({path:`output/playwright/login-connecting-${width}.png`});

    // Reduced motion: the workspace is released at once.
    await page.evaluate(()=>window.arrival());
    await page.waitForFunction(released);
    await page.waitForFunction(()=>document.activeElement.id==='workspace-main');

    // Full reveal: covered and inert, then released with focus in the workspace.
    await page.emulateMedia({reducedMotion:'no-preference'});
    await page.evaluate(()=>window.arrival());
    await page.locator('.login-arrival .login-arrival-grid canvas').waitFor();
    assert.equal(await page.locator('[inert]').count(),1,'workspace is inert while covered');
    await page.locator('.login-arrival.is-reveal').waitFor({timeout:1500});
    await page.screenshot({path:`output/playwright/login-arrival-${width}.png`});
    await page.waitForFunction(released,null,{timeout:2000});
    await page.waitForFunction(()=>document.activeElement.id==='workspace-main');

    // Skip.
    await page.evaluate(()=>window.arrival());
    await page.getByRole('button',{name:'Skip animation'}).click();
    await page.waitForFunction(released);
    await page.waitForFunction(()=>document.activeElement.id==='workspace-main');

    // Reduced motion switched on mid-reveal settles immediately and focus lands in the workspace.
    await page.evaluate(()=>window.arrival());
    await page.locator('.login-arrival.is-reveal').waitFor({timeout:1500});
    const switched=Date.now();
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.waitForFunction(released);
    assert.ok(Date.now()-switched<300,`reduced motion mid-reveal released in ${Date.now()-switched}ms`);
    await page.waitForFunction(()=>document.getElementById('workspace-main').contains(document.activeElement));

    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'connecting and arrival have no horizontal overflow');
    assert.deepEqual(errors,[]);
    console.log(`PASS ${width}px: goo loader, reduced motion still, connecting grid, reveal/skip release inert and focus, reduced motion mid-reveal, no overflow`);
    await page.close();
  }
  if(process.env.LOGIN_PREVIEW_URL){
    for(const width of [1440,390]){
      const page=await browser.newPage({viewport:{width,height:900}});
      const errors=[];page.on('pageerror',error=>errors.push(error.message));
      await page.route('**/api/**',route=>route.fulfill({status:401,contentType:'application/json',body:JSON.stringify({error:'Sign in to access the workspace'})}));
      await page.goto(`${process.env.LOGIN_PREVIEW_URL}/login`);
      try{await page.getByRole('heading',{name:'Sign in.',exact:true}).waitFor();}
      catch(error){
        await page.screenshot({path:`output/playwright/login-live-failure-${width}.png`,fullPage:true});
        console.error({errors,body:(await page.locator('body').innerText()).slice(0,1600)});
        throw error;
      }
      assert.equal(await page.locator('.login-grid-edge').count(),1,'pixel field frames the form');
      assert.equal(await page.getByRole('link',{name:'Sign in with Google'}).getAttribute('href'),'/api/auth/login');
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'live login has no overflow');
      await page.screenshot({path:`output/playwright/login-live-${width}.png`,fullPage:true});
      assert.deepEqual(errors,[]);
      console.log(`PASS live ${width}px: Vite login, Google link, pixel field, no overflow or runtime errors`);
      await page.close();
    }
  }
}finally{await browser.close();}
