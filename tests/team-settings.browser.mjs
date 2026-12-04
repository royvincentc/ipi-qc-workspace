import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';

// Task 13: library, shared tools, assistant and settings fit phones; settings nav is not sun-filled;
// the floating assistant trigger stays clear of form fields and the dock on phones.
const base = process.env.BASE_URL;
if (!base) {
  console.log('SKIP team/settings checks: set BASE_URL to the running demo Vite URL, e.g. BASE_URL=http://127.0.0.1:5174');
  process.exit(0);
}
const browser = await chromium.launch({channel: 'msedge', headless: true, args: ['--no-proxy-server']});
// Never reach the paid assistant backend.
const stubAi = page => page.route('**/api/ai/**', route => route.fulfill({json: {role: 'model', parts: [{text: 'Stubbed reply.'}]}}));
try {
  for (const width of [1440, 390]) {
    const page = await browser.newPage({viewport: {width, height: 900}});
    await stubAi(page);
    for (const path of ['/library', '/shared', '/assistant', '/settings']) {
      await page.goto(base + path);
      await page.locator('main#workspace-main h1, main h1').first().waitFor();
      await page.waitForTimeout(400);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert.ok(overflow <= 0, `${path} at ${width}px overflows the page by ${overflow}px`);
    }
    if (width === 1440) {
      const active = page.locator('.settings-nav > button.active');
      await active.waitFor();
      const bg = await active.evaluate(el => getComputedStyle(el).backgroundColor);
      assert.notEqual(bg, 'rgb(252, 255, 26)', 'settings active nav item must not be sun-filled');
      assert.equal(await page.getByLabel('Theme', {exact: true}).count(), 0, 'dark-only app has no Theme setting');
    }
    console.log(`PASS team/settings ${width}px: no page overflow on /library, /shared, /assistant, /settings`);
    await page.close();
  }

  const phone = await browser.newPage({viewport: {width: 390, height: 844}});
  await stubAi(phone);
  await phone.goto(base + '/new');
  const trigger = phone.getByRole('button', {name: 'Open QC Assistant'});
  await trigger.waitFor();
  await phone.waitForTimeout(400);
  const clash = await trigger.evaluate(button => {
    const r = button.getBoundingClientRect();
    const hit = el => { const b = el.getBoundingClientRect(); return b.width > 0 && b.height > 0 && b.left < r.right && b.right > r.left && b.top < r.bottom && b.bottom > r.top; };
    const visible = el => getComputedStyle(el).visibility !== 'hidden' && el.getClientRects().length > 0;
    const fields = [...document.querySelectorAll('input:not([type=hidden]), select, textarea')].filter(el => visible(el) && hit(el)).map(el => el.getAttribute('aria-label') || el.name || el.id || el.tagName);
    const dock = document.querySelector('.shell-dock');
    return {fields, dock: dock && visible(dock) && hit(dock)};
  });
  assert.deepEqual(clash.fields, [], `assistant trigger overlaps fields: ${clash.fields.join(', ')}`);
  assert.equal(clash.dock, false, 'assistant trigger overlaps the mobile dock');
  // Scroll through the form: the trigger must not sit on any field at any scroll position.
  const covered = await phone.evaluate(async () => {
    const button = document.querySelector('[aria-label="Open QC Assistant"]');
    const hits = new Set();
    for (let y = 0; y <= document.documentElement.scrollHeight; y += 200) {
      window.scrollTo(0, y);
      await new Promise(requestAnimationFrame);
      const r = button.getBoundingClientRect();
      for (const el of document.querySelectorAll('input:not([type=hidden]), select, textarea')) {
        const b = el.getBoundingClientRect();
        if (b.width && b.height && b.left < r.right && b.right > r.left && b.top < r.bottom && b.bottom > r.top) hits.add(el.getAttribute('aria-label') || el.name || el.id || el.tagName);
      }
    }
    return [...hits];
  });
  assert.deepEqual(covered, [], `assistant trigger covers fields while scrolling: ${covered.join(', ')}`);
  await trigger.click();
  const drawer = phone.locator('dialog.assistant-drawer');
  await drawer.waitFor();
  const sheet = await drawer.evaluate(el => { const r = el.getBoundingClientRect(); return {bottom: Math.round(r.bottom), width: Math.round(r.width), vh: innerHeight, vw: innerWidth}; });
  assert.ok(sheet.bottom >= sheet.vh - 1 && sheet.width >= sheet.vw - 1, `assistant drawer is a bottom sheet on phone (${JSON.stringify(sheet)})`);
  console.log('PASS floating assistant 390px: trigger clear of fields and dock, drawer is a bottom sheet');
  // Interface motion switch writes the same preference the workspace motion hook reads.
  const motionPage = await browser.newPage({viewport: {width: 1440, height: 900}});
  await stubAi(motionPage);
  await motionPage.goto(base + '/settings?section=appearance');
  const motionSwitch = motionPage.getByRole('switch', {name: 'Interface motion'});
  await motionSwitch.waitFor();
  if (await motionSwitch.isChecked()) await motionSwitch.click();
  assert.equal(await motionPage.evaluate(() => localStorage.getItem('ipi.reception.motion')), 'off', 'motion switch off stores "off"');
  await motionSwitch.click();
  assert.equal(await motionPage.evaluate(() => localStorage.getItem('ipi.reception.motion')), 'on', 'motion switch on stores "on"');
  console.log('PASS interface motion switch stores ipi.reception.motion on/off');
  await motionPage.close();
} finally {
  await browser.close();
}
