import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';

// Overview rebuild: hero band with blob art and 4 KPIs, chart + sample mix, logbook table; no illustrative diagram.
// Needs the running demo app (DEMO_MODE=true npm run dev): BASE_URL=http://127.0.0.1:5173 node tests/dashboard.browser.mjs
const base = process.env.BASE_URL;
if (!base) {
  console.log('SKIP dashboard checks: set BASE_URL to the running demo Vite URL');
  process.exit(0);
}
const browser = await chromium.launch({channel: 'msedge', headless: true, args: ['--no-proxy-server']});
try {
  for (const [width, height] of [[1440, 900], [390, 844]]) {
    const page = await browser.newPage({viewport: {width, height}});
    await page.goto(base + '/');
    await page.locator('.reception-chart-canvas canvas').waitFor({timeout: 15000});
    // Demo receipts sit in an earlier month: step back until the logbook has rows.
    const rows = page.locator('.reception-table tbody tr:not(.reception-group)');
    for (let step = 0; step < 12 && !(await rows.count()); step++) {
      await page.waitForFunction(() => !document.querySelector('.reception-log.is-updating'));
      if (await rows.count()) break;
      await page.getByRole('button', {name: 'Previous month'}).click();
      await page.waitForTimeout(150);
      await page.waitForFunction(() => !document.querySelector('.reception-log.is-updating'));
    }
    await rows.first().waitFor({timeout: 15000});
    const state = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - innerWidth,
      kpis: document.querySelectorAll('.dash-kpi').length,
      heroBlob: Boolean(document.querySelector('.dash-hero .blob-field')),
      rows: document.querySelectorAll('.reception-table tbody tr:not(.reception-group)').length,
      diagram: document.querySelectorAll('.reception-flow, .operations-workflow, .operations-motion-toolbar').length,
      heroHeight: document.querySelector('.dash-hero')?.getBoundingClientRect().height ?? 0,
      tableWrapper: (() => { const s = document.querySelector('.reception-table-scroll'); return s ? getComputedStyle(s).overflowX : ''; })(),
    }));
    assert.ok(state.overflow <= 0, `${width}px: page overflows horizontally by ${state.overflow}px`);
    assert.equal(state.kpis, 4, `${width}px: expected 4 .dash-kpi, got ${state.kpis}`);
    assert.ok(state.heroBlob, `${width}px: .blob-field missing in .dash-hero`);
    assert.ok(state.rows >= 1, `${width}px: expected sample log rows`);
    assert.equal(state.diagram, 0, `${width}px: workflow diagram / motion toolbar remnants present`);
    assert.ok(state.heroHeight >= 170, `${width}px: hero band too short (${state.heroHeight}px)`);
    assert.match(state.tableWrapper, /auto|scroll/, `${width}px: table wrapper must scroll on its own`);

    // Chart keyboard: focus the roving bar, ArrowLeft moves focus and the hovered (aria) day.
    const bars = page.locator('.reception-chart-controls button');
    await bars.locator('visible=true').last().waitFor();
    const start = await page.evaluate(() => {
      const buttons = [...document.querySelectorAll('.reception-chart-controls button')];
      const current = buttons.find(button => button.tabIndex === 0);
      current.focus();
      return current.dataset.date;
    });
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowLeft');
    const moved = await page.evaluate(() => ({date: document.activeElement?.dataset.date, tab: document.activeElement?.tabIndex}));
    assert.ok(moved.date && moved.date !== start, `${width}px: ArrowLeft must move chart focus (from ${start} to ${moved.date})`);
    await page.keyboard.press('Enter');
    await page.waitForFunction(date => document.querySelector(`.reception-chart-controls button[data-date="${date}"]`)?.getAttribute('aria-pressed') === 'true', moved.date);
    console.log(`PASS ${width}px: no overflow, 4 KPIs, hero blob (${Math.round(state.heroHeight)}px), ${state.rows} rows, no diagram, chart keyboard ${start} -> ${moved.date} selected`);
    await page.close();
  }
} finally {
  await browser.close();
}
