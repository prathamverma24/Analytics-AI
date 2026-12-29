"""Operator-assigned PostgreSQL data source, scoped to one workspace."""

import os
from .imports import MAX_ROWS
import pandas as pd
from psycopg import connect, sql
from fastapi import HTTPException


def import_table(email):
    dsn = os.getenv("SOURCE_DATABASE_URL", "")
    table = os.getenv("SOURCE_TABLE", "")
    if not dsn or not table or email != os.getenv("SOURCE_OWNER_EMAIL", "").lower():
        raise HTTPException(404, "No PostgreSQL source is assigned to this workspace.")
    try:
        with connect(dsn, connect_timeout=5) as conn:
            conn.read_only = True
            with conn.cursor() as cur:
                cur.execute("SET LOCAL statement_timeout='5s'")
                cur.execute(
                    sql.SQL("SELECT * FROM {}.{} LIMIT %s").format(
                        sql.Identifier(os.getenv("SOURCE_SCHEMA", "public")),
                        sql.Identifier(table),
                    ),
                    (MAX_ROWS + 1,),
                )
                return pd.DataFrame(
                    cur.fetchall(), columns=[field.name for field in cur.description]
                ), table
    except Exception:
        raise HTTPException(422, "The configured PostgreSQL source is unavailable.")
