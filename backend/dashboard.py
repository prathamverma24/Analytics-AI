import numpy as np
import pandas as pd
from .analytics import records


# Approximate city centers used to plot the synthetic retail sample.
SAMPLE_POINTS = {
    "Delhi": (77.21, 28.61),
    "Mumbai": (72.88, 19.08),
    "Bengaluru": (77.59, 12.97),
    "Hyderabad": (78.49, 17.39),
    "Chennai": (80.27, 13.08),
    "Pune": (73.86, 18.52),
    "Kolkata": (88.36, 22.57),
}


def geographic_points(df, fields, metric, synthetic):
    longitude = fields.get("longitude") or fields.get("lon") or fields.get("lng")
    latitude = fields.get("latitude") or fields.get("lat")
    if longitude and latitude:
        positions = pd.DataFrame(
            {
                "x": pd.to_numeric(df[longitude], errors="coerce"),
                "y": pd.to_numeric(df[latitude], errors="coerce"),
            }
        )
        positions = positions[
            positions.x.between(-180, 180) & positions.y.between(-90, 90)
        ]
        positions["value"] = df[metric] if metric else 1
        totals = (
            positions.groupby(["x", "y"])["value"].sum().nlargest(500).reset_index()
        )
        totals["label"] = [f"{y:.3f}, {x:.3f}" for x, y in zip(totals.x, totals.y)]
        return records(totals)
    if synthetic and "city" in fields:
        groups = df.groupby(fields["city"])
        totals = groups[metric].sum() if metric else groups.size()
        return [
            dict(
                x=SAMPLE_POINTS[city][0],
                y=SAMPLE_POINTS[city][1],
                label=city,
                value=float(total),
            )
            for city, total in totals.items()
            if city in SAMPLE_POINTS
        ]
    return []


def extra(df, metric, date, synthetic=False):
    numeric = df.select_dtypes("number")
    columns = list(numeric.columns[:12])
    points = []
    hist = []
    correlation = []
    other = None
    kpis = {}
    fields = {c.lower(): c for c in df}
    for role in ("profit", "customer id", "order id"):
        if role in fields:
            s = df[fields[role]]
            if role == "profit" and pd.api.types.is_numeric_dtype(s):
                kpis["Profit"] = float(s.sum())
            elif role == "customer id":
                kpis["Customers"] = int(s.nunique())
            elif role == "order id":
                kpis["Orders"] = int(s.nunique())
    if (
        "Orders" in kpis
        and kpis["Orders"]
        and "revenue" in fields
        and fields["revenue"] in numeric
    ):
        kpis["Average order value"] = float(
            df[fields["revenue"]].sum() / kpis["Orders"]
        )
    if metric and metric in df and df[metric].count():
        vals = df[metric].dropna()
        counts, edges = np.histogram(vals, bins=10)
        hist = [
            dict(label=f"{edges[i]:.2g}–{edges[i + 1]:.2g}", value=int(v))
            for i, v in enumerate(counts)
        ]
        other = next((c for c in columns if c != metric), None)
        if other:
            points = records(
                df[[metric, other]].dropna().head(500).set_axis(["x", "y"], axis=1)
            )
        if date:
            series = df.groupby(
                pd.to_datetime(df[date], format="mixed", errors="coerce").dt.to_period(
                    "M"
                )
            )[metric].sum()
            if len(series):
                for lag, label in [(1, "MoM change"), (12, "YoY change")]:
                    previous = series.get(series.index[-1] - lag)
                    if previous:
                        kpis[label + " (%)"] = round(
                            float((series.iloc[-1] / previous - 1) * 100), 2
                        )
    matrix = numeric[columns].corr()
    for x in columns:
        for y in columns:
            if pd.notna(matrix.at[x, y]):
                correlation.append(dict(x=x, y=y, value=float(matrix.at[x, y])))
    geo = geographic_points(df, fields, metric, synthetic)
    return dict(
        points=points,
        hist=hist,
        correlations=correlation,
        geo=geo,
        kpis=kpis,
        scatterY=other,
    )
