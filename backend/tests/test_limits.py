"""Abuse protection: admin password, per-visitor limits, daily AI cap, database address handling."""
from app import limits
from app.ai import AiLabel
from app.db import normalise_url

from .test_api import LABEL_FIX, PAGE
from .test_label import Fixed, request


def test_review_needs_the_admin_password_when_one_is_set(client, monkeypatch):
    monkeypatch.setenv("ADMIN_TOKEN", "s3cret")
    assert client.get("/review").status_code == 401
    assert client.get("/review", headers={"X-Admin-Token": "wrong"}).status_code == 401
    assert client.get("/review", headers={"X-Admin-Token": "s3cret"}).status_code == 200


def test_review_is_closed_on_vercel_without_a_password(client, monkeypatch):
    monkeypatch.delenv("ADMIN_TOKEN", raising=False)
    monkeypatch.setenv("VERCEL", "1")
    assert client.get("/review").status_code == 503


def test_review_is_open_in_local_development(client, monkeypatch):
    monkeypatch.delenv("ADMIN_TOKEN", raising=False)
    monkeypatch.delenv("VERCEL", raising=False)
    assert client.get("/review").status_code == 200


def test_visitor_limit_on_saving_fixes(client, monkeypatch):
    monkeypatch.setitem(limits.HOURLY_LIMITS, "submit", 2)
    body = {**PAGE, "fixes": [LABEL_FIX]}
    assert client.post("/fixes", json=body).status_code == 200
    assert client.post("/fixes", json=body).status_code == 200
    assert client.post("/fixes", json=body).status_code == 429
    # Reading fixes is never limited.
    assert client.get("/fixes", params=PAGE).status_code == 200


def test_daily_ai_cap(client, monkeypatch):
    monkeypatch.setenv("AI_DAILY_CAP", "1")
    provider = Fixed(AiLabel("Print", 0.9, "control"))
    client.app.state.provider = provider
    assert client.post("/label", json=request(css="a:nth-of-type(1)")).status_code == 200
    r = client.post("/label", json=request(css="a:nth-of-type(2)"))
    assert r.status_code == 429 and provider.calls == 1
    # Already-known elements still answer from the library, cap or not.
    assert client.post("/label", json=request(css="a:nth-of-type(1)")).json()["cached"] is True
    assert client.get("/ai").json()["calls_today"] == 1


def test_supabase_addresses_get_the_driver_name():
    assert normalise_url("postgres://u:p@h:6543/db") == "postgresql+psycopg://u:p@h:6543/db"
    assert normalise_url("postgresql://u:p@h/db") == "postgresql+psycopg://u:p@h/db"
    assert normalise_url("sqlite:///x.db") == "sqlite:///x.db"
