"""Abuse protection for the public fix library.

- A daily cap on AI calls (AI_DAILY_CAP, default 300), shared by everyone: protects the Gemini quota.
- Per-visitor hourly limits on saving fixes, asking the AI and reporting.
- An admin password (ADMIN_TOKEN) for the review endpoints, so strangers can't verify or reject fixes.
"""
from __future__ import annotations

import hashlib
import hmac
import os
from datetime import date, datetime, timedelta, timezone

from fastapi import HTTPException, Request
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from .models import Counter

# Requests per visitor per hour.
HOURLY_LIMITS = {"submit": 120, "label": 60, "report": 30}


def ai_daily_cap() -> int:
    try:
        return max(0, int(os.environ.get("AI_DAILY_CAP", "300")))
    except ValueError:
        return 300


def visitor_id(request: Request) -> str:
    """Salted hash of the visitor's network address. The salt changes daily, so ids can't be linked across days."""
    forwarded = request.headers.get("x-forwarded-for", "")
    ip = forwarded.split(",")[0].strip() if forwarded else (request.client.host if request.client else "unknown")
    salt = os.environ.get("IP_HASH_SALT", "chashma")
    today = date.today().isoformat()
    return hashlib.sha256(f"{salt}|{today}|{ip}".encode()).hexdigest()[:24]


def bump(session: Session, key: str, limit: int) -> bool:
    """Add one to a counter for today. Returns False (and doesn't count) if the limit is reached."""
    today = datetime.now(timezone.utc).date()
    row = session.get(Counter, (key, today))
    if row is None:
        # First use today: also clear counters from before yesterday so the table stays small.
        session.execute(delete(Counter).where(Counter.day < today - timedelta(days=1)))
        row = Counter(key=key, day=today, count=0)
        session.add(row)
    if row.count >= limit:
        return False
    row.count += 1
    session.flush()
    return True


def limit_visitor(session: Session, request: Request, action: str) -> None:
    hour = datetime.now(timezone.utc).hour
    if not bump(session, f"{action}:{visitor_id(request)}:{hour}", HOURLY_LIMITS[action]):
        session.rollback()
        raise HTTPException(429, f"too many {action} requests from this connection, try again later")


def ai_calls_today(session: Session) -> int:
    row = session.scalar(select(Counter).where(Counter.key == "ai-day", Counter.day == datetime.now(timezone.utc).date()))
    return row.count if row else 0


def take_ai_call(session: Session) -> None:
    if not bump(session, "ai-day", ai_daily_cap()):
        session.rollback()
        raise HTTPException(429, "the daily AI limit has been reached, try again tomorrow")


def require_admin(request: Request) -> None:
    """Review endpoints need the admin password, except in local development with no password set."""
    token = os.environ.get("ADMIN_TOKEN", "")
    if not token:
        if os.environ.get("VERCEL") or os.environ.get("REQUIRE_ADMIN_TOKEN"):
            raise HTTPException(503, "review is disabled: set ADMIN_TOKEN on the server")
        return  # local development
    given = request.headers.get("x-admin-token", "")
    if not hmac.compare_digest(given, token):
        raise HTTPException(401, "admin password required")
