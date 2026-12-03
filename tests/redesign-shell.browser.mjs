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
      <div class="panel padded"><a href="#first">First stop</a><button class="button primary">Log sample</button></div>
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
      contrast: (Math.max(a, b) + .05) / (Math.min(a, b) + .05),
    };
  });
  const state = await read();
  assert.equal(state.theme, 'dark', 'html must be fixed to the dark theme');
  assert.equal(state.meta.toLowerCase(), '#0d1618', 'browser chrome colour must match the page');
  assert.equal(state.body, 'rgb(13, 22, 24)', 'body uses --bg-app');
  assert.equal(state.workspace, 'rgb(13, 22, 24)', 'legacy .app-workspace tokens must be overridden');
  assert.match(state.font, /^"?Geist/, 'body font is Geist');
  assert.ok(state.contrast >= 4.5, `--text-3 on --bg-app contrast ${state.contrast.toFixed(2)} must be >= 4.5`);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  const focus = await page.evaluate(() => ({tag: document.activeElement.tagName, outline: getComputedStyle(document.activeElement).outlineColor}));
  assert.equal(focus.tag, 'BUTTON', 'keyboard focus must reach the button');
  assert.equal(focus.outline, 'rgb(218, 123, 147)', 'focus ring uses --accent');
  console.log(`PASS redesign shell 1440px: dark theme, bg-app, Geist, rose focus ring, text-3 contrast ${state.contrast.toFixed(2)}`);
} finally {
  await browser.close();
}
