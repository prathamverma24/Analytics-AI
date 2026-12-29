"""Limits shared by upload validation, PostgreSQL import, and the browser."""

import os
import sqlite3
import time
import zipfile
from contextlib import closing
from pathlib import Path

import pandas as pd
from fastapi import HTTPException, UploadFile
from .analytics import quote


MAX_MB = int(os.getenv("MAX_UPLOAD_MB", "100"))
MAX_BYTES = MAX_MB * 1_000_000
MAX_ROWS = int(os.getenv("MAX_DATASET_ROWS", "1000000"))
MAX_COLUMNS = int(os.getenv("MAX_DATASET_COLUMNS", "200"))
MAX_CELLS = int(os.getenv("MAX_DATASET_CELLS", "20000000"))
if min(MAX_MB, MAX_ROWS, MAX_COLUMNS, MAX_CELLS) < 1:
    raise RuntimeError("Upload limits must be positive integers.")


def limits():
    return dict(mb=MAX_MB, rows=MAX_ROWS, columns=MAX_COLUMNS, cells=MAX_CELLS)


def validate_shape(df):
    if df.empty:
        raise ValueError("The dataset needs at least one column and one data row.")
    if len(df) > MAX_ROWS or len(df.columns) > MAX_COLUMNS or df.size > MAX_CELLS:
        raise ValueError(
            f"Use up to {MAX_ROWS:,} rows, {MAX_COLUMNS} columns and {MAX_CELLS:,} cells."
        )
    if not all(df.columns) or len({c.casefold() for c in df}) != len(df.columns):
        raise ValueError("Column names must be distinct and non-empty.")
    if any(len(c) > 255 or chr(0) in c for c in df):
        raise ValueError("Use column names up to 255 characters without null bytes.")


def sqlite_table(stream):
    with closing(sqlite3.connect(":memory:")) as conn:
        conn.deserialize(stream.read())
        conn.execute("PRAGMA trusted_schema=OFF")
        conn.execute("PRAGMA query_only=ON")
        deadline = time.monotonic() + 8
        conn.set_progress_handler(lambda: int(time.monotonic() > deadline), 1000)
        table = conn.execute(
            "SELECT name FROM pragma_table_list WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name LIMIT 1"
        ).fetchone()
        if not table:
            raise ValueError()
        return pd.read_sql_query(
            "SELECT * FROM " + quote(table[0]) + " LIMIT ?",
            conn,
            params=(MAX_ROWS + 1,),
        )


def read_upload(file: UploadFile):
    stream = file.file
    size = stream.seek(0, os.SEEK_END)
    stream.seek(0)
    if size > MAX_BYTES:
        raise HTTPException(413, f"Maximum upload is {MAX_MB} MB.")
    if not size:
        raise HTTPException(422, "The uploaded file is empty.")
    ext = Path(file.filename or "").suffix.lower()
    try:
        if ext == ".csv":
            df = pd.read_csv(stream, nrows=MAX_ROWS + 1)
        elif ext == ".xlsx":
            with zipfile.ZipFile(stream) as archive:
                if sum(x.file_size for x in archive.infolist()) > max(
                    50_000_000, 4 * MAX_BYTES
                ):
                    raise HTTPException(
                        413, "Expanded workbook is too large. Export a sheet to CSV."
                    )
            stream.seek(0)
            df = pd.read_excel(stream, nrows=MAX_ROWS + 1)
        elif ext == ".json":
            df = pd.read_json(stream, convert_dates=False)
        elif ext in (".sqlite", ".sqlite3", ".db"):
            df = sqlite_table(stream)
        else:
            raise HTTPException(415, "Choose CSV, XLSX, JSON or SQLite.")
        for _, column in df.items():
            if column.dtype != "object":
                continue
            if any(isinstance(item, (dict, list, bytes)) for item in column):
                raise HTTPException(
                    422, "Use a flat table without nested objects or binary columns."
                )
        return df
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            422, "Could not read this table. Check the file format and headers."
        ) from exc
