# Understanding InsightFlow AI

## Follow one transaction through the system

1. A file enters through the upload form. FastAPI checks its size and type. Pandas normalizes the first sheet, JSON table or first SQLite user table into a rectangular dataframe.
2. SQLAlchemy stores the snapshot with its owner's user ID. The browser receives a dataset ID. Every dataset endpoint resolves that ID together with the authenticated owner's ID.
3. The profile computes missing cells, duplicate rows, field types and outliers. The dashboard groups the current selection by time or category. Filters run before aggregation and export.
4. A cleaning command records the previous snapshot and changes the current snapshot in one database transaction. Undo restores the latest saved snapshot. An optimistic revision check rejects conflicting changes.
5. The local conversational parser maps a question to a measure, grouping, aggregation and bound filter values. The optional provider supplies a structured plan instead. The application constructs a SELECT query with quoted identifiers, checks its syntax with SQLGlot and executes it in a read-only SQLite snapshot with a deadline and bounded output. The interface shows evidence alongside the answer.
6. Forecasts aggregate observations by calendar month. The engine fits each candidate on the earlier months and scores predictions on the final block. It selects the lowest MAE, then refits to all observed months for future predictions. A single holdout gives a noisy estimate for short seasonal series.
7. Z-scores measure distance from the mean in standard deviations. IQR examines points beyond the quartile fences. Isolation Forest scores observations using randomized trees. Treat the findings as investigation candidates.

## Code map

| Location | Responsibility |
| --- | --- |
| frontend/src/main.tsx | Authentication, navigation, datasets, workspace views and HTTP requests |
| frontend/src/Explorer.tsx | Chart selection, SVG exports and saved chart preference |
| backend/main.py | Session cookies, ownership checks, transactional edits, upload and API routing |
| backend/analytics.py | Profile, cleaning operations, query execution and statistical models |
| backend/conversation.py | Forecast, anomaly and month comparison intents |
| backend/provider.py | Optional schema-only hosted query planning |
| backend/dashboard.py | KPI and visualization calculations |
| backend/report.py | Filtered PDF assembly |
| datasets/generate.py | Seeded synthetic transactions and independent reference totals |
| docs/evaluate.py | Independent CSV-based answers and measured offline evaluation |

## API walkthrough

Register with POST /api/auth/register using email and password. The browser retains the HTTP-only session cookie. POST /api/sample returns the demo dataset ID. GET /api/data/{id} returns its profile and charts. POST /api/data/{id}/ask accepts a question. POST /api/data/{id}/clean accepts an action and column. POST /api/data/{id}/undo restores the previous snapshot. GET /api/data/{id}/export/pdf accepts the same selection parameters as the dashboard.

## Interview practice

- **How do you prevent cross-user reads?** Resolve each dataset with a database predicate on owner and ID. Test with two independent clients.
- **How can a reviewer verify an answer?** Inspect SQL, parameters and rows. Compare sample totals with the ground-truth file. The evaluation program independently reads the CSV with Python's standard library.
- **Why split forecasts by time?** A shuffled split can train on observations later than the evaluation date. Chronological validation mimics predicting an unseen future.
- **Why keep a naive baseline?** Complex models can underperform the last observed monthly total. Measure the difference on the same held-out dates.
- **What would you change for much larger datasets?** Snapshots and cleaning revisions currently fit in memory. For larger workloads, move to columnar storage, asynchronous jobs, streaming import and shared quotas.
- **What does the quality score omit?** Completeness and uniqueness are observable without business rules. Correctness of prices, dates and labels requires domain-specific validation.
