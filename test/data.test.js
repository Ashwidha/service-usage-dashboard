const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { cleanData, filterRows, stats, gettingWorse } = require('../lib/data');

const row = (date, extra = {}) => ({ date, service: 'auth-api', region: 'ap-south-1', requests: 100, errors: 1, p95_ms: 100, cost_usd: 1, ...extra });

test('duplicate is dropped', () => {
  const result = cleanData([row('2026-10-01'), row('2026-10-01')]);
  assert.equal(result.rows.length, 1);
  assert.equal(result.issues[0].type, 'duplicate');
});

test('malformed service name is dropped, not merged', () => {
  const result = cleanData([row('2026-10-01', { service: 'Payments-API' })]);
  assert.equal(result.rows.length, 0);
  assert.equal(result.issues[0].type, 'bad_service_name');
});

test('null p95 is ignored in average', () => {
  assert.equal(stats([row('2026-10-01', { p95_ms: null }), row('2026-10-02', { p95_ms: 200 })]).avg_p95_ms, 200);
});

test('negative cost is ignored but requests still counted', () => {
  const cleaned = cleanData([row('2026-10-01', { cost_usd: -1 })]);
  const result = stats(cleaned.rows);
  assert.equal(result.requests, 100);
  assert.equal(result.cost_usd, 0);
  assert.equal(result.cost_per_1000_requests, null);
});

test('rows come out sorted by date then service', () => {
  const result = cleanData([row('2026-10-02', { service: 'zeta' }), row('2026-10-01', { service: 'zeta' }), row('2026-10-01', { service: 'alpha' })]);
  assert.deepEqual(result.rows.map(r => `${r.date}/${r.service}`), ['2026-10-01/alpha', '2026-10-01/zeta', '2026-10-02/zeta']);
});

test('service and inclusive date filters work', () => {
  const rows = [row('2026-10-01'), row('2026-10-02'), row('2026-10-02', { service: 'payments-api' })];
  const result = filterRows(rows, { service: 'auth-api', from: '2026-10-02', to: '2026-10-02' });
  assert.equal(result.length, 1);
  assert.equal(result[0].date, '2026-10-02');
});

test('fewer than 14 dates yields no alerts', () => {
  const rows = Array.from({ length: 13 }, (_, i) => row(`2026-10-${String(i + 1).padStart(2, '0')}`, { p95_ms: 100 + i * 100 }));
  assert.deepEqual(gettingWorse(rows), []);
});

test('real file has the expected data problems and flags search', () => {
  const raw = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'service-usage.json'), 'utf8'));
  const { rows, issues } = cleanData(raw);
  assert.deepEqual({
    duplicate: issues.filter(i => i.type === 'duplicate').length,
    badName: issues.filter(i => i.type === 'bad_service_name').length,
    missingP95: issues.filter(i => i.type === 'missing_p95').length,
    badCost: issues.filter(i => i.type === 'bad_cost').length
  }, { duplicate: 1, badName: 1, missingP95: 2, badCost: 1 });
  assert.ok(gettingWorse(rows).some(alert => alert.service === 'search'));
});
