import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import sessionmaker

from app import db
from app.main import app


@pytest.fixture()
def client(tmp_path, monkeypatch):
    """A fresh SQLite database for every test. AI uses the mock provider (no real AI, no key)."""
    monkeypatch.setenv("AI_PROVIDER", "mock")
    db.engine = db.make_engine(f"sqlite:///{tmp_path / 'test.db'}")
    db.SessionLocal = sessionmaker(bind=db.engine, autoflush=False, expire_on_commit=False)
    with TestClient(app) as c:
        yield c
