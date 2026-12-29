"""Read-only, aggregate preview calculated from the bundled synthetic CSV."""

from functools import lru_cache
from pathlib import Path

import pandas as pd
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from .analytics import records, answer

router = APIRouter(prefix="/api/demo")
SAMPLE = Path(__file__).resolve().parents[1] / "datasets/synthetic-retail.csv"


@lru_cache(maxsize=1)
def sample_frame():
    return pd.read_csv(SAMPLE)


def period_frame(days):
    df = sample_frame()
    dates = pd.to_datetime(df["Order Date"])
    end = dates.max()
    start = end - pd.Timedelta(days=days - 1)
    return df.loc[dates.between(start, end)], df.loc[
        dates.between(start - pd.Timedelta(days=days), start - pd.Timedelta(days=1))
    ]


@router.get("")
@lru_cache(maxsize=3)
def overview(days: int = 90):
    if days not in (30, 90, 365):
        raise HTTPException(422, "Select a supported preview period.")
    data, previous = period_frame(days)
    dates = pd.to_datetime(data["Order Date"])
    buckets = (dates - dates.min()).dt.days // {30: 1, 90: 3, 365: 12}[days]
    daily = data.groupby(buckets)
    metrics = []
    for title, column, operation in [
        ("Total revenue", "Revenue", "sum"),
        ("Orders", "Order ID", "nunique"),
        ("Customers", "Customer ID", "nunique"),
        ("Net profit", "Profit", "sum"),
    ]:
        current = float(data[column].agg(operation))
        baseline = float(previous[column].agg(operation))
        trend = daily[column].agg(operation)
        metrics.append(
            dict(
                title=title,
                total=current,
                change=round((current / baseline - 1) * 100, 1) if baseline else None,
                data=[
                    dict(label=label, value=float(value))
                    for label, value in zip(daily["Order Date"].min(), trend)
                ],
            )
        )
    categories = (
        data.groupby("Product Category")["Revenue"].sum().sort_values(ascending=False)
    )
    return dict(
        metrics=metrics,
        categories=records(
            categories.rename("value").rename_axis("label").reset_index()
        ),
        start=str(dates.min().date()),
        end=str(dates.max().date()),
    )


class DemoQuestion(BaseModel):
    question: str = Field(min_length=1, max_length=240)
    days: int = 90


@router.post("/ask")
def ask(body: DemoQuestion):
    if body.days not in (30, 90, 365):
        raise HTTPException(422, "Choose a supported preview period.")
    return answer(period_frame(body.days)[0], body.question)
