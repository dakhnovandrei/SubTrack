import logging
import os
import secrets
from datetime import datetime
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

url = os.getenv("DATABASE_URL", "sqlite:///subtrack.db")
engine = create_engine(url, pool_pre_ping=True, hide_parameters=True)
if url.startswith("sqlite"):

    @event.listens_for(engine, "connect")
    def keys(conn, _):
        conn.execute("PRAGMA foreign_keys=ON")


Session = sessionmaker(engine, expire_on_commit=False)
secret = os.getenv("JWT_SECRET") or secrets.token_hex(40)
logger = logging.getLogger("subtrack")


def today(u):
    return datetime.now(ZoneInfo(u.zone)).date()


def fail(msg="Проверьте данные", code=400):
    raise HTTPException(code, msg)


def db():
    with Session() as s:
        yield s
