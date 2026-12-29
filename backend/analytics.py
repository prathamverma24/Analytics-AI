import json
import re
import sqlite3
import time
import numpy as np
import pandas as pd
from sklearn.ensemble import IsolationForest, RandomForestRegressor
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score


def records(frame):
    return json.loads(frame.to_json(orient="records", date_format="iso"))


def profile(df):
    missing = int(df.isna().sum().sum())
    duplicates = int(df.duplicated().sum())
    columns = []
    for name, s in df.items():
        num = pd.api.types.is_numeric_dtype(s) and not pd.api.types.is_bool_dtype(s)
        kind = "number" if num else "text"
        if not num and (
            re.search("date|time", name, re.I)
            or s.dropna().head(20).astype(str).str.match(r"^\d{4}-\d\d-\d\d").any()
        ):
            kind = "date"
        q1, q3 = s.quantile([0.25, 0.75]) if num else (0, 0)
        sample = s.dropna().astype(str) if not num else None
        invalid = 0
        variants = 0
        formats = 0
        if not num and len(sample):
            converted = pd.to_numeric(sample, errors="coerce")
            if converted.notna().mean() >= 0.7:
                invalid = int(converted.isna().sum())
            variants = int(
                sample.nunique() - sample.str.strip().str.casefold().nunique()
            )
            if kind == "date":
                invalid = int(
                    pd.to_datetime(sample, errors="coerce", format="mixed").isna().sum()
                )
                formats = int(sample.str.replace(r"\d+", "#", regex=True).nunique())
        columns.append(
            dict(
                invalid=invalid,
                category_variants=variants,
                date_patterns=formats,
                empty=bool(s.isna().all()),
                name=name,
                kind=kind,
                missing=int(s.isna().sum()),
                unique=s.nunique(),
                outliers=int(
                    ((s < q1 - 1.5 * (q3 - q1)) | (s > q3 + 1.5 * (q3 - q1))).sum()
                )
                if num
                else 0,
            )
        )
    return dict(
        rows=len(df),
        columns=columns,
        missing=missing,
        duplicates=duplicates,
        quality=round(
            100 * (1 - missing / max(1, df.size)) * (1 - duplicates / max(1, len(df))),
            1,
        )
        if len(df)
        else 0,
        preview=records(df.head(25)),
    )


def clean(df, action, column):
    if action == "deduplicate":
        return df.drop_duplicates()
    if column not in df:
        raise ValueError("Choose a column.")
    s = df[column]
    if action == "remove column":
        if len(df.columns) == 1:
            raise ValueError("Keep at least one column.")
        return df.drop(columns=column)
    if action == "drop missing":
        return df.dropna(subset=[column])
    if action == "standardize":
        df[column] = s.astype("string").str.strip().str.casefold()
    elif action == "number":
        df[column] = pd.to_numeric(s, errors="coerce")
    elif action == "date":
        df[column] = pd.to_datetime(s, errors="coerce", format="mixed").dt.strftime(
            "%Y-%m-%d"
        )
    elif action == "mode" and len(s.mode()):
        df[column] = s.fillna(s.mode().iloc[0])
    elif action in ("median", "mean", "cap") and pd.api.types.is_numeric_dtype(s):
        q1, q3 = s.quantile([0.25, 0.75])
        df[column] = (
            s.clip(q1 - 1.5 * (q3 - q1), q3 + 1.5 * (q3 - q1))
            if action == "cap"
            else s.fillna(getattr(s, action)())
        )
    else:
        raise ValueError(
            "This operation needs a compatible column with observed values."
        )
    return df


def quote(name):
    return '"' + name.replace('"', '""') + '"'


def mentions(text, term):
    return bool(re.search(r"(?<!\w)" + re.escape(term.lower()) + r"(?!\w)", text))


def match_filters(df, categories, question):
    """Prefer a single field covering the comparison, e.g. City for Delhi and Mumbai."""
    matches = {}
    for column in categories:
        values = df[column].dropna().unique()
        if len(values) > 500:
            continue
        found = [
            str(v)
            for v in values
            if 0 < len(str(v)) <= len(question) and mentions(question, str(v))
        ]
        if found:
            matches[column] = found
    selected = {}
    consumed = set()
    for column in sorted(
        matches,
        key=lambda name: (len(matches[name]), mentions(question, name)),
        reverse=True,
    ):
        remaining = [v for v in matches[column] if v.casefold() not in consumed]
        if remaining:
            selected[column] = remaining
            consumed.update(v.casefold() for v in remaining)
    return selected


def describe_result(rows, metric, aggregate, group, distinct):
    if not rows or rows[0].get("value") is None:
        return "No matching observations were found."
    label = {
        "SUM": "Total",
        "AVG": "Average",
        "MIN": "Minimum",
        "MAX": "Maximum",
        "COUNT": "Number of",
    }[aggregate]
    subject = (
        metric
        if aggregate != "COUNT"
        else (f"distinct {distinct} values" if distinct else "records")
    )

    def formatted(row):
        return f"{row['value']:,.2f}".rstrip("0").rstrip(".")

    if group:
        examples = [
            f"{row[group]} ({formatted(row)})"
            for row in rows[:3]
            if row["value"] is not None
        ]
        return f"{label} {subject} by {group} — " + ", ".join(examples) + "."
    return f"{label} {subject} is {formatted(rows[0])}."


def answer(df, question, last=None, hosted=False):
    q = question.strip().lower()
    numbers = list(df.select_dtypes("number"))
    cats = list(df.select_dtypes(exclude="number"))
    metric = next(
        (c for c in sorted(numbers, key=len, reverse=True) if mentions(q, c)), None
    )
    group = next(
        (
            c
            for c in sorted(cats, key=len, reverse=True)
            if mentions(q, c)
            or ("product" in q and c.lower() == "product name")
            or (c.lower().endswith(" id") and mentions(q, c[:-3] + "s"))
        ),
        None,
    )
    follow = bool(re.match(r"(now|only|compare it|show only|generate a .*chart)", q))
    if follow and last:
        metric = metric or (
            last.get("metric") if last.get("metric") in numbers else None
        )
        group = group or (last.get("group") if last.get("group") in cats else None)
    if not metric and re.search(r"\bsales\b", q):
        metric = next((c for c in numbers if c.lower() == "revenue"), None)
    count = bool(re.search(r"how many|count|number of", q))
    if follow and last and "chart" in q:
        return dict(last, question=question)
    if not hosted and re.search(
        r"\b(delete|insert|drop|update|alter|truncate|attach|pragma)\b", q
    ):
        raise ValueError(
            "Ask a read-only analytical question about a measure or category."
        )
    if (
        not hosted
        and not follow
        and not re.search(
            r"total|sum|average|mean|highest|lowest|top|rank|compar|show|how many|count|number of|minimum|maximum|\bby\b",
            q,
        )
    ):
        raise ValueError(
            "Specify a total, average, count or ranking and the measure to calculate."
        )
    if not hosted and (
        not (metric or count)
        or re.search(
            r"why|predict|forecast|cause|previous month|last month|monthly|unusual|fraud",
            q,
        )
    ):
        raise ValueError(
            "Local analysis supports totals, averages, counts and category rankings. Choose Predictive Analytics for forecasts or Anomaly Detection for unusual records."
        )
    agg = next(
        (
            a
            for pattern, a in [
                ("average|mean", "AVG"),
                ("minimum|lowest", "MIN"),
                ("maximum|highest", "MAX"),
            ]
            if re.search(pattern, q)
        ),
        "SUM",
    )
    if group and re.search("highest|top|lowest", q):
        agg = "SUM"
    if count and group and not re.search(r"\bby\b|per ", q):
        distinct = group
        group = None
    else:
        distinct = None
    expr = "COUNT(*)" if count else agg + "(" + quote(metric) + ")"
    selected = {} if hosted else match_filters(df, cats, q)
    if distinct:
        expr = "COUNT(DISTINCT " + quote(distinct) + ")"
    where = []
    args = []
    if (
        not hosted
        and not selected
        and re.search(r"\b(?:in|for|only|versus|vs)\s+\S", q)
        and not re.search(r"\bfor (?:all|each|every)\b", q)
    ):
        raise ValueError(
            "I couldn't match the filter to the dataset. Use an exact category value, such as a city in the table."
        )
    for col, found in selected.items():
        where.append(quote(col) + " IN (" + ",".join("?" for _ in found) + ")")
        args.extend(found)
        if len(found) > 1:
            group = col
    if hosted:
        from .provider import plan

        planned = plan(question, list(df), last)
        metric, group = planned.metric, planned.group
        if planned.aggregate != "count" and metric not in numbers:
            raise ValueError("Choose a numeric measure.")
        agg = {
            "sum": "SUM",
            "average": "AVG",
            "minimum": "MIN",
            "maximum": "MAX",
            "count": "COUNT",
        }[planned.aggregate]
        expr = "COUNT(*)" if agg == "COUNT" else agg + "(" + quote(metric) + ")"
        where = [quote(c) + " = ?" for c in planned.filters]
        args = list(planned.filters.values())
        selected = {c: [v] for c, v in planned.filters.items()}
        distinct = None
    sql = (
        "SELECT "
        + (quote(group) + ", " if group else "")
        + expr
        + " AS value FROM data"
    )
    if where:
        sql += " WHERE " + " AND ".join(where)
    if group:
        sql += (
            " GROUP BY "
            + quote(group)
            + " ORDER BY value "
            + ("ASC" if "lowest" in q else "DESC")
        )
    n = re.search(r"top\s+(\d+)", q)
    sql += " LIMIT " + str(
        min(100, max(1, int(n[1])))
        if n
        else (1 if group and re.search("highest|lowest", q) else 100)
    )
    if hosted:
        sql = sql.rsplit(" LIMIT ", 1)[0] + " LIMIT " + str(planned.limit)
    from sqlglot import parse_one, exp

    if not isinstance(parse_one(sql, read="sqlite"), exp.Select):
        raise ValueError("Read-only SELECT required.")
    with sqlite3.connect(":memory:") as db:
        used = set([metric, group, distinct, *selected])
        if hosted:
            used.update(planned.filters)
        keep = [c for c in df if c in used]
        df[keep or [df.columns[0]]].to_sql("data", db, index=False)
        db.execute("PRAGMA query_only=ON")
        deadline = time.monotonic() + 3
        db.set_progress_handler(lambda: int(time.monotonic() > deadline), 1000)
        result = records(pd.read_sql_query(sql, db, params=args))
    return dict(
        question=question,
        metric=metric,
        group=group,
        sql=sql,
        parameters=args,
        filters=selected,
        rows=result,
        summary=describe_result(
            result,
            metric,
            "COUNT" if expr.startswith("COUNT(") else agg,
            group,
            distinct,
        ),
        mode="Hosted schema planner" if hosted else "Local SQL",
    )


def forecast(df, target, date, horizon, features=()):
    series = (
        df.assign(period=pd.to_datetime(df[date], errors="coerce", format="mixed"))
        .dropna(subset=["period"])
        .set_index("period")[target]
        .resample("MS")
        .sum(min_count=1)
    )
    if len(series) < 12 or series.isna().any():
        raise ValueError(
            "Forecasts need at least 12 consecutive months with numeric observations."
        )
    y = series.to_numpy(dtype=float)
    split = len(y) - max(3, len(y) // 5)
    features = list(dict.fromkeys(features))
    if any(c == target or c not in df.select_dtypes("number") for c in features):
        raise ValueError("Choose distinct numeric predictors other than the target.")
    monthly = (
        df.assign(period=pd.to_datetime(df[date], errors="coerce", format="mixed"))
        .dropna(subset=["period"])
        .set_index("period")[features]
        .resample("MS")
        .mean()
        .reindex(series.index)
        .ffill()
        if features
        else None
    )
    importance = {}

    def predict(train, steps, model):
        x = np.arange(len(train)).reshape(-1, 1)
        future = np.arange(len(train), len(train) + steps).reshape(-1, 1)
        if model == "Naive":
            return np.repeat(train[-1], steps)
        if model == "Moving average":
            return np.repeat(train[-3:].mean(), steps)
        if model == "ARIMA":
            from statsmodels.tsa.arima.model import ARIMA

            fit = ARIMA(train, order=(1, 1, 0)).fit()
            if not fit.mle_retvals.get("converged", False):
                raise ValueError("ARIMA failed to converge.")
            return fit.forecast(steps)
        if model == "XGBoost":
            from xgboost import XGBRegressor

            estimator = XGBRegressor(n_estimators=40, max_depth=2, n_jobs=1)
        else:
            estimator = (
                LinearRegression()
                if model == "Linear regression"
                else RandomForestRegressor(n_estimators=40, random_state=7)
            )
        if monthly is not None:
            observed = monthly.iloc[: len(train)].fillna(0).to_numpy()
            x = np.column_stack([x, observed])
            future = np.column_stack([future, np.repeat(observed[-1:], steps, axis=0)])
        estimator.fit(x, train)
        if hasattr(estimator, "feature_importances_"):
            importance[model] = dict(
                zip(
                    ["month index", *features],
                    map(float, estimator.feature_importances_),
                )
            )
        return estimator.predict(future)

    scores = []
    for model in [
        "Naive",
        "Moving average",
        "Linear regression",
        "Random forest",
        "XGBoost",
        "ARIMA",
    ]:
        try:
            p = predict(y[:split], len(y) - split, model)
            if not np.isfinite(p).all():
                continue
        except (ImportError, ValueError, np.linalg.LinAlgError):
            continue
        actual = y[split:]
        scores.append(
            dict(
                model=model,
                MAE=mean_absolute_error(actual, p),
                RMSE=np.sqrt(mean_squared_error(actual, p)),
                R2=r2_score(actual, p),
                MAPE=float(np.mean(abs((p - actual) / actual)) * 100)
                if np.all(actual)
                else None,
                validation=p.tolist(),
            )
        )
    for score in sorted(scores, key=lambda r: r["MAE"]):
        best = score["model"]
        try:
            future = predict(y, horizon, best)
            if np.isfinite(future).all():
                break
        except (ValueError, np.linalg.LinAlgError):
            continue
    else:
        raise ValueError("A reliable finite forecast could not be calculated.")
    return dict(
        importance=importance,
        best=best,
        scores=scores,
        history=records(series.rename("actual").reset_index()),
        predictions=[
            dict(
                month=str((series.index[-1] + pd.DateOffset(months=i)).date()),
                value=float(v),
            )
            for i, v in enumerate(future, 1)
        ],
        limitation="Monthly totals. Selected numeric predictors use monthly means and stay at the last observed value for future months. The last chronological block selects the model. Future conditions may differ.",
    )


def anomalies(df, column, method):
    s = pd.to_numeric(df[column], errors="coerce").dropna()
    if len(s) < 8:
        raise ValueError("At least eight numeric observations are required.")
    if method == "Isolation Forest":
        model = IsolationForest(random_state=7, contamination="auto").fit(s.to_frame())
        score = pd.Series(-model.decision_function(s.to_frame()), index=s.index)
        cutoff = 0
    elif method == "Z-score":
        score = (s - s.mean()).abs() / (s.std() or 1)
        cutoff = 3
    else:
        a, b = s.quantile([0.25, 0.75])
        score = pd.concat([a - s, s - b], axis=1).max(axis=1)
        cutoff = 1.5 * (b - a)
    hits = score[score > cutoff].sort_values(ascending=False)
    return dict(
        count=len(hits),
        rows=records(df.loc[hits.head(100).index].assign(anomaly_score=hits)),
        reason=f"{method} score exceeded {cutoff:.3g} on {column}. Review source records and seasonal context.",
    )


def investigate(df, column, method, scope, date, entity):
    if not pd.api.types.is_numeric_dtype(df[column]):
        raise ValueError("Select a numeric measure to investigate.")
    if method not in ("IQR", "Z-score", "Isolation Forest"):
        raise ValueError("Choose IQR, Z-score or Isolation Forest.")
    if scope == "Monthly change":
        if date not in df:
            raise ValueError("Choose a date column for monthly changes.")
        months = pd.to_datetime(df[date], errors="coerce", format="mixed").dt.to_period(
            "M"
        )
        totals = df.groupby(months)[column].sum(min_count=1)
        if totals.empty:
            raise ValueError("Choose a column with valid dates.")
        totals = totals.reindex(
            pd.period_range(totals.index.min(), totals.index.max(), freq="M")
        )
        monthly = pd.DataFrame(
            {
                "Month": totals.index.astype(str),
                "Total": totals.values,
                "Change": totals.diff().values,
            }
        )
        result = anomalies(monthly, "Change", method)
        result["reason"] = f"Month-to-month changes in {column}. " + result["reason"]
        return result
    if scope == "Group totals":
        if entity not in df or entity == column:
            raise ValueError("Choose a grouping field such as Customer ID.")
        grouped = df.groupby(entity)[column].sum(min_count=1).reset_index()
        result = anomalies(grouped, column, method)
        result["reason"] = f"Totals by {entity}. " + result["reason"]
        return result
    return anomalies(df, column, method)
