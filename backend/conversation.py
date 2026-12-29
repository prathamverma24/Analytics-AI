"""Dataset-aware specialist intents for local conversational analysis."""

import re
import pandas as pd
from .analytics import answer, forecast, anomalies


def respond(df, question, last=None, hosted=False):
    q = question.casefold()
    names = {c.casefold(): c for c in df}
    nums = list(df.select_dtypes("number"))
    metric = next(
        (c for c in sorted(nums, key=len, reverse=True) if c.casefold() in q), None
    )
    if not metric and ("sales" in q or "business report" in q):
        metric = names.get("revenue")
    metric = metric or (last or {}).get("metric")
    date = next((c for c in df if "date" in c.lower()), None)

    def result(summary, rows):
        return dict(
            question=question,
            summary=summary,
            rows=rows,
            metric=metric,
            group=None,
            mode="Local Python",
        )

    if "unusual" in q or "anomal" in q:
        metric = metric or names.get("revenue")
        if metric not in nums:
            raise ValueError("Specify a numeric measure to inspect for unusual values.")
        a = anomalies(df, metric, "IQR")
        return result(f"{a['count']} unusual observations. {a['reason']}", a["rows"])
    if re.search("predict|forecast", q):
        if metric not in nums or not date:
            raise ValueError("Forecasting requires a date and a named numeric measure.")
        m = re.search(r"(\d+)\s+months?", q)
        horizon = int(m[1]) if m else 3
        if not 1 <= horizon <= 24:
            raise ValueError("Choose 1 to 24 months.")
        f = forecast(df, metric, date, horizon)
        return result(
            f"{f['best']} forecast for {metric}. {f['limitation']}", f["predictions"]
        )
    if "previous month" in q or "last month" in q or "monthly business report" in q:
        if metric not in nums or not date:
            raise ValueError("A date and a numeric measure are required.")
        work = df.copy()
        if last and "it" in q:
            for column, values in last.get("filters", {}).items():
                if column in work:
                    work = work[work[column].isin(values)]
        periods = pd.to_datetime(
            work[date], errors="coerce", format="mixed"
        ).dt.to_period("M")
        latest = periods.max()
        if pd.isna(latest) or latest - 1 not in periods.values:
            raise ValueError("Two adjacent reporting months are required.")
        totals = work.groupby(periods)[metric].sum()
        difference = float(totals[latest] - totals[latest - 1])
        rows = [
            dict(month=str(m), value=float(totals[m])) for m in (latest - 1, latest)
        ]
        msg = f"{metric} changed by {difference:,.2f} between the last two observed calendar months. Coverage can include partial months."
        cat = names.get("region") or next(
            (
                c
                for c in work.select_dtypes(exclude="number")
                if work[c].nunique() < 30 and c != date
            ),
            None,
        )
        if cat:
            groups = work.groupby([periods, cat])[metric].sum().unstack(fill_value=0)
            changes = (groups.loc[latest] - groups.loc[latest - 1]).sort_values()
            if len(changes):
                msg += f" {changes.index[0]} had the lowest contribution to the change ({changes.iloc[0]:,.2f}). The breakdown does not establish a cause."
        return result(msg, rows)
    if "valuable" in q and "customer" in q:
        if not names.get("customer id") or not names.get("revenue"):
            raise ValueError("Customer ID and revenue are required.")
        out = answer(df, "top 10 Customer ID by Revenue")
        out["question"] = question
        return out
    return answer(df, question, last, hosted)
