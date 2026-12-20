"""Database connection.

By default the fix library is a single SQLite file (backend/chashma.db), so the team
needs nothing but Python. Set DATABASE_URL to use PostgreSQL instead, e.g.
    postgresql+psycopg://chashma:chashma@localhost:5432/chashma
"""
import os
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.pool import NullPool
from sqlalchemy.orm import DeclarativeBase, sessionmaker

# Settings come from backend/.env (if present), then the real environment.
load_dotenv(Path(__file__).resolve().parent.parent / ".env")

DEFAULT_SQLITE = f"sqlite:///{Path(__file__).resolve().parent.parent / 'chashma.db'}"
DATABASE_URL = os.environ.get("DATABASE_URL", DEFAULT_SQLITE)


def normalise_url(url: str) -> str:
    """Supabase and others give postgres:// or postgresql:// addresses; SQLAlchemy needs the driver named."""
    for prefix in ("postgres://", "postgresql://"):
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url[len(prefix) :]
    return url


def make_engine(url: str = DATABASE_URL):
    url = normalise_url(url)
    if url.startswith("sqlite"):
        # SQLite needs this flag because FastAPI may use the connection from another thread.
        return create_engine(url, connect_args={"check_same_thread": False})
    # PostgreSQL (e.g. Supabase). On a serverless host every request may start fresh, so don't
    # keep a pool of connections open; Supabase's pooler handles that. Its "transaction" mode
    # (port 6543) doesn't support prepared statements, so turn those off.
    connect_args = {}
    if ":6543" in url or "pooler.supabase.com" in url:
        connect_args["prepare_threshold"] = None
    return create_engine(url, poolclass=NullPool, connect_args=connect_args, pool_pre_ping=False)


engine = make_engine()
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


class Base(DeclarativeBase):
    pass
