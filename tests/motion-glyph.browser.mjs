import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';

// Route glyphs in page headers: drawn in after mount, static under reduced motion, Unbounded titles.
// Needs the running demo app (DEMO_MODE=true npm run dev): BASE_URL=http://127.0.0.1:5173 node tests/motion-glyph.browser.mjs
const base = process.env.BASE_URL;
if (!base) {
  console.log('SKIP motion glyph checks: set BASE_URL to the running demo Vite URL');
  process.exit(0);
}
const routes = ['/', '/new', '/samples', '/worksheet', '/reports', '/oos', '/library', '/shared', '/assistant', '/settings'];
const browser = await chromium.launch({channel: 'msedge', headless: true, args: ['--no-proxy-server']});
const glyphState = page => page.locator('.page-heading svg.motion-glyph').first().evaluate(svg => ({
  hidden: svg.getAttribute('aria-hidden'),
  offset: parseFloat(getComputedStyle(svg.querySelector('path')).strokeDashoffset),
  font: getComputedStyle(svg.closest('.page-heading').querySelector('h1')).fontFamily,
}));
try {
  for (const reducedMotion of ['no-preference', 'reduce']) {
    const context = await browser.newContext({viewport: {width: 1440, height: 900}, reducedMotion});
    const page = await context.newPage();
    for (const route of routes) {
      await page.goto(base + route);
      await page.locator('.page-heading svg.motion-glyph').first().waitFor({state: 'attached', timeout: 15000});
      if (reducedMotion === 'reduce') await page.waitForTimeout(100);
      else await page.waitForTimeout(1200);
      const state = await glyphState(page);
      assert.equal(state.hidden, 'true', `${route}: glyph must be aria-hidden`);
      assert.ok(Math.abs(state.offset) < 0.01, `${route} (${reducedMotion}): first path drawn, dashoffset ${state.offset}`);
      assert.match(state.font, /^"?Unbounded/, `${route}: heading uses Unbounded, got ${state.font}`);
    }
    await context.close();
    console.log(`PASS 1440px ${reducedMotion}: ${routes.length} routes have an aria-hidden drawn glyph and an Unbounded heading`);
  }
  const phone = await browser.newPage({viewport: {width: 390, height: 844}});
  for (const route of ['/', '/reports']) {
    await phone.goto(base + route);
    await phone.locator('.page-heading svg.motion-glyph').first().waitFor({state: 'attached', timeout: 15000});
    const overflow = await phone.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert.ok(overflow <= 0, `${route} at 390px overflows by ${overflow}px`);
  }
  console.log('PASS 390px: / and /reports have no horizontal overflow');
} finally {
  await browser.close();
}
