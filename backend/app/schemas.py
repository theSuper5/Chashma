"""Request and response shapes, with strict validation.

Safety: the library must never become a way to inject code into pages. So a fix may
only carry a short list of accessibility attributes with safe values; anything else
(onclick, href, style, src...) is rejected here, and the extension checks again
before applying.
"""
import re
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator

FixType = Literal["label", "fake-button", "link-name", "decorative-image", "landmark", "heading", "image-alt"]
Source = Literal["rule", "ai", "human"]
Status = Literal["suggested", "verified", "reported", "rejected"]

ALLOWED_ROLES = {"button", "link", "main", "search", "banner", "navigation", "contentinfo", "heading", "img"}
ALLOWED_LOCATOR_ATTRS = {"name", "type", "class", "role", "title", "placeholder", "href", "alt", "src"}


def check_attrs(attrs: dict[str, str]) -> dict[str, str]:
    for key, value in attrs.items():
        if len(value) > 200:
            raise ValueError(f"{key} is too long")
        if key in ("aria-label", "alt"):
            continue
        if key == "role" and value in ALLOWED_ROLES:
            continue
        if key == "tabindex" and value in ("0", "-1"):
            continue
        if key == "aria-level" and re.fullmatch(r"[1-6]", value):
            continue
        raise ValueError(f"attribute not allowed: {key}={value!r}")
    if not attrs:
        raise ValueError("a fix must set at least one attribute")
    return attrs


class Locator(BaseModel):
    """Several independent ways to find the same element again."""

    css: str = Field(max_length=400)
    xpath: str | None = Field(default=None, max_length=400)
    id: str | None = Field(default=None, max_length=120)
    tag: str = Field(max_length=20)
    text: str | None = Field(default=None, max_length=120)  # the element's own visible text, if any
    attrs: dict[str, str] = Field(default_factory=dict)

    @field_validator("attrs")
    @classmethod
    def only_safe_attrs(cls, v: dict[str, str]) -> dict[str, str]:
        # Never store values the user typed: "value" is not in the allowed list.
        return {k: s[:200] for k, s in v.items() if k in ALLOWED_LOCATOR_ATTRS}


class FixIn(BaseModel):
    type: FixType
    value: str = Field(max_length=200)
    method: str = Field(max_length=40)
    source: Source = "rule"
    confidence: float = Field(default=1.0, ge=0, le=1)
    locator: Locator
    attrs: dict[str, str]
    keyboard: bool = False

    @field_validator("attrs")
    @classmethod
    def safe_attrs(cls, v: dict[str, str]) -> dict[str, str]:
        return check_attrs(v)


class PageRef(BaseModel):
    pattern: str = Field(min_length=1, max_length=300)
    fingerprint: str = Field(pattern=r"^[0-9a-f]{8}$")

    @field_validator("pattern")
    @classmethod
    def no_query(cls, v: str) -> str:
        if "?" in v or "#" in v:
            raise ValueError("pattern must not contain a query string or #hash")
        return v


class SubmitFixes(PageRef):
    fixes: list[FixIn] = Field(max_length=500)


class FixOut(BaseModel):
    id: int
    type: FixType
    value: str
    method: str
    source: Source
    status: Status
    confidence: float
    locator: Locator
    attrs: dict[str, str]
    keyboard: bool
    sightings: int
    reports: int


class LookupOut(BaseModel):
    page_known: bool
    fixes: list[FixOut]
    stale: int = 0  # fixes saved for an older layout of this page, not served


class SubmitOut(BaseModel):
    ids: list[int]  # same order as the submitted fixes
    created: list[bool]  # True if that fix was new to the library, False if it was seen before


class ReviewFixOut(FixOut):
    pattern: str
    fingerprint: str
    created_at: datetime
    last_seen: datetime


class ReviewDecision(BaseModel):
    decision: Literal["verify", "reject"]


# ---------- Stage 4: AI labelling ----------


class LabelContext(BaseModel):
    """A little information about the element, to help the AI. Never includes typed values."""

    tag: str = Field(max_length=20)
    role: str | None = Field(default=None, max_length=30)
    classes: str = Field(default="", max_length=200)
    nearby_text: str = Field(default="", max_length=200)
    href_path: str = Field(default="", max_length=200)  # link target without query string
    src_file: str = Field(default="", max_length=100)  # image file name without query string
    page_title: str = Field(default="", max_length=120)

    def as_text(self) -> str:
        lines = [f"element: {self.tag}" + (f" (role {self.role})" if self.role else "")]
        for label, value in (
            ("class names", self.classes),
            ("text near it", self.nearby_text),
            ("link goes to", self.href_path),
            ("image file", self.src_file),
            ("page title", self.page_title),
        ):
            if value:
                lines.append(f"{label}: {value}")
        return "\n".join(lines)


class LabelRequest(PageRef):
    type: Literal["link-name", "fake-button", "image-alt"]
    locator: Locator
    image: str = Field(max_length=400_000)  # base64 PNG of the cropped element
    context: LabelContext


class LabelOut(BaseModel):
    fix: FixOut | None  # None = no confident label; Chashma leaves the element alone
    cached: bool = False  # True = answered from the library, no AI call made
    reason: str | None = None
