"""Build independent expected answers with Python csv/statistics, then run the analyst."""

import csv
import json
import statistics
import time
from pathlib import Path
import pandas as pd
from backend.analytics import answer, forecast

root = Path(__file__).resolve().parents[1]
path = root / "datasets/synthetic-retail.csv"
with path.open() as f:
    raw = list(csv.DictReader(f))
df = pd.read_csv(path)
cases = []
for measure in ["Revenue", "Cost", "Profit", "Quantity", "Unit Price"]:
    for city in ["Delhi", "Mumbai", "Bengaluru", "Pune", "Chennai"]:
        values = [float(r[measure]) for r in raw if r["City"] == city]
        for word, fn in [
            ("total", sum),
            ("average", statistics.mean),
            ("minimum", min),
            ("maximum", max),
        ]:
            cases.append(
                dict(
                    question=f"What is the {word} {measure} for {city}?",
                    expected=round(fn(values), 7),
                )
            )
(root / "datasets/evaluation.json").write_text(json.dumps(cases, indent=2))
correct = executed = 0
start = time.perf_counter()
for case in cases:
    try:
        actual = answer(df, case["question"])["rows"][0]["value"]
        executed += 1
        correct += abs(actual - case["expected"]) < 0.0001
    except ValueError:
        pass
elapsed = time.perf_counter() - start
unsupported = 0
for question in ["What caused churn?", "Predict next year", "Why did sales decrease?"]:
    try:
        answer(df, question)
    except ValueError:
        unsupported += 1
f = forecast(df, "Revenue", "Order Date", 3)
(root / "docs/EVALUATION.md").write_text(
    f"# Offline evaluation\n\n{executed}/100 executed. {correct}/100 matched independently computed values within 0.0001. Mean response time including SQLite snapshot creation: {elapsed * 10:.1f} ms. Unsupported questions declined: {unsupported}/3.\n\nThe benchmark covers four aggregations across five measures and five cities. It does not measure general conversational accuracy.\n\nMonthly revenue holdout errors\n\n"
    + "\n".join(
        f"- {s['model']}: MAE {s['MAE']:,.2f}, RMSE {s['RMSE']:,.2f}"
        for s in f["scores"]
    )
)
