"""Database tables.

Page: one row per (page pattern, structure fingerprint). A redesign gives a new
      fingerprint, so fixes saved for the old layout are simply not served any more.
Fix:  one repair on one element of that page, with several locators to find the
      element again, the attributes to set, and its review status.
"""
from datetime import datetime, timezone

from datetime import date

from sqlalchemy import JSON, Date, DateTime, Float, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base


def now() -> datetime:
    return datetime.now(timezone.utc)


class Page(Base):
    __tablename__ = "pages"
    __table_args__ = (UniqueConstraint("pattern", "fingerprint"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    pattern: Mapped[str] = mapped_column(String(300), index=True)  # cleaned URL, e.g. site.in/student/{id}/form
    fingerprint: Mapped[str] = mapped_column(String(16))
    first_seen: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    last_seen: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    visits: Mapped[int] = mapped_column(Integer, default=1)

    fixes: Mapped[list["Fix"]] = relationship(back_populates="page", cascade="all, delete-orphan")


class Fix(Base):
    __tablename__ = "fixes"
    __table_args__ = (UniqueConstraint("page_id", "fix_type", "locator_key"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    page_id: Mapped[int] = mapped_column(ForeignKey("pages.id"), index=True)
    fix_type: Mapped[str] = mapped_column(String(32))  # label, fake-button, link-name, ...
    locator_key: Mapped[str] = mapped_column(String(400))  # stable key used to spot duplicates
    locator: Mapped[dict] = mapped_column(JSON)  # several ways to find the element
    attrs: Mapped[dict] = mapped_column(JSON)  # attributes to set, e.g. {"aria-label": "Enter USN"}
    keyboard: Mapped[int] = mapped_column(Integer, default=0)  # 1 = add Enter/Space activation
    value: Mapped[str] = mapped_column(String(200))  # what the screen reader will hear
    method: Mapped[str] = mapped_column(String(40))  # which rule found it
    source: Mapped[str] = mapped_column(String(16), default="rule")  # rule | ai | human
    status: Mapped[str] = mapped_column(String(16), default="suggested")  # suggested | verified | reported | rejected
    confidence: Mapped[float] = mapped_column(Float, default=1.0)
    sightings: Mapped[int] = mapped_column(Integer, default=1)  # how many visits produced the same fix
    reports: Mapped[int] = mapped_column(Integer, default=0)  # "wrong fix" reports
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    last_seen: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)

    page: Mapped[Page] = relationship(back_populates="fixes")


class Counter(Base):
    """Usage counters for rate limits and the daily AI cap.

    Kept in the database (not in memory) because on a serverless host each request can run on
    a different machine. Visitors are identified only by a salted hash of their network address,
    which changes every day; the address itself is never stored.
    """

    __tablename__ = "counters"

    key: Mapped[str] = mapped_column(String(120), primary_key=True)  # e.g. "ai-day" or "label:<hash>:13"
    day: Mapped[date] = mapped_column(Date, primary_key=True)
    count: Mapped[int] = mapped_column(Integer, default=0)
