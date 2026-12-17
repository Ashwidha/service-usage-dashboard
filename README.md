# Service usage dashboard

A small Express API and plain JavaScript page for reviewing daily service health. Data is read and cleaned once when the server starts.

## Run

```sh
npm install
npm start
```

Open <http://localhost:3000>. Run `npm test` to execute the built-in Node test suite.

## Decision numbers

| Number | Calculation | Why it matters |
| --- | --- | --- |
| Error rate | Total errors ÷ total requests × 100 | Shows the share of traffic failing, weighted by actual request volume. |
| Average p95 latency | Mean of non-null p95 values | Shows typical tail latency without treating missing measurements as zero. |
| Cost per 1,000 requests | Valid cost total ÷ requests on rows with valid cost × 1,000 | Makes service cost comparable across different traffic volumes. |

Each summary also includes total requests, errors, and valid cost. Division by zero and empty p95/cost samples produce `null` in the API and an en dash in the page.

## API

All filters are optional. `service=all` means all services; dates are inclusive `YYYY-MM-DD`. Invalid dates and `from` later than `to` return HTTP 400. `q` searches service, region, and date without regard to case.

| Endpoint | Response |
| --- | --- |
| `GET /api/meta` | Service names and data min/max dates. |
| `GET /api/data?service=&from=&to=&q=` | Cleaned daily rows matching the filters. |
| `GET /api/stats?service=&from=&to=&q=` | Overall and per-service metrics plus getting-worse alerts. |
| `GET /api/issues` | Every data issue found at startup and the action taken. |

Getting-worse checks compare the last seven distinct dates in the selected range with the preceding seven. A service is flagged if its error rate or average p95 latency rises by more than 50%. Ranges with fewer than 14 dates return no alerts; the page says there are not enough days to compare.

## Data problems found

| Problem | Decision |
| --- | --- |
| Duplicate date + service + region | Keep the first row and drop later copies. |
| Service name outside lowercase letters, numbers, and dash format | Drop the row; do not lowercase-merge it into another service. |
| Null p95 latency | Keep the row and omit the value from p95 averages. |
| Negative or non-numeric cost | Keep request/error counts, set cost to null, and omit it from cost totals. |
| Rows arriving out of order | Sort cleaned rows by date, then service. |

The supplied dataset contains one duplicate, one malformed service name, two missing p95 values, and one invalid cost. These are listed individually by `/api/issues` at runtime.

## What I’d do next

Add a deployment health check and structured request logging, then validate the API against a larger dataset with multiple regions and longer date ranges.
