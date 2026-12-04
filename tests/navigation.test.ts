import test from 'node:test';
import assert from 'node:assert/strict';
import {NAV_ITEMS, routeKeyFor} from '../src/shell/navigation';

test('every routed top-level path has exactly one nav item', () => {
  for (const path of ['/', '/new', '/samples', '/worksheet', '/reports', '/library', '/oos', '/shared', '/assistant', '/settings']) {
    assert.equal(NAV_ITEMS.filter(item => item.path === path).length, 1, path);
  }
  assert.equal(new Set(NAV_ITEMS.map(item => item.key)).size, NAV_ITEMS.length, 'keys are unique');
});

test('routeKeyFor maps nested paths to their destination', () => {
  assert.equal(routeKeyFor('/'), 'overview');
  assert.equal(routeKeyFor('/new'), 'intake');
  assert.equal(routeKeyFor('/samples/abc'), 'samples');
  assert.equal(routeKeyFor('/reports/9'), 'reports');
  assert.equal(routeKeyFor('/shared/x'), 'shared');
  assert.equal(routeKeyFor('/nope'), null);
  assert.equal(routeKeyFor('/samplesx'), null);
});

test('dock holds overview, samples, intake and reports; intake is not in the rail', () => {
  assert.deepEqual(NAV_ITEMS.filter(item => item.dock).map(item => item.key).sort(), ['intake', 'overview', 'reports', 'samples']);
  assert.equal(NAV_ITEMS.find(item => item.key === 'intake')?.rail, false);
  assert.equal(NAV_ITEMS.filter(item => item.rail).length, 9);
  assert.equal(NAV_ITEMS.find(item => item.key === 'settings')?.adminOnly, true);
});
