import pandas as pd
import pytest
from backend.analytics import answer, investigate
from backend.conversation import respond
from backend.demo import sample_frame
from backend.dashboard import extra


def test_compare_and_follow_up():
    df = sample_frame()
    comparison = answer(df, "Compare Delhi and Mumbai sales")
    assert set(row["City"] for row in comparison["rows"]) == {"Delhi", "Mumbai"}
    for row in comparison["rows"]:
        assert row["value"] == pytest.approx(
            df.loc[df.City == row["City"], "Revenue"].sum()
        )
    first = answer(df, "Show sales by region")
    second = answer(df, "Now show only Delhi", first)
    third = respond(df, "Compare it with the previous month", second)
    assert third["rows"][-1]["value"] == pytest.approx(
        df.loc[
            (df.City == "Delhi") & df["Order Date"].str.startswith("2025-12"), "Revenue"
        ].sum()
    )
    with pytest.raises(ValueError):
        answer(df, "Total revenue for Atlantis")
    with pytest.raises(ValueError):
        answer(df, "Show total revenue; drop table data")


def test_aggregate_anomalies_and_map():
    df = sample_frame()
    for scope in ("Monthly change", "Group totals"):
        result = investigate(df, "Revenue", "IQR", scope, "Order Date", "Customer ID")
        assert result["count"] > 0
        assert "anomaly_score" in result["rows"][0]
    data = extra(df, "Revenue", "Order Date", True)
    assert len(data["geo"]) == 7
    assert sum(p["value"] for p in data["geo"]) == pytest.approx(df.Revenue.sum())


def test_blank_selection_and_coordinates():
    df = pd.DataFrame(
        {"latitude": [23, 23, 98], "longitude": [11, 11, 0], "n": [2, 4, 33]}
    )
    points = extra(df, "n", None)["geo"]
    assert len(points) == 1 and points[0]["value"] == 6
    assert extra(df.head(0), "n", None)["geo"] == []
