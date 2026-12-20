"""Stage 4: AI labelling endpoint, with fake AI providers (no network, no key)."""
import base64
import struct
import zlib

import pytest

from app.ai import AiLabel, parse_answer
from app.schemas import check_attrs

PAGE = {"pattern": "portal.example.in/home", "fingerprint": "8a447c33"}


def tiny_png() -> str:
    """A valid 1x1 PNG, base64-encoded."""
    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)
    raw = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", 1, 1, 8, 2, 0, 0, 0))
    raw += chunk(b"IDAT", zlib.compress(b"\x00\xff\xff\xff")) + chunk(b"IEND", b"")
    return base64.b64encode(raw).decode()


def request(fix_type="link-name", classes="icon-x", tag="a", css="header > a:nth-of-type(3)"):
    return {
        **PAGE,
        "type": fix_type,
        "locator": {"css": css, "tag": tag, "attrs": {"class": classes}},
        "image": tiny_png(),
        "context": {"tag": tag, "classes": classes, "page_title": "Home"},
    }


class Fixed:
    """Fake provider that always gives the same answer and counts calls."""
    name = "fake"

    def __init__(self, answer: AiLabel):
        self.answer = answer
        self.calls = 0

    def label(self, image, context):
        self.calls += 1
        return self.answer


def use(client, answer: AiLabel) -> Fixed:
    provider = Fixed(answer)
    client.app.state.provider = provider
    return provider


def test_ai_status_reports_mock(client):
    assert client.get("/ai").json() == {"enabled": True, "provider": "mock", "calls_today": 0, "daily_cap": 300}


def test_confident_label_is_saved_and_reused_without_a_second_ai_call(client):
    provider = use(client, AiLabel("Print", 0.9, "control"))
    first = client.post("/label", json=request()).json()
    assert first["fix"]["attrs"] == {"aria-label": "Print (suggested)"}
    assert first["fix"]["source"] == "ai" and first["cached"] is False
    second = client.post("/label", json=request()).json()
    assert second["cached"] is True and provider.calls == 1
    # And the next visitor gets it from the normal lookup.
    served = client.get("/fixes", params=PAGE).json()["fixes"]
    assert served[0]["value"] == "Print (suggested)"


def test_medium_confidence_says_possibly(client):
    use(client, AiLabel("Print", 0.55, "control"))
    fix = client.post("/label", json=request()).json()["fix"]
    assert fix["value"] == "possibly Print"


def test_low_confidence_leaves_element_alone(client):
    use(client, AiLabel("Print", 0.2, "control"))
    r = client.post("/label", json=request()).json()
    assert r["fix"] is None and "not confident" in r["reason"]


def test_fake_button_gets_role_and_keyboard(client):
    use(client, AiLabel("Open menu", 0.8, "control"))
    fix = client.post("/label", json=request("fake-button", tag="div")).json()["fix"]
    assert fix["attrs"] == {"role": "button", "tabindex": "0", "aria-label": "Open menu (suggested)"}
    assert fix["keyboard"] is True


def test_decorative_image_gets_empty_alt_but_controls_never_do(client):
    use(client, AiLabel("", 0.9, "decorative"))
    img = client.post("/label", json=request("image-alt", tag="img", css="img:nth-of-type(1)")).json()["fix"]
    assert img["attrs"] == {"alt": ""}
    link = client.post("/label", json=request("link-name", css="a:nth-of-type(9)")).json()
    assert link["fix"] is None


def test_reported_ai_fix_is_not_asked_again(client):
    provider = use(client, AiLabel("Print", 0.9, "control"))
    fix_id = client.post("/label", json=request()).json()["fix"]["id"]
    client.post(f"/fixes/{fix_id}/report")
    r = client.post("/label", json=request()).json()
    assert r["fix"] is None and r["reason"] == "previously reported" and provider.calls == 1


def test_ai_off_answers_503(client):
    client.app.state.provider = None
    assert client.post("/label", json=request()).status_code == 503


def test_bad_image_is_rejected(client):
    use(client, AiLabel("Print", 0.9, "control"))
    body = request()
    body["image"] = base64.b64encode(b"not a png").decode()
    assert client.post("/label", json=body).status_code == 422


def test_ai_errors_become_502(client):
    class Broken:
        name = "broken"

        def label(self, image, context):
            raise RuntimeError("quota exceeded")

    client.app.state.provider = Broken()
    assert client.post("/label", json=request()).status_code == 502


def test_answers_are_parsed_robustly():
    a = parse_answer('```json\n{"label": " Download admit card. ", "confidence": 0.82, "kind": "control"}\n```')
    assert (a.label, a.confidence, a.kind) == ("Download admit card", 0.82, "control")
    b = parse_answer('{"label": "x", "confidence": "high", "kind": "weird"}')
    assert b.confidence == 0.0 and b.kind == "unknown"
    with pytest.raises(ValueError):
        parse_answer("I think it is a print button")


def test_generated_attributes_are_always_safe():
    from app.main import attrs_for

    for kind in ("control", "image", "decorative", "unknown"):
        for fix_type in ("link-name", "fake-button", "image-alt"):
            result = attrs_for(fix_type, AiLabel('Print <script>', 0.9, kind))
            if result:
                check_attrs(result[0])  # raises if anything unsafe
