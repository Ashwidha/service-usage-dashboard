# Service Usage Dashboard

A small Express API and a web page that show how 8 services performed in October 2026: how often they fail, how slow they are, and how much they cost.

## Run it

```bash
npm install && npm start
```

Open http://localhost:3000. Run the tests with `npm test`.

## What the page shows

- **Error rate**: failed requests ÷ total requests
- **Average p95 latency**: how slow the slowest requests are
- **Cost per 1,000 requests**: which service is expensive for the work it does
- **Filters**: by service, date range, and search
- **Warning**: flags a service if its error rate or latency rose by more than 50% in the last 7 days compared with the 7 days before. On this data it flags **search**.

## API

| Endpoint | Returns |
|---|---|
| `GET /api/meta` | List of services and the date range |
| `GET /api/data` | Daily rows |
| `GET /api/stats` | The 3 numbers, per-service table, and warnings |
| `GET /api/issues` | Problems found in the data |

Filters (all optional): `?service=search&from=2026-10-01&to=2026-10-30&q=text`

## Problems in the data and what I did

| Problem | What I did |
|---|---|
| payments-api on Oct 12 appears twice | Removed the copy |
| "Payments-API" on Oct 19 has another service's numbers | Removed it, so it doesn't distort payments-api |
| 2 rows have no latency value | Kept them, but left them out of the latency average |
| search on Oct 9 has a negative cost | Ignored that cost |
| Rows are out of date order | Sorted by date |

## Files

```
server.js          API routes
lib/data.js        Cleaning, stats, and the warning check
public/index.html  The page
test/              Tests for the data handling
data/              The input data
```

## Stack

Node.js + Express, plain HTML/CSS/JS, and Node's built-in test runner. No database and no build step.
