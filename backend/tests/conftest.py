import os

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import sessionmaker

from app import db
from app.main import app


@pytest.fixture()
def client(tmp_path, monkeypatch):
    """A fresh SQLite database for every test. AI uses the mock provider (no real AI, no key)."""
    monkeypatch.setenv("AI_PROVIDER", "mock")
    # Set TEST_DATABASE_URL to run the same tests against PostgreSQL (all data in it is wiped).
    pg = os.environ.get("TEST_DATABASE_URL")
    db.engine = db.make_engine(pg or f"sqlite:///{tmp_path / 'test.db'}")
    if pg:
        db.Base.metadata.drop_all(db.engine)
    db.SessionLocal = sessionmaker(bind=db.engine, autoflush=False, expire_on_commit=False)
    with TestClient(app) as c:
        yield c
