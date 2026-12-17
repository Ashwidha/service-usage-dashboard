const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const { cleanData, filterRows, buildStats } = require('./lib/data');

const sourcePath = path.join(__dirname, 'data', 'service-usage.json');
const rawRows = JSON.parse(fs.readFileSync(sourcePath, 'utf8'));
const { rows, issues } = cleanData(rawRows);
const app = express();
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function parseFilters(req, res) {
  const { service, from, to, q } = req.query;
  for (const [key, value] of [['from', from], ['to', to]]) {
    if (value !== undefined && (!DATE_RE.test(value) || !Number.isFinite(Date.parse(`${value}T00:00:00Z`)) || new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) !== value)) {
      res.status(400).json({ error: `${key} must be a valid date in YYYY-MM-DD format.` });
      return null;
    }
  }
  if (from && to && from > to) {
    res.status(400).json({ error: 'from must be on or before to.' });
    return null;
  }
  return { service, from, to, q };
}

app.use(express.static(path.join(__dirname, 'public')));
app.get('/api/meta', (req, res) => res.json({
  services: [...new Set(rows.map(row => row.service))].sort(),
  minDate: rows[0]?.date ?? null,
  maxDate: rows.at(-1)?.date ?? null
}));
app.get('/api/data', (req, res) => {
  const filters = parseFilters(req, res);
  if (filters) res.json(filterRows(rows, filters));
});
app.get('/api/stats', (req, res) => {
  const filters = parseFilters(req, res);
  if (filters) res.json(buildStats(filterRows(rows, filters)));
});
app.get('/api/issues', (req, res) => res.json(issues));

const port = Number(process.env.PORT) || 3000;
app.listen(port, () => console.log(`Service usage dashboard listening on http://localhost:${port}`));
