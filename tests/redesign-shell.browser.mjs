import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from '@playwright/test';
import {loadStyles} from './css-cascade.mjs';

// Nocturne foundation: the layered tokens must beat every legacy sheet, dark only.
const styles = await loadStyles();
const themeInit = await readFile(new URL('../public/theme-init.js', import.meta.url), 'utf8');
const browser = await chromium.launch({channel: 'msedge', headless: true, args: ['--no-proxy-server']});
try {
  const page = await browser.newPage({viewport: {width: 1440, height: 900}});
  await page.route('**/*', route => route.abort());
  await page.setContent(`<html data-theme="light"><head><meta name="theme-color" content="#f4f7f8"></head><body>
    <div class="app app-workspace"><div class="main-wrapper"><div class="workspace-content"><main class="route-stage" tabindex="-1">
      <div class="panel padded"><a href="#first">First stop</a><button class="button primary">Log sample</button><span class="badge red">Fail</span></div>
    </main></div></div></div></body></html>`);
  await page.addScriptTag({content: themeInit});
  for (const css of styles) await page.addStyleTag({content: css});
  const read = () => page.evaluate(() => {
    const root = getComputedStyle(document.documentElement);
    const rgb = hex => hex.trim().replace('#', '').match(/../g)?.map(part => parseInt(part, 16) / 255);
    const luminance = hex => (rgb(hex) ?? [1, 1, 1]).map(c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4).reduce((sum, c, i) => sum + c * [.2126, .7152, .0722][i], 0);
    const [a, b] = [luminance(root.getPropertyValue('--text-3')), luminance(root.getPropertyValue('--bg-app'))];
    return {
      body: getComputedStyle(document.body).backgroundColor,
      workspace: getComputedStyle(document.querySelector('.app-workspace')).backgroundColor,
      theme: document.documentElement.dataset.theme,
      meta: document.querySelector('meta[name="theme-color"]').content,
      font: getComputedStyle(document.body).fontFamily,
      primary: getComputedStyle(document.querySelector('.button.primary')).backgroundColor,
      critical: getComputedStyle(document.querySelector('.badge.red')).color,
      contrast: (Math.max(a, b) + .05) / (Math.min(a, b) + .05),
    };
  });
  await page.evaluate(() => Promise.all(document.getAnimations().map(animation => animation.finished))); // style tags land one by one, so colours transition
  const state = await read();
  assert.equal(state.theme, 'dark', 'html must be fixed to the dark theme');
  assert.equal(state.meta.toLowerCase(), '#0c0e09', 'browser chrome colour must match the page');
  assert.equal(state.body, 'rgb(12, 14, 9)', 'body uses --bg-app');
  assert.equal(state.workspace, 'rgb(12, 14, 9)', 'legacy .app-workspace tokens must be overridden');
  assert.match(state.font, /^"?Geist/, 'body font is Geist');
  assert.equal(state.primary, 'rgb(255, 32, 112)', '.button.primary is neon');
  assert.equal(state.critical, 'rgb(255, 107, 90)', '.badge.red is critical vermilion, never neon');
  assert.ok(state.contrast >= 4.5, `--text-3 on --bg-app contrast ${state.contrast.toFixed(2)} must be >= 4.5`);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  const focus = await page.evaluate(() => ({tag: document.activeElement.tagName, outline: getComputedStyle(document.activeElement).outlineColor}));
  assert.equal(focus.tag, 'BUTTON', 'keyboard focus must reach the button');
  assert.equal(focus.outline, 'rgb(255, 32, 112)', 'focus ring uses --accent');
  console.log(`PASS redesign shell 1440px: dark theme, bg-app, Geist, rose focus ring, text-3 contrast ${state.contrast.toFixed(2)}`);

  // Shell behaviour needs the real app: run the demo server (DEMO_MODE=true npm run dev) and pass its Vite URL.
  const base = process.env.BASE_URL;
  if (!base) {
    console.log('SKIP app shell checks: set BASE_URL to the running demo Vite URL, e.g. BASE_URL=http://127.0.0.1:5173');
  } else {
    const desktop = await browser.newPage({viewport: {width: 1440, height: 900}});
    await desktop.goto(base + '/');
    const rail = desktop.locator('.shell-rail');
    await rail.waitFor();
    assert.equal(await rail.locator('a[href]').count(), 9, 'rail has 9 destinations for the demo administrator');
    assert.equal(await desktop.locator('.workspace-tabs').count(), 0, 'old tab strip is gone');
    await desktop.locator('.shell-topbar').getByRole('link', {name: 'Log sample'}).click();
    await desktop.waitForURL(url => new URL(url).pathname === '/new');
    await desktop.keyboard.press('Control+k');
    await desktop.getByLabel('Find a sample anywhere').waitFor();
    assert.equal(await desktop.locator('dialog .cmd-group[aria-label="Destinations"] a').count(), 9, 'palette lists destinations');
    await desktop.keyboard.press('Escape');
    await desktop.locator('dialog.sample-search-dialog').waitFor({state: 'detached'});
    await desktop.close();
    console.log('PASS app shell 1440px: 9 rail links, no tab strip, Log sample -> /new, Ctrl+K palette opens and Escape closes');

    // Controls: selects stay keyboard-operable on the customizable path and on the native fallback.
    // /new has no <select> in demo data, so the Samples filters stand in.
    for (const fallback of [false, true]) {
      const page = await browser.newPage({viewport: {width: 1440, height: 900}});
      await page.goto(base + '/samples');
      const select = page.getByLabel('Sample type filter');
      await select.waitFor();
      if (fallback) await page.addStyleTag({content: 'select, select::picker(select) { appearance: auto !important; }'});
      const look = await select.evaluate(el => ({appearance: getComputedStyle(el).appearance, bg: getComputedStyle(el).backgroundColor, base: CSS.supports('appearance', 'base-select')}));
      if (!fallback && look.base) assert.equal(look.appearance, 'base-select', 'customizable select where supported');
      assert.equal(look.bg, 'rgb(20, 23, 16)', 'select closed state uses --surface-1');
      await select.focus();
      for (const key of ['Space', 'ArrowDown', 'Enter']) { await page.keyboard.press(key); await page.waitForTimeout(120); } // let the picker open between keys
      assert.equal(await select.evaluate(el => el.selectedIndex), 1, `select changes by keyboard (${fallback ? 'appearance: auto' : 'default'})`);
      if (!fallback) {
        await page.getByText('Visible columns').click();
        const box = page.locator('main input[type="checkbox"]').first();
        const before = await box.isChecked();
        await box.focus();
        await page.keyboard.press('Space');
        assert.equal(await box.isChecked(), !before, 'checkbox toggles with Space');
        const drawn = await box.evaluate(el => ({appearance: getComputedStyle(el).appearance, width: getComputedStyle(el).width}));
        assert.deepEqual(drawn, {appearance: 'none', width: '18px'}, 'checkbox is the drawn 18px control');
      }
      await page.close();
    }
    console.log('PASS controls 1440px: select keyboard-operable (base-select and appearance:auto), checkbox toggles with Space');

    // Overlays: /reports has no data-free dialog in demo, so the QC Assistant drawer (a workspace-dialog on /reports) stands in.
    const reports = await browser.newPage({viewport: {width: 1440, height: 900}});
    await reports.goto(base + '/reports');
    await reports.getByLabel('Open QC Assistant').click();
    const drawer = reports.locator('dialog.workspace-dialog[open]');
    await drawer.waitFor();
    assert.ok(await drawer.isVisible(), 'dialog is visible');
    assert.match(await drawer.evaluate(el => getComputedStyle(el).backdropFilter), /blur/, 'dialog is glass');
    await reports.keyboard.press('Escape');
    await reports.waitForFunction(() => !document.querySelector('dialog.workspace-dialog[open]'));
    await reports.close();
    console.log('PASS overlays 1440px: /reports dialog opens as glass and Escape closes it');

    const phone = await browser.newPage({viewport: {width: 390, height: 844}});
    await phone.goto(base + '/');
    const dock = phone.locator('.shell-dock');
    await dock.waitFor();
    assert.equal(await dock.locator(':scope > a, :scope > button').count(), 5, 'dock has 5 controls');
    assert.equal(await phone.locator('.shell-rail').isVisible(), false, 'rail hidden on phone');
    const more = phone.locator('.mobile-menu-button');
    await more.click();
    const sheet = phone.locator('dialog.more-sheet');
    await sheet.waitFor();
    assert.equal(await sheet.evaluate(el => el.open), true);
    await phone.keyboard.press('Escape');
    await phone.waitForFunction(() => !document.querySelector('dialog.more-sheet')?.open);
    assert.equal(await more.evaluate(el => el === document.activeElement), true, 'focus returns to More');
    assert.ok(await phone.evaluate(() => document.documentElement.scrollWidth <= 390), 'no horizontal page scroll at 390');
    // Toast after a demo action (note save; the write is answered locally because the demo API only accepts its own origin).
    await phone.route('**/api/worksheet/*/note', route => route.fulfill({json: {}}));
    await phone.goto(base + '/worksheet');
    await phone.getByRole('button', {name: /Add workspace note/}).first().click();
    const note = phone.locator('main textarea').first();
    await note.fill('Plate re-read at 48 h');
    await note.press('Control+Enter');
    const toast = phone.locator('.toast');
    await toast.waitFor();
    const [toastBox, dockBox] = [await toast.boundingBox(), await phone.locator('.shell-dock').boundingBox()];
    assert.ok(toastBox.y + toastBox.height <= dockBox.y, `toast (bottom ${toastBox.y + toastBox.height}) clears the dock (top ${dockBox.y})`);
    assert.match(await toast.evaluate(el => getComputedStyle(el).backdropFilter), /blur/, 'toast is glass');
    await phone.close();

    console.log('PASS app shell 390px: 5-control dock, More sheet opens, Escape closes and returns focus, no horizontal scroll, toast clears the dock');
  }

  // Login: blob art beside the form, a per-visit headline, no horizontal scroll on phones.
  if (base) {
    const lines = ['Log the sample.', 'Read the plate.', 'Prepare the report.'];
    for (const width of [1440, 390]) {
      const page = await browser.newPage({viewport: {width, height: width > 400 ? 900 : 844}});
      await page.goto(base + '/login');
      await page.locator('#login-heading').waitFor();
      await page.locator('.login-nocturne .blob-field').waitFor();
      const headline = await page.locator('.login-headline .sr-only').textContent();
      assert.ok(lines.includes(headline), `login headline "${headline}" is one of the three lines`);
      assert.equal(await page.locator('.login-headline [aria-hidden="true"]').count(), 1, 'split letters are hidden from assistive tech');
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `login has no horizontal scroll at ${width}`);
      await page.close();
    }
    console.log('PASS login: blob field, per-visit headline, no horizontal scroll at 1440 and 390');
  }

  // BlobField: the DEV-only scene routes render it alone (?scene=preview live, ?scene=record deterministic).
  if (base) {
    const scene = (variant = 'login', mode = 'preview') => `${base}/?scene=${mode}&variant=${variant}`;
    const modeOf = async (options, init) => {
      const context = await browser.newContext(options);
      if (init) await context.addInitScript(init);
      const page = await context.newPage();
      const errors = [];
      page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(scene());
      await page.waitForFunction(() => document.querySelector('.blob-field')?.dataset.mode !== 'webgl' || document.querySelector('.blob-field').blobFrames > 0);
      await page.waitForTimeout(300);
      const mode = await page.locator('.blob-field').getAttribute('data-mode');
      return {context, page, mode, errors};
    };

    const live = await modeOf({viewport: {width: 1440, height: 900}});
    assert.equal(live.mode, 'webgl', 'shader at 1440');
    const frames = () => live.page.locator('.blob-field').evaluate(el => el.blobFrames);
    const f0 = await frames();
    await live.page.waitForTimeout(5000);
    const fps = (await frames() - f0) / 5;
    assert.ok(fps >= 50, `blob field renders >= 50fps at 1440 (got ${fps.toFixed(1)})`);
    await live.page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await live.page.waitForTimeout(400);
    const offscreen = await frames();
    await live.page.waitForTimeout(600);
    assert.ok(await frames() - offscreen <= 1, 'rAF loop stops while the field is off-screen');
    await live.page.evaluate(() => document.querySelector('.blob-field canvas').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
    await live.page.waitForFunction(() => document.querySelector('.blob-field').dataset.mode === 'video');
    assert.deepEqual(live.errors, [], 'no console errors in webgl mode or after losing the context');
    await live.context.close();

    const noGl = await modeOf({viewport: {width: 1440, height: 900}}, () => {
      const getContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...rest) { return /webgl/.test(type) ? null : getContext.call(this, type, ...rest); };
    });
    assert.equal(noGl.mode, 'video', 'no WebGL2 falls back to video');
    assert.deepEqual(noGl.errors, [], 'no console errors on the WebGL fallback');
    await noGl.context.close();

    const reduced = await modeOf({viewport: {width: 1440, height: 900}, reducedMotion: 'reduce'});
    assert.equal(reduced.mode, 'poster', 'reduced motion shows the poster');
    await reduced.context.close();

    const phone = await modeOf({viewport: {width: 390, height: 844}});
    assert.equal(phone.mode, 'video', 'phone width uses the video loop');
    assert.deepEqual(phone.errors, [], 'no console errors in video mode');
    await phone.context.close();

    const record = await browser.newPage({viewport: {width: 1280, height: 720}});
    await record.goto(scene('login', 'record'));
    await record.waitForFunction(() => window.__blobScene);
    const [start, end, mid] = await record.evaluate(() => [0, 12, 6].map(t => { window.__blobScene.render(t); return window.__blobScene.canvas.toDataURL(); }));
    assert.equal(end, start, 'loop seam: t=12 renders exactly t=0');
    assert.notEqual(mid, start, 'the scene moves within the loop');
    await record.close();
    console.log(`PASS blob field: webgl at 1440 (${fps.toFixed(1)} fps, pauses off-screen), video without WebGL2 and at 390, poster under reduced motion, seamless 12s loop`);
  }
} finally {
  await browser.close();
}
