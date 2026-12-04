import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';

// Intake, samples and sample detail on the running demo app (BASE_URL, e.g. http://127.0.0.1:5174).
const base = process.env.BASE_URL;
if (!base) { console.log('SKIP intake-samples: set BASE_URL to the running demo Vite URL'); process.exit(0); }
const browser = await chromium.launch({channel: 'msedge', headless: true, args: ['--no-proxy-server']});
const noOverflow = async (page, label) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${label}: no horizontal page scroll`);
try {
  for (const width of [1440, 390]) {
    const page = await browser.newPage({viewport: {width, height: width > 400 ? 900 : 844}});
    await page.goto(base + '/new');
    const tiles = page.locator('.category-card');
    await tiles.first().waitFor();
    await noOverflow(page, `/new ${width}`);

    // Type tiles: Tab reaches them, Enter picks one and opens the form.
    await page.locator('.intake-mode button').last().focus();
    await page.keyboard.press('Tab');
    assert.equal(await tiles.first().evaluate(el => el === document.activeElement), true, `first type tile takes keyboard focus (${width})`);
    assert.notEqual(await tiles.first().evaluate(el => getComputedStyle(el).outlineStyle), 'none', 'focused tile shows a focus ring');
    await page.keyboard.press('Enter');
    await page.locator('form.intake-form').waitFor();
    await noOverflow(page, `/new form ${width}`);

    if (width === 1440) {
      // Submit in demo: the demo API only accepts writes from its own origin, so prepare/commit are answered locally.
      let items = [];
      await page.route('**/api/submissions/prepare', async route => {
        items = route.request().postDataJSON().items.map((item, i) => ({submissionId: item.submissionId, state: 'ready', ml: `ML-SFG-26-09${i + 1}`, name: item.fields.name, batch: item.fields.batch, received: item.fields.received}));
        await route.fulfill({json: {items}});
      });
      await page.route('**/api/submissions/commit', route => route.fulfill({json: {items: items.map(item => ({...item, state: 'complete'}))}}));
      for (const input of await page.locator('form.intake-form input[required]').all()) {
        const type = await input.getAttribute('type');
        await input.fill(type === 'datetime-local' ? '2026-12-03T09:00' : type === 'date' ? '2026-12-03' : 'Test value');
      }
      await page.getByRole('button', {name: 'Review and assign ML numbers'}).click();
      await page.locator('.intake-review-row').first().waitFor();
      assert.match(await page.locator('.intake-review-ml code').first().textContent(), /^ML-/, 'review shows the assigned ML number');
      await noOverflow(page, '/new review 1440');
      await page.screenshot({path: 'output/redesign/phase-e/intake-review-1440.png', fullPage: true});
      await page.getByRole('button', {name: /Log 1 ready samples/}).click();
      await page.getByRole('heading', {name: 'Submission outcomes'}).waitFor();
      assert.equal(await page.locator('li[aria-current="step"]').textContent(), '5Logged', 'stepper reaches Logged');
    }
    if (width === 390) {
      // Stepper stays below the top bar while the form scrolls, and scrolls inside itself.
      await page.evaluate(() => scrollTo(0, 700));
      await page.waitForTimeout(200);
      const [bar, step] = await page.evaluate(() => ['.shell-topbar', '.intake-workflow'].map(s => document.querySelector(s).getBoundingClientRect().toJSON()));
      assert.ok(step.top >= bar.bottom - 0.5, `stepper top ${step.top} must not slide under the top bar bottom ${bar.bottom}`);
      assert.ok(step.bottom <= 844 && step.bottom > bar.bottom, 'stepper stays on screen');
      assert.ok(await page.locator('.intake-workflow').evaluate(el => el.scrollWidth <= el.clientWidth || getComputedStyle(el).overflowX === 'auto'), 'stepper scrolls inside itself');
    }
    await page.goto(base + '/samples');
    await page.locator('.data-table tbody tr').first().waitFor();
    await noOverflow(page, `/samples ${width}`);
    const ongoing = page.locator('.data-table .badge', {hasText: /ON-GOING/i}).first();
    assert.doesNotMatch(await ongoing.getAttribute('class'), /neutral/, 'ON-GOING badge carries a semantic tone');
    assert.match(await ongoing.getAttribute('class'), /amber|blue/, 'ON-GOING badge is amber or blue');

    await page.locator('.data-table tbody td:first-child a').first().click();
    await page.waitForURL(url => /\/samples\/.+/.test(new URL(url).pathname));
    await page.locator('.sample-attributes dl').first().waitFor();
    await noOverflow(page, `/samples/:id ${width}`);
    if (width === 1440) {
      const [attrs, activity] = await page.evaluate(() => ['.sample-attributes', '.sample-activity'].map(s => document.querySelector(s).getBoundingClientRect().toJSON()));
      assert.ok(attrs.right <= activity.left, 'attribute column sits left of the activity column');
      assert.equal(await page.locator('.sample-attributes').evaluate(el => getComputedStyle(el).position), 'sticky', 'attribute column is sticky');
    }
    await page.close();
    console.log(`PASS intake-samples ${width}px: no overflow on /new, /samples, /samples/:id; type tiles by keyboard; ON-GOING toned${width === 390 ? '; stepper below top bar' : '; intake submits (writes answered locally); attribute column left + sticky'}`);
  }
} finally {
  await browser.close();
}
