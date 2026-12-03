import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from '@playwright/test';

// Worksheet grid (Nocturne Task 11): overflow stays inside the table wrapper, the first column is sticky,
// note editing keeps Escape / Ctrl+Enter, and the shared layout editor opens as a dialog.
// Needs the running demo app: BASE_URL=http://127.0.0.1:5174 node tests/worksheet.browser.mjs
const base = process.env.BASE_URL;
if (!base) {
  console.log('SKIP worksheet checks: set BASE_URL to the running demo Vite URL');
  process.exit(0);
}
const shots = new URL('../output/redesign/phase-e/', import.meta.url);
await mkdir(shots, {recursive: true});
const shot = (page, name) => page.screenshot({path: new URL(name, shots).pathname.replace(/^\/(\w:)/, '$1')});

const browser = await chromium.launch({channel: 'msedge', headless: true, args: ['--no-proxy-server']});
try {
  for (const width of [1440, 390]) {
    const page = await browser.newPage({viewport: {width, height: width > 400 ? 900 : 844}});
    await page.goto(base + '/worksheet');
    const wrapper = page.locator('.worksheet-table-scroll');
    await page.locator('table.data-table tbody tr').first().waitFor();
    await page.evaluate(() => document.fonts.ready);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `/worksheet has no page horizontal overflow at ${width}`);
    const first = page.locator('table.data-table tbody tr:first-child td:first-child');
    assert.equal(await first.evaluate(el => getComputedStyle(el).position), 'sticky', `first column is sticky at ${width}`);
    assert.equal(await page.locator('table.data-table thead th').first().evaluate(el => getComputedStyle(el).position), 'sticky', 'header is sticky');
    await shot(page, `worksheet-${width}.png`);
    if (width === 390) {
      const {scrollWidth, clientWidth} = await wrapper.evaluate(el => ({scrollWidth: el.scrollWidth, clientWidth: el.clientWidth}));
      assert.ok(scrollWidth > clientWidth, `table wrapper scrolls horizontally at 390 (${scrollWidth} > ${clientWidth})`);
      await wrapper.evaluate(el => { el.scrollLeft = el.scrollWidth; });
      await page.waitForTimeout(100);
      const [cell, box] = [await first.boundingBox(), await wrapper.boundingBox()];
      assert.ok(cell.x >= box.x - 1 && cell.x + cell.width <= box.x + box.width + 1, `first column stays inside the wrapper after scrolling right (cell x ${cell.x}, wrapper x ${box.x})`);
      assert.ok(await first.locator('.worksheet-ml').isVisible(), 'ML number stays visible');
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'page still has no horizontal overflow after scrolling the table');
      await shot(page, 'worksheet-390-scrolled.png');
    }
    await page.close();
    console.log(`PASS worksheet ${width}px: no page overflow, sticky header and first column${width === 390 ? ', contained horizontal scroll, ML visible after scrolling right' : ''}`);
  }

  // Note editing: Escape cancels without a write; Ctrl+Enter saves (write answered locally: the demo API only accepts its own origin).
  const page = await browser.newPage({viewport: {width: 1440, height: 900}});
  const writes = [];
  await page.route('**/api/worksheet/*/note', route => { writes.push(route.request().postDataJSON()); return route.fulfill({json: {}}); });
  await page.goto(base + '/worksheet');
  const add = page.getByRole('button', {name: /Add workspace note|Edit workspace note/}).first();
  await add.click();
  const note = page.locator('main textarea').first();
  await note.waitFor();
  await note.fill('Discarded draft');
  await note.press('Escape');
  await note.waitFor({state: 'detached'});
  assert.equal(writes.length, 0, 'Escape cancels without saving');
  await add.click();
  await note.fill('Plate re-read at 48 h');
  assert.equal(await note.evaluate(el => el.closest('td').matches('.is-editing, [data-editing]')), true, 'editing cell is marked');
  await shot(page, 'worksheet-editing-1440.png');
  await note.press('Control+Enter');
  await page.locator('.toast').waitFor();
  assert.deepEqual(writes, [{note: 'Plate re-read at 48 h'}], 'Ctrl+Enter saves the note');
  console.log('PASS note editing: Escape cancels, Ctrl+Enter saves');

  // Shared layout editor lives in a native dialog.
  const trigger = page.getByRole('button', {name: /Table layout/});
  await trigger.click();
  const dialog = page.locator('dialog.workspace-dialog[open]');
  await dialog.waitFor();
  assert.equal(await dialog.getByRole('list', {name: 'Shared worksheet column order'}).count(), 1, 'column order list is inside the dialog');
  await shot(page, 'worksheet-layout-editor-1440.png');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('dialog.workspace-dialog[open]'));
  assert.equal(await page.locator('.worksheet-layout-details').count(), 0, 'inline layout disclosure is gone');
  assert.equal(await trigger.evaluate(el => el === document.activeElement), true, 'focus returns to the Table layout button');
  await page.close();
  console.log('PASS layout editor: opens as a dialog, Escape closes');
} finally {
  await browser.close();
}
