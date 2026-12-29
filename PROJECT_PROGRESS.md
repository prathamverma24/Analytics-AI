# InsightFlow AI progress

## Phase 1 · Foundation

The workspace contains a FastAPI service and a TypeScript React client. SQLite is the local store. The backend can serve the Vite build from a single URL. The local virtual environment uses installed Python packages and includes the additional project dependencies.

## Phase 2 · Design, accounts and navigation

Registration stores Argon2 password hashes. The server verifies the signed session cookie before opening a workspace. Logout increments a session version to invalidate older tokens. Hash routes support page reloads. The public site includes original planetary artwork, pointer motion, a starfield, a live demo and a mobile menu. The private area offers light and dark themes and collapsible navigation.

## Phase 3 · Import and profile

The file picker and drag target accept CSV, Excel, JSON and SQLite tables. A configured read-only PostgreSQL import is available to an assigned account. File size, row, column and cell limits are shared with the client through the limits endpoint. The demo covers 24 months and contains 13,234 synthetic transactions including duplicate rows.

## Phase 4 · Cleaning and dashboards

Cleaning stores a revision before changing a table. Undo restores the previous version. The overview includes measured totals, data quality and changes over time. Chart selection, filters and saved views support interactive exploration. The geography chart loads a bundled map on demand. The synthetic demo uses approximate city centers. Uploads can supply latitude and longitude.

## Phase 5 · Conversational analysis

Local SQL supports numeric aggregations, grouped rankings, exact value filters and follow-ups. Specialist Python handlers calculate month comparisons, forecasts and unusual observations. The optional hosted provider returns structured plans. SQL execution remains local. The public demo reads only the bundled synthetic data.

## Phase 6 · Prediction and anomaly review

Chronological validation compares two baselines with linear regression, random forest, XGBoost and ARIMA when the model fits. The chart combines observations, held-out predictions and the selected forecast. Anomaly analysis covers records, group totals and consecutive monthly changes.

## Phase 7 · Exports

The PDF brief, Excel workbook and CSV use the active report selection. The workbook contains Data, Summary and Measures sheets. The chart explorer exports SVG and analyst responses export JSON.

## Phase 8 · Checks completed locally

- The production TypeScript and Vite build succeeded.
- The Python suite passed 18 tests, including isolation, cleaning and undo, statistical checks, model leakage checks, demo comparisons and filtered report generation.
- The Edge acceptance flow exercised the public demo, registration, analyst, cleaning, forecasts, anomaly detection, map, filters, report download, theme change, mobile upload and logout.
- A separate API test imported and profiled exactly 100,000,000 bytes with 200,000 rows. A 100,000,001-byte file received HTTP 413. Edge imported 105,000 rows from a 10,815,011-byte CSV.
- See [offline evaluation](docs/EVALUATION.md) for the measured benchmark and the scope of its 100 questions.

## Phase 9 · Delivery

Setup, development, deployment and troubleshooting are in [README](README.md). The [development guide](DEVELOPMENT_GUIDE.md) covers how the modules fit together. Docker Compose configuration was checked locally. Container execution, remote PostgreSQL, hosted AI planning and the GitHub-hosted workflow have not been exercised in this run. The current server uses SQLite and local analysis.
