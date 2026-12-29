import pandas as pd
import pytest
from backend.analytics import answer, clean, forecast
from backend.conversation import respond


def test_identifiers_values_and_followup():
    df = pd.DataFrame(
        {'Order "value"': [2, 8, 5], "City": ["King's Cross", "Delhi", "Delhi"]}
    )
    first = answer(df, 'Total Order "value" by City')
    assert first["rows"][0]["value"] == 13
    subset = answer(df, "Now show only King's Cross", first)
    assert subset["parameters"] == ["King's Cross"]
    assert subset["rows"][0]["value"] == 2
    assert "King's Cross" not in subset["sql"]


def test_declines_unsupported_and_short_series():
    df = pd.DataFrame({"date": ["2025-01-01"], "Revenue": [1]})
    with pytest.raises(ValueError):
        forecast(df, "Revenue", "date", 2)
    with pytest.raises(ValueError):
        answer(df, "What caused the rise in Revenue?")


def test_contributions():
    df = pd.DataFrame(
        {
            "Order Date": ["2025-01-12", "2025-02-12"],
            "Revenue": [30, 20],
            "Region": ["West", "West"],
        }
    )
    result = respond(df, "Why did sales decrease last month?")
    assert result["rows"][-1]["value"] == 20
    assert "-10.00" in result["summary"]


def test_predictors_ignore_future_features():
    dates = pd.date_range("2024-01-01", periods=24, freq="MS")
    df = pd.DataFrame({"date": dates, "units": range(24), "price": range(50, 74)})
    first = forecast(df, "units", "date", 2, ["price"])
    df.loc[20:, "price"] = 1000000
    second = forecast(df, "units", "date", 2, ["price"])
    assert [r["validation"] for r in first["scores"]] == [
        r["validation"] for r in second["scores"]
    ]
