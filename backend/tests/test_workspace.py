import io
import json
import os
import tempfile

os.environ["INSIGHTFLOW_HOME"] = tempfile.mkdtemp()
from fastapi.testclient import TestClient
from backend.main import app, ROOT
from backend.analytics import answer
import pandas as pd
import pytest
from uuid import uuid4


def account():
    c = TestClient(app)
    credentials = {"email": uuid4().hex + "@example.test", "password": uuid4().hex}
    assert c.post("/api/auth/register", json=credentials).status_code == 200
    return c, credentials


def test_authentication():
    c, credentials = account()
    assert c.get("/api/me").json()["email"] == credentials["email"]
    c.post("/api/logout")
    assert c.get("/api/me").status_code == 401
    assert c.post("/api/auth/login", json=credentials).status_code == 200


def test_upload_clean_undo_isolation_reports():
    c, _ = account()
    other, _ = account()
    id = c.post(
        "/api/upload", files={"file": ("input.csv", b"city,amount\na,4\na,4\nb,9\n")}
    ).json()["id"]
    base = f"/api/data/{id}"
    assert other.get(base).status_code == 404
    assert other.delete(base).status_code == 404
    assert c.get(base).json()["total"] == 17
    assert c.post(base + "/clean", json={"action": "deduplicate"}).status_code == 200
    assert c.get(base).json()["total"] == 13
    assert c.post(base + "/undo", json={}).status_code == 200
    assert c.get(base).json()["total"] == 17
    assert c.get(base + "/export/pdf").content.startswith(b"%PDF")
    assert c.get(base + "/export/xlsx").content.startswith(b"PK")
    assert (
        len(
            pd.read_csv(
                io.BytesIO(c.get(base + "/export/csv?category=city&value=b").content)
            )
        )
        == 1
    )
    assert (
        c.post(base + "/ask", json={"question": "total amount by city"}).json()["rows"][
            0
        ]["value"]
        == 9
    )
    assert len(c.get(base + "/history").json()) == 1


def test_demo_models():
    c, _ = account()
    id = c.post("/api/sample").json()["id"]
    base = f"/api/data/{id}"
    expected = json.loads((ROOT / "datasets/ground-truth.json").read_text())
    assert c.get(base).json()["total"] == pytest.approx(expected["revenue"])
    for method in ["IQR", "Z-score", "Isolation Forest"]:
        assert (
            c.post(
                base + "/anomalies", json={"column": "Revenue", "action": method}
            ).json()["count"]
            > 0
        )
    f = c.post(
        base + "/forecast", json={"column": "Revenue", "date": "Order Date"}
    ).json()
    assert len(f["predictions"]) == 3 and len(f["scores"]) == 6
    assert c.get(base + "/export/pdf?category=City&value=Delhi").content.startswith(
        b"%PDF"
    )
    workbook = c.get(base + "/export/xlsx?category=City&value=Delhi")
    sheets = pd.read_excel(io.BytesIO(workbook.content), sheet_name=None)
    assert set(sheets) == {"Data", "Summary", "Measures"}
    assert set(sheets["Data"].City) == {"Delhi"}


def test_unsupported():
    with pytest.raises(ValueError):
        answer(pd.DataFrame({"price": [1, 2]}), "What caused the downturn?")


def test_limit_response_before_parsing():
    c, _ = account()
    mb = c.get("/api/limits").json()["mb"]
    response = c.post(
        "/api/upload",
        content=b"",
        headers={"Content-Length": str(mb * 1_000_000 + 2_000_000)},
    )
    assert response.status_code == 413
    assert str(mb) in response.json()["detail"]
