import io
import sqlite3
import pandas as pd
import pytest
from fastapi import HTTPException, UploadFile

from backend import imports
from backend.demo import overview, sample_frame
from backend.imports import read_upload


def test_new_upload_limits():
    csv = b"category,units\n" + (b"r" * 98 + b",5\n") * 105_000
    assert len(csv) > 10_000_000
    data = read_upload(UploadFile(io.BytesIO(csv), filename="large.csv"))
    imports.validate_shape(data)
    assert data["units"].sum() == 525_000


def test_boundary_and_oversized_files(monkeypatch):
    monkeypatch.setattr(imports, "MAX_BYTES", 6)
    exact = read_upload(UploadFile(io.BytesIO(b"a\n100\n"), filename="a.csv"))
    assert len(exact) == 1
    with pytest.raises(HTTPException) as exc:
        read_upload(UploadFile(io.BytesIO(b"a\n1000\n"), filename="a.csv"))
    assert exc.value.status_code == 413
    monkeypatch.setattr(imports, "MAX_ROWS", 1)
    with pytest.raises(ValueError):
        imports.validate_shape(pd.DataFrame({"x": [1, 2]}))


def test_all_upload_formats():
    table = pd.DataFrame({"units": [12, 4]})
    excel = io.BytesIO()
    table.to_excel(excel, index=False)
    with sqlite3.connect(":memory:") as con:
        table.to_sql("inventory", con)
        database = con.serialize()
    for name, content in [
        ("a.xlsx", excel.getvalue()),
        ("a.db", database),
        ("a.json", table.to_json(orient="records").encode()),
    ]:
        assert (
            read_upload(UploadFile(io.BytesIO(content), filename=name)).units.sum()
            == 16
        )


@pytest.mark.parametrize("days", [30, 90, 365])
def test_preview_uses_actual_totals(days):
    preview = overview(days)
    data = sample_frame()
    selection = data[data["Order Date"] >= preview["start"]]
    assert preview["metrics"][0]["total"] == pytest.approx(selection["Revenue"].sum())
    assert preview["metrics"][2]["total"] == selection["Customer ID"].nunique()
    assert sum(r["value"] for r in preview["categories"]) == pytest.approx(
        selection["Revenue"].sum()
    )
