import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import sessionmaker

from app import db
from app.main import app


@pytest.fixture()
def client(tmp_path):
    """A fresh SQLite database for every test."""
    db.engine = db.make_engine(f"sqlite:///{tmp_path / 'test.db'}")
    db.SessionLocal = sessionmaker(bind=db.engine, autoflush=False, expire_on_commit=False)
    with TestClient(app) as c:
        yield c
