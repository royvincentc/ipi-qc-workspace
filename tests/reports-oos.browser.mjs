import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from '@playwright/test';
import {loadStyles} from './css-cascade.mjs';

// Nocturne Task 12: reports, report editor and OOS on the running demo app (BASE_URL), plus the
// report confirmation dialog rendered from the production cascade. The editor's draft API is stubbed
// with invented data because demo writes are refused from this origin.
const base = process.env.BASE_URL;
if (!base) { console.log('SKIP reports/oos checks: set BASE_URL to the running demo Vite URL'); process.exit(0); }
const out = 'output/redesign/phase-e';
await mkdir(out, {recursive: true});
const CRITICAL = 'rgb(255, 107, 90)';

const sample = {id: 'demo-FG', category: 'FG', ml: 'ML-FG-26-0412', name: 'Herbal Cough Syrup 120 mL', batch: 'HCS-2611-07', context: 'Finished goods release', fields: {}, source: {fingerprint: 'stub'}, received: '2026-11-28', status: 'Testing', remarks: ''};
const test = (code, label, unit, criterion, extra = {}) => ({test: code, label, type: 'numeric', unit, criterion, source: 'spec-stub', sourceLocation: 'Specification row', date: '2026-01-01', dateBasis: 'owner-confirmed', revision: '1', ...extra});
const tests = [
  test('SPC', 'SPC', 'cfu/mL', 'Nmt 100 cfu/mL'),
  test('MY', 'MY', 'cfu/mL', 'Nmt 10 cfu/mL'),
  {...test('EC', 'E. coli', '', 'Negative'), type: 'finding'},
  test('SA', 'S. aureus count', 'cfu/mL', 'Owner supplied specification'),
].map((t, i) => ({...t, instanceId: 'stub-' + i}));
const values = [['250', 'Failed'], ['4', 'Passed'], ['Negative', 'Passed'], ['', '']];
const draft = {
  id: 'stub-draft', sampleId: sample.id, sample,
  specification: {id: 'spec-stub', product: sample.name, category: 'FG', context: 'Finished goods', revision: '1', tests, issues: [], source: 'stub'},
  templateId: 'tpl', templateRevision: '1', revision: 3,
  templateSnapshot: {id: 'tpl', manifest: {tokens: ['analysisDate'], requiredFields: ['analysisDate']}},
  results: tests.map((t, i) => ({...t, state: values[i][0] ? 'entered' : 'not_entered', value: values[i][0], qualifier: '', reason: '', remarks: values[i][1], remarkMode: 'manual'})),
  fields: {analysisDate: '11/28/2026'}, updatedAt: '2026-11-28T00:00:00Z', analyst: 'Demo Analyst',
};

async function stubEditor(page) {
  await page.route('**/api/drafts/stub-draft**', route => {
    const url = route.request().url();
    if (route.request().method() !== 'GET') return route.fulfill({status: 403, json: {error: 'stubbed'}});
    if (url.endsWith('/report-details')) return route.fulfill({json: {optionalFields: [{key: 'batchSize', label: 'Batch size'}, {key: 'requestedBy', label: 'Requested by'}], incompleteCC: []}});
    return route.fulfill({json: draft});
  });
  await page.route('**/api/references?scope=templates', route => route.fulfill({json: {templates: [], documents: []}}));
}

const overflow = page => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const browser = await chromium.launch({channel: 'msedge', headless: true, args: ['--no-proxy-server']});
try {
  for (const width of [1440, 390]) {
    const page = await browser.newPage({viewport: {width, height: width > 400 ? 900 : 844}, reducedMotion: 'reduce'});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));

    await page.goto(base + '/reports');
    await page.getByRole('heading', {name: 'Prepare a report'}).waitFor();
    assert.ok(await overflow(page) <= 0, `/reports overflows at ${width}px`);
    await page.screenshot({path: `${out}/reports-${width}.png`, fullPage: true});

    await page.goto(base + '/oos');
    await page.locator('.oos-maker').waitFor();
    await page.waitForLoadState('networkidle');
    assert.ok(await overflow(page) <= 0, `/oos overflows at ${width}px`);
    await page.screenshot({path: `${out}/oos-${width}.png`, fullPage: true});

    await stubEditor(page);
    await page.goto(base + '/reports/stub-draft');
    await page.locator('.result-entry-row').first().waitFor();
    await page.screenshot({path: `${out}/report-editor-${width}.png`, fullPage: true});
    assert.ok(await overflow(page) <= 0, `/reports/:id overflows at ${width}px`);
    const failed = page.locator('.analyst-outcome-option').filter({has: page.getByRole('radio', {name: 'Failed', exact: true, checked: true})}).first();
    const paint = await failed.locator('span').evaluate(span => ({bg: getComputedStyle(span).backgroundColor, border: getComputedStyle(span).borderColor}));
    assert.ok(paint.bg.startsWith(CRITICAL.replace(')', '')) || paint.bg.startsWith('rgba(255, 107, 90'), `checked Failed uses critical, got ${paint.bg}`);
    assert.ok(!paint.bg.includes('255, 32, 112'), 'checked Failed must never be neon');
    const footer = page.locator('.sticky-actions');
    assert.equal(await footer.evaluate(el => getComputedStyle(el).position), 'sticky', 'action footer stays sticky');
    assert.equal(await page.getByRole('button', {name: 'Generate DOCX'}).evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(255, 32, 112)', 'Generate DOCX is the neon primary');
    assert.deepEqual(errors, []);
    await page.close();
    console.log(`PASS ${width}px: /reports, /oos and stubbed /reports/:id without overflow; Failed is critical`);
  }

  // Equipment selection on the demo EM sample (shows the stepper list when the demo has a pattern).
  const eq = await browser.newPage({viewport: {width: 1440, height: 900}, reducedMotion: 'reduce'});
  // Setup is a POST the demo refuses from this origin, so the equipment catalog is stubbed (invented items).
  const parameters = [{method: 'accupoint', test: 'ACCUPOINT', label: 'Accupoint', criterion: 'Nmt 100 RLU', unit: 'RLU'}, {method: 'spc-my', test: 'SPC', label: 'SPC', criterion: 'Nmt 100 cfu/swab', unit: 'cfu/swab'}, {method: 'spc-my', test: 'MY', label: 'MY', criterion: 'Nmt 10 cfu/swab', unit: 'cfu/swab'}];
  const items = ['Mixing Tank', 'Spatula', 'Filling Nozzle', 'Ladle', 'Hopper'].map(name => ({id: name.toLowerCase(), name, defaultQuantity: 0, parameters}));
  await eq.route('**/api/report-setup/**', async route => {
    const sampleRecord = await (await fetch(base + '/api/samples/demo-EM')).json();
    await route.fulfill({json: {sample: sampleRecord.sample, productOptions: [], specification: {tests: [], context: 'Surface'}, environmental: {profiles: [], outputs: [], otherOutputs: [], equipment: {revision: 'stub', items}}}});
  });
  await eq.goto(base + '/reports?sample=demo-EM');
  await eq.getByRole('checkbox', {name: /Mixing Tank/}).check();
  await eq.getByRole('checkbox', {name: /Spatula/}).check();
  await eq.getByRole('button', {name: 'Increase Mixing Tank quantity', exact: true}).click();
  assert.equal(await eq.getByLabel('Mixing Tank quantity', {exact: true}).inputValue(), '2');
  assert.ok(await overflow(eq) <= 0, 'equipment setup overflows at 1440px');
  await eq.screenshot({path: `${out}/equipment-1440.png`, fullPage: true});
  await eq.close();

  // Confirmation dialog contract (markup mirrors tests/workspace-ui.browser.mjs): no grey footer band.
  const styles = await loadStyles();
  const dlg = await browser.newPage({viewport: {width: 1440, height: 900}, reducedMotion: 'reduce'});
  await dlg.route('**/*', route => route.abort());
  await dlg.setContent(`<html data-theme="dark"><body><div class="app app-workspace"><main class="route-stage"><div class="reports-workbench reports-setup">
    <dialog class="workspace-dialog wide report-confirmation-dialog"><div class="section-heading"><h2>Confirm equipment and method tables</h2><button class="button secondary small">Close</button></div>
    <div class="report-confirmation"><div class="report-confirmation-body"><p><strong>ML-EM-26-0007 · Production Area F</strong></p>
    <p>The selected points use the approved standards below. Each method keeps separate measurements; no results are inferred from equipment quantities.</p>
    <div class="table-scroll"><table><thead><tr><th>Method / point</th><th>Parameter</th><th>Standard</th></tr></thead><tbody>
    ${Array.from({length: 8}, (_, i) => `<tr><td>ACCUPOINT · Mixing Tank ${i + 1}</td><td>Neogen Accupoint</td><td>Not more than 100 RLU</td></tr>`).join('')}
    </tbody></table></div></div><div class="form-footer"><button class="button secondary">Back to setup</button><button class="button primary">Confirm &amp; create session drafts</button></div></div></dialog>
    </div></main></div></body></html>`);
  for (const css of styles) await dlg.addStyleTag({content: css});
  await dlg.evaluate(() => document.querySelector('dialog').showModal());
  const band = await dlg.locator('.form-footer').evaluate(el => getComputedStyle(el).backgroundColor);
  assert.ok(band === 'rgba(0, 0, 0, 0)' || band === 'transparent', `confirmation footer has no grey band, got ${band}`);
  await dlg.screenshot({path: `${out}/report-confirm-dialog-1440.png`});
  await dlg.close();
  console.log('PASS confirmation dialog footer: transparent, no legacy band');
} finally {
  await browser.close();
}
