import io
import os
import json
import time
import secrets
from collections import defaultdict, deque
from pathlib import Path
from datetime import datetime, timezone, timedelta
from threading import Lock
import jwt
import pandas as pd
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import FastAPI, Depends, HTTPException, Request, Response, UploadFile
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from sqlalchemy import (
    create_engine,
    Column,
    Integer,
    String,
    Text,
    ForeignKey,
    select,
    delete,
    update,
)
from sqlalchemy.orm import DeclarativeBase, Session, defer
from sqlalchemy.exc import IntegrityError
from .imports import limits, read_upload, validate_shape, MAX_BYTES
from .demo import router as demo_router, sample_frame
from .analytics import profile, clean, investigate, forecast, records

ROOT = Path(__file__).resolve().parents[1]
DATA = Path(os.getenv("INSIGHTFLOW_HOME", ROOT / "runtime"))
DATA.mkdir(parents=True, exist_ok=True)
engine = create_engine(
    os.getenv("DATABASE_URL", "sqlite:///" + str(DATA / "workspace.db"))
)
app = FastAPI(title="InsightFlow AI", version="1.0")
app.include_router(demo_router)
app.get("/api/limits")(limits)
hasher = PasswordHasher()
key = os.getenv("JWT_SECRET")
if not key:
    path = DATA / "session.key"
    try:
        path.open("x").write(secrets.token_hex(48))
    except FileExistsError:
        pass
    key = path.read_text()


class Base(DeclarativeBase):
    pass


class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True)
    email = Column(String(254), unique=True, nullable=False)
    password = Column(Text, nullable=False)
    version = Column(Integer, default=0, nullable=False)


class Dataset(Base):
    __tablename__ = "datasets"
    id = Column(Integer, primary_key=True)
    owner = Column(ForeignKey("users.id"), index=True, nullable=False)
    name = Column(String(255), nullable=False)
    snapshot = Column(Text, nullable=False)
    revision = Column(Integer, default=0, nullable=False)


class Event(Base):
    __tablename__ = "events"
    id = Column(Integer, primary_key=True)
    dataset = Column(ForeignKey("datasets.id"), index=True)
    kind = Column(String(32))
    payload = Column(Text)


Base.metadata.create_all(engine)
requests_by_client = defaultdict(deque)
guard = Lock()


@app.middleware("http")
async def limit(request, call_next):
    if request.url.path == "/api/upload":
        length = request.headers.get("content-length", "")
        if length.isdigit() and int(length) > MAX_BYTES + 1024 * 1024:
            return JSONResponse(
                {"detail": f"Maximum upload is {limits()['mb']} MB."}, 413
            )
    if request.url.path.startswith("/api"):
        with guard:
            now = time.monotonic()
            bucket = requests_by_client[
                (
                    request.client.host if request.client else "",
                    request.url.path.startswith("/api/auth"),
                )
            ]
            while bucket and bucket[0] < now - 60:
                bucket.popleft()
            if len(bucket) >= (20 if "/auth/" in request.url.path else 240):
                return JSONResponse({"detail": "Try again in one minute."}, 429)
            bucket.append(now)
    return await call_next(request)


@app.exception_handler(ValueError)
async def value_error(request, err):
    return JSONResponse({"detail": str(err)[:300]}, 422)


def session():
    with Session(engine) as db:
        yield db


def current(request: Request, db: Session = Depends(session)):
    try:
        token = jwt.decode(
            request.cookies.get("session", ""), key, algorithms=["HS256"]
        )
        user = db.get(User, int(token["sub"]))
        if user and token["version"] == user.version:
            return user
    except jwt.InvalidTokenError:
        pass
    raise HTTPException(401, "Please sign in.")


class Credentials(BaseModel):
    email: str = Field(
        min_length=3, max_length=254, pattern=r"^[^\s@]+@[^\s@]+\.[^\s@]+$"
    )
    password: str = Field(min_length=8, max_length=128)


@app.post("/api/auth/{action}")
def auth(
    action: str, body: Credentials, response: Response, db: Session = Depends(session)
):
    email = body.email.strip().lower()
    if action == "register":
        u = User(email=email, password=hasher.hash(body.password))
        db.add(u)
        try:
            db.commit()
        except IntegrityError:
            raise HTTPException(409, "Email is already registered.")
    elif action == "login":
        u = db.scalar(select(User).where(User.email == email))
        try:
            if not u or not hasher.verify(u.password, body.password):
                raise VerifyMismatchError()
        except VerifyMismatchError:
            raise HTTPException(401, "Check your email and password.")
    else:
        raise HTTPException(404)
    token = jwt.encode(
        dict(
            sub=str(u.id),
            version=u.version,
            exp=datetime.now(timezone.utc) + timedelta(days=7),
        ),
        key,
        algorithm="HS256",
    )
    response.set_cookie(
        "session",
        token,
        httponly=True,
        samesite="strict",
        secure=os.getenv("COOKIE_SECURE") == "1",
        max_age=604800,
    )
    return {"email": u.email}


@app.get("/api/me")
def me(u=Depends(current)):
    return {
        "email": u.email,
        "hosted": bool(os.getenv("OPENAI_API_KEY")),
        "source": bool(
            os.getenv("SOURCE_DATABASE_URL")
            and os.getenv("SOURCE_TABLE")
            and os.getenv("SOURCE_OWNER_EMAIL", "").lower() == u.email
        ),
    }


@app.post("/api/logout")
def logout(response: Response, u=Depends(current), db=Depends(session)):
    u.version += 1
    db.commit()
    response.delete_cookie("session")
    return {"ok": True}


def owned(id: int, u=Depends(current), db=Depends(session)):
    d = db.scalar(
        select(Dataset)
        .where(Dataset.id == id, Dataset.owner == u.id)
        .options(defer(Dataset.snapshot))
    )
    if not d:
        raise HTTPException(404, "Dataset unavailable.")
    return d


def pack(df):
    return df.to_json(orient="split", date_format="iso", double_precision=15)


def unpack(d):
    return pd.read_json(
        io.StringIO(d.snapshot), orient="split", convert_dates=False, dtype=False
    )


def save(df, name, u, db):
    df.columns = [str(c).strip() for c in df]
    validate_shape(df)
    df = df.replace([float("inf"), float("-inf")], float("nan"))
    d = Dataset(owner=u.id, name=name[:255], snapshot=pack(df))
    db.add(d)
    db.commit()
    return dict(id=d.id, name=d.name)


@app.get("/api/datasets")
def datasets(u=Depends(current), db=Depends(session)):
    return [
        dict(id=d.id, name=d.name)
        for d in db.execute(
            select(Dataset.id, Dataset.name)
            .where(Dataset.owner == u.id)
            .order_by(Dataset.id.desc())
        )
    ]


@app.post("/api/sample")
def sample(u=Depends(current), db=Depends(session)):
    return save(sample_frame().copy(), "Indian retail · synthetic", u, db)


@app.post("/api/postgres")
def postgres(u=Depends(current), db=Depends(session)):
    from .sources import import_table

    df, name = import_table(u.email)
    return save(df, name, u, db)


@app.post("/api/upload")
def upload(file: UploadFile, u=Depends(current), db=Depends(session)):
    return save(read_upload(file), file.filename or "Dataset", u, db)


@app.delete("/api/data/{id}")
def remove(d=Depends(owned), db=Depends(session)):
    db.execute(delete(Event).where(Event.dataset == d.id))
    db.delete(d)
    db.commit()
    return {"ok": True}


def filtered(df, category, value, date, start, end):
    if start and end and start > end:
        raise ValueError("The start date must come before the end date.")
    if category and value and category in df:
        df = df[df[category].astype(str) == value]
    if date and date in df and (start or end):
        dates = pd.to_datetime(df[date], errors="coerce", format="mixed").dt.normalize()
        if start:
            df = df[dates >= pd.Timestamp(start)]
        if end:
            df = df[dates.reindex(df.index) <= pd.Timestamp(end)]
    return df


def view(
    d=Depends(owned),
    category: str = "",
    value: str = "",
    date: str = "",
    start: str = "",
    end: str = "",
):
    return filtered(unpack(d), category, value, date, start, end)


@app.get("/api/data/{id}")
def overview(
    d=Depends(owned),
    df=Depends(view),
    offset: int = 0,
    metric: str = "",
    group: str = "",
    date: str = "",
):
    p = profile(df)
    p["preview"] = records(df.iloc[max(0, offset) : max(0, offset) + 25])
    nums = list(df.select_dtypes("number"))
    cats = [c["name"] for c in p["columns"] if c["kind"] == "text"]
    dates = [c["name"] for c in p["columns"] if c["kind"] == "date"]
    metric = (
        metric
        if metric in nums
        else next((c for c in nums if c.lower() == "revenue"), next(iter(nums), None))
    )
    group = (
        group
        if group in cats
        else next((c for c in cats if "category" in c.lower()), next(iter(cats), None))
    )
    date = date if date in dates else next(iter(dates), None)
    p.update(metric=metric, group=group, date=date, series=[], groups=[], total=None)
    if group and not metric:
        p["groups"] = records(
            df[group]
            .value_counts()
            .head(12)
            .rename("value")
            .rename_axis("label")
            .reset_index()
        )
    if metric:
        p["total"] = float(df[metric].sum())
        if group:
            p["groups"] = records(
                df.groupby(group)[metric]
                .sum()
                .nlargest(12)
                .rename("value")
                .rename_axis("label")
                .reset_index()
            )
        if date:
            months = pd.to_datetime(
                df[date], format="mixed", errors="coerce"
            ).dt.strftime("%Y-%m")
            p["series"] = records(
                df.groupby(months)[metric]
                .sum()
                .rename("value")
                .rename_axis("label")
                .reset_index()
            )
    from .dashboard import extra

    p["synthetic"] = d.name == "Indian retail \u00b7 synthetic"
    p.update(extra(df, metric, date, p["synthetic"]))
    p["canUndo"] = bool(db_has_revision(d))
    return p


def db_has_revision(dataset):
    db = Session.object_session(dataset)
    return db.scalar(
        select(Event.id)
        .where(Event.dataset == dataset.id, Event.kind == "revision")
        .limit(1)
    )


class Operation(BaseModel):
    column: str = ""
    action: str = "deduplicate"
    question: str = Field(default="", max_length=2000)
    date: str = ""
    new_name: str = Field(default="", max_length=120)
    features: list[str] = Field(default_factory=list, max_length=12)
    hosted: bool = False
    horizon: int = Field(default=3, ge=1, le=24)
    scope: str = "Records"
    entity: str = ""


@app.post("/api/data/{id}/{tool}")
def operate(tool: str, b: Operation, d=Depends(owned), db=Depends(session)):
    df = unpack(d)
    if tool in ("clean", "undo"):
        before = profile(df)
        if tool == "clean":
            if b.action == "rename":
                name = b.new_name.strip()
                if (
                    b.column not in df
                    or not name
                    or name.casefold() in {c.casefold() for c in df if c != b.column}
                ):
                    raise ValueError(
                        "Choose an existing column and a distinct new name."
                    )
                updated = df.rename(columns={b.column: name})
            else:
                updated = clean(df, b.action, b.column)
            if updated.empty:
                raise ValueError("This operation would remove every row.")
            snapshot = pack(updated.reset_index(drop=True))
            db.add(Event(dataset=d.id, kind="revision", payload=d.snapshot))
        else:
            previous = db.scalar(
                select(Event)
                .where(Event.dataset == d.id, Event.kind == "revision")
                .order_by(Event.id.desc())
                .limit(1)
            )
            if not previous:
                raise ValueError("Already at the original dataset.")
            snapshot = previous.payload
            db.delete(previous)
        changed = db.execute(
            update(Dataset)
            .where(Dataset.id == d.id, Dataset.revision == d.revision)
            .values(snapshot=snapshot, revision=d.revision + 1)
        )
        if changed.rowcount != 1:
            raise HTTPException(409, "Dataset changed. Refresh and retry.")
        db.commit()
        after = profile(unpack(d))
        changes = [
            dict(measure=label, before=before[field], after=after[field])
            for field, label in [
                ("rows", "Records"),
                ("duplicates", "Duplicate rows"),
                ("missing", "Missing cells"),
            ]
        ]
        changes.append(
            dict(
                measure="Columns",
                before=len(before["columns"]),
                after=len(after["columns"]),
            )
        )
        return {
            "before": before["quality"],
            "after": after["quality"],
            "changes": changes,
        }
    if tool == "ask":
        last = db.scalar(
            select(Event)
            .where(Event.dataset == d.id, Event.kind == "chat")
            .order_by(Event.id.desc())
            .limit(1)
        )
        from .conversation import respond

        result = respond(df, b.question, previous_turn(last, d), b.hosted)
        result["revision"] = d.revision
        db.add(Event(dataset=d.id, kind="chat", payload=json.dumps(result)))
        db.commit()
        return result
    if b.column not in df:
        raise ValueError("Select a valid target column.")
    if tool == "anomalies":
        return investigate(df, b.column, b.action, b.scope, b.date, b.entity)
    if (
        tool == "forecast"
        and b.date in df
        and pd.api.types.is_numeric_dtype(df[b.column])
    ):
        return forecast(df, b.column, b.date, b.horizon, b.features)
    raise ValueError("Select a numeric target and a date column for forecasting.")


def previous_turn(event, dataset):
    if event:
        result = json.loads(event.payload)
        if result.get("revision", 0) == dataset.revision:
            return result
    return None


@app.get("/api/data/{id}/activity")
def activity(d=Depends(owned), db=Depends(session)):
    rows = db.execute(
        select(Event.kind, Event.id)
        .where(Event.dataset == d.id)
        .order_by(Event.id.desc())
        .limit(5)
    )
    return [
        dict(
            activity="Analyst question answered"
            if kind == "chat"
            else "Cleaning revision saved",
            sequence=n,
        )
        for kind, n in rows
    ] + [dict(activity="Dataset imported", sequence=0)]


@app.get("/api/data/{id}/history")
def history(d=Depends(owned), db=Depends(session)):
    return [
        json.loads(v)
        for v in db.scalars(
            select(Event.payload)
            .where(Event.dataset == d.id, Event.kind == "chat")
            .order_by(Event.id.desc())
            .limit(50)
        )
    ]


@app.get("/api/data/{id}/export/{fmt}")
def export(fmt: str, request: Request, d=Depends(owned), df=Depends(view)):
    out = io.BytesIO()

    def safe_cell(v):
        return (
            "'" + v
            if isinstance(v, str) and v.lstrip().startswith(("=", "+", "-", "@"))
            else v
        )

    if fmt == "csv":
        safe = df.map(safe_cell)
        safe.columns = [safe_cell(c) for c in df]
        out.write(safe.to_csv(index=False).encode("utf-8-sig"))
    elif fmt == "xlsx":
        from .report import make_workbook

        out.write(make_workbook(df, d.name, dict(request.query_params)))
    elif fmt == "pdf":
        from .report import make_pdf

        out.write(make_pdf(df, d.name, dict(request.query_params)))
    else:
        raise HTTPException(404)
    return Response(
        out.getvalue(),
        headers={
            "Content-Disposition": f'attachment; filename="insightflow-report.{fmt}"'
        },
        media_type={
            "pdf": "application/pdf",
            "csv": "text/csv",
            "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        }[fmt],
    )


if (ROOT / "frontend/dist").is_dir():
    app.mount(
        "/", StaticFiles(directory=ROOT / "frontend/dist", html=True), name="client"
    )
