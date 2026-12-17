const SERVICE_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function cleanData(rawRows) {
  const rows = [];
  const issues = [];
  const seen = new Set();

  for (const source of rawRows) {
    const row = { ...source };
    const key = `${row.date}\0${row.service}\0${row.region}`;
    if (seen.has(key)) {
      issues.push({ type: 'duplicate', date: row.date, service: row.service, region: row.region, action: 'Dropped duplicate row.' });
      continue;
    }
    seen.add(key);
    if (typeof row.service !== 'string' || !SERVICE_NAME.test(row.service)) {
      issues.push({ type: 'bad_service_name', date: row.date, service: row.service, action: 'Dropped row; service names must use lowercase letters, numbers, and dashes.' });
      continue;
    }
    if (row.p95_ms == null) {
      issues.push({ type: 'missing_p95', date: row.date, service: row.service, action: 'Kept row; excluded null p95 from latency averages.' });
    }
    if (typeof row.cost_usd !== 'number' || !Number.isFinite(row.cost_usd) || row.cost_usd < 0) {
      issues.push({ type: 'bad_cost', date: row.date, service: row.service, cost_usd: row.cost_usd, action: 'Kept requests and errors; set cost to null and excluded it from cost totals.' });
      row.cost_usd = null;
    }
    rows.push(row);
  }
  rows.sort((a, b) => a.date.localeCompare(b.date) || a.service.localeCompare(b.service));
  return { rows, issues };
}

function filterRows(rows, { service, from, to, q } = {}) {
  const query = (q || '').toLocaleLowerCase();
  return rows.filter(row => (!service || service === 'all' || row.service === service)
    && (!from || row.date >= from) && (!to || row.date <= to)
    && (!query || `${row.service} ${row.region} ${row.date}`.toLocaleLowerCase().includes(query)));
}

function stats(rows) {
  const requests = rows.reduce((sum, row) => sum + (Number.isFinite(row.requests) ? row.requests : 0), 0);
  const errors = rows.reduce((sum, row) => sum + (Number.isFinite(row.errors) ? row.errors : 0), 0);
  const p95Rows = rows.filter(row => Number.isFinite(row.p95_ms));
  const costRows = rows.filter(row => Number.isFinite(row.cost_usd) && row.cost_usd >= 0);
  const cost = costRows.reduce((sum, row) => sum + row.cost_usd, 0);
  const costRequests = costRows.reduce((sum, row) => sum + (Number.isFinite(row.requests) ? row.requests : 0), 0);
  return {
    requests, errors, cost_usd: cost,
    error_rate_pct: requests === 0 ? null : errors / requests * 100,
    avg_p95_ms: p95Rows.length === 0 ? null : p95Rows.reduce((sum, row) => sum + row.p95_ms, 0) / p95Rows.length,
    cost_per_1000_requests: costRequests === 0 ? null : cost / costRequests * 1000
  };
}

function gettingWorse(rows) {
  const dates = [...new Set(rows.map(row => row.date))].sort();
  if (dates.length < 14) return [];
  const beforeDates = new Set(dates.slice(-14, -7));
  const afterDates = new Set(dates.slice(-7));
  const services = [...new Set(rows.map(row => row.service))].sort();
  const alerts = [];
  for (const service of services) {
    const before = stats(rows.filter(row => row.service === service && beforeDates.has(row.date)));
    const after = stats(rows.filter(row => row.service === service && afterDates.has(row.date)));
    const changes = [];
    for (const [metric, label] of [['error_rate_pct', 'error rate'], ['avg_p95_ms', 'average p95 latency']]) {
      const a = before[metric], b = after[metric];
      if (a != null && b != null && (a === 0 ? b > 0 : b > a * 1.5)) changes.push({ metric, label, before: a, after: b });
    }
    if (changes.length) alerts.push({ service, before, after, changes, reason: changes.map(c => `${c.label} rose from ${format(c.before, c.metric)} to ${format(c.after, c.metric)} (more than 50%).`).join(' ') });
  }
  return alerts;
}

function format(value, metric) { return metric === 'error_rate_pct' ? `${value.toFixed(2)}%` : `${value.toFixed(0)} ms`; }

function buildStats(rows) {
  const services = [...new Set(rows.map(row => row.service))].sort();
  return { overall: stats(rows), services: services.map(service => ({ service, ...stats(rows.filter(row => row.service === service)) })), alerts: gettingWorse(rows) };
}

module.exports = { cleanData, filterRows, stats, gettingWorse, buildStats };
