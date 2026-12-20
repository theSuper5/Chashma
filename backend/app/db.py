"""Database connection.

By default the fix library is a single SQLite file (backend/chashma.db), so the team
needs nothing but Python. Set DATABASE_URL to use PostgreSQL instead, e.g.
    postgresql+psycopg://chashma:chashma@localhost:5432/chashma
"""
import os
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker

# Settings come from backend/.env (if present), then the real environment.
load_dotenv(Path(__file__).resolve().parent.parent / ".env")

DEFAULT_SQLITE = f"sqlite:///{Path(__file__).resolve().parent.parent / 'chashma.db'}"
DATABASE_URL = os.environ.get("DATABASE_URL", DEFAULT_SQLITE)


def make_engine(url: str = DATABASE_URL):
    # SQLite needs this flag because FastAPI may use the connection from another thread.
    connect_args = {"check_same_thread": False} if url.startswith("sqlite") else {}
    return create_engine(url, connect_args=connect_args)


engine = make_engine()
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


class Base(DeclarativeBase):
    pass
