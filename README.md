# InsightFlow AI

A private analytics workspace for exploring tabular data, asking questions with inspectable SQL, investigating anomalies and comparing monthly forecasts. The included Indian retail demo has 13,234 synthetic rows over 24 months.

## Run in VS Code on Windows

Open this folder in VS Code. Use Python 3.13 or 3.14 and Node.js 22. From the root in PowerShell:

```powershell

npm.cmd ci
npm.cmd run buipython -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements.txt
Push-Location frontendld
Pop-Location
.\.venv\Scripts\python -m uvicorn backend.main:app --host 127.0.0.1 --port 8765
```

Open **http://127.0.0.1:8765**. Register, select **Load synthetic retail data**, then open **AI Analyst** and ask “Total Revenue by Region”. Expand the SQL to see the calculation. Ask “Now show only Delhi” to reuse the previous measure.

In this workspace Node is also available in `.venv/node-v22.16.0-win-x64`. Add that directory to the current terminal PATH if npm is unavailable. For live development, run Uvicorn on port 8000 with `--reload` and run `npm.cmd run dev` in a second terminal under `frontend`. Vite proxies API requests to port 8000.

## Architecture

```mermaid
flowchart LR
  Browser[React and Recharts] --> API[FastAPI]
  API --> Auth[Argon2 and session JWT]
  API --> Store[(SQLite or PostgreSQL)]
  API --> Frame[Pandas snapshot]
  Frame --> SQL[Read-only SQLite query]
  Frame --> ML[Forecast and anomaly engines]
  Frame --> Export[CSV, Excel and PDF]
  API -. optional question and schema .-> Planner[OpenAI planner]
```

```mermaid
erDiagram
  USERS ||--o{ DATASETS : owns
  DATASETS ||--o{ EVENTS : records
  USERS { int id PK }
  DATASETS { int id PK int owner FK string snapshot int revision }
  EVENTS { int id PK int dataset FK string kind string payload }
```

## Configuration and deployment

The local default is SQLite. The first start creates a signing key in the runtime directory. Back up that directory to retain accounts, sessions and datasets. Set a high-entropy `JWT_SECRET` through the environment for multi-instance hosting. Set `DATABASE_URL` to a SQLAlchemy `postgresql+psycopg://…` URL to store application data in PostgreSQL.

To import a PostgreSQL table, configure `SOURCE_DATABASE_URL` with a read-only database role, `SOURCE_SCHEMA`, `SOURCE_TABLE` and the authorized `SOURCE_OWNER_EMAIL`. The source is assigned by the server operator. Choose **Import configured PostgreSQL table** from Datasets.

Offline mode is the default. For hosted planning set `OPENAI_API_KEY` and optionally `OPENAI_MODEL` on the server. A checkbox opts into sending the question and column names for that session. The application calculates numerical results locally.

```powershell
Copy-Item .env.example .env
docker compose up --build
```

Compose serves the app on loopback port 8765 with a persistent data volume. For public deployment put HTTPS and a request-size limit on the reverse proxy, set `COOKIE_SECURE=1`, and supply secrets through the host. Use one application process with the in-memory rate limiter. Run CI and verify a backup restore before deployment.

## Tests and evaluation

```powershell
$env:PYTEST_DISABLE_PLUGIN_AUTOLOAD='1'
.\.venv\Scripts\python -m pytest -q backend/tests
.\.venv\Scripts\python -m docs.evaluate
```

The browser acceptance test uses Python Playwright and installed Microsoft Edge. Run `python -m backend.tests.browser_flow` against a running disposable instance. It registers a test account and imports the synthetic dataset. Set `TEST_BASE_URL` to change the URL.

See [measured results](docs/EVALUATION.md), the [development guide](DEVELOPMENT_GUIDE.md) and [implementation status](PROJECT_PROGRESS.md). The API serves interactive endpoint documentation at `/docs` and its OpenAPI schema at `/openapi.json`.

## Troubleshooting

- **Blank root or 404** — build the frontend, then restart Uvicorn. The server mounts the built client during startup.
- **Unauthorized** — use the same hostname in the browser throughout a session. Sign in again if the signing key changed.
- **No forecast** — select a numeric series and a date column with at least twelve consecutive observed months. Check date conversion in Data Cleaning.
- **Upload rejected** — flatten nested JSON, give columns distinct names and keep the source under 10 MB, 100 columns and 100,000 rows.
- **Port in use** — select a free port with Uvicorn's `--port` flag and open that port in the browser.
