PAGE = {"pattern": "results.example.in/exam/index.php", "fingerprint": "cf31099a"}

LABEL_FIX = {
    "type": "label",
    "value": "Enter USN",
    "method": "layout-above",
    "locator": {"css": "form > div:nth-of-type(1) > input", "tag": "input", "attrs": {"name": "lns", "type": "text"}},
    "attrs": {"aria-label": "Enter USN"},
}
BUTTON_FIX = {
    "type": "fake-button",
    "value": "June/July-2025 Examination",
    "method": "pointer-cursor",
    "locator": {"css": "div.exam:nth-of-type(2)", "tag": "div", "text": "June/July-2025 Examination"},
    "attrs": {"role": "button", "tabindex": "0"},
    "keyboard": True,
}


def submit(client, fixes, page=PAGE):
    r = client.post("/fixes", json={**page, "fixes": fixes})
    assert r.status_code == 200, r.text
    return r.json()["ids"]


def test_unknown_page_has_no_fixes(client):
    r = client.get("/fixes", params=PAGE)
    assert r.json() == {"page_known": False, "fixes": [], "stale": 0}


def test_saved_fixes_are_served_back(client):
    ids = submit(client, [LABEL_FIX, BUTTON_FIX])
    fixes = client.get("/fixes", params=PAGE).json()["fixes"]
    assert [f["id"] for f in fixes] == ids
    assert fixes[1]["keyboard"] is True
    assert fixes[0]["attrs"] == {"aria-label": "Enter USN"}


def test_same_fix_twice_counts_a_sighting_not_a_duplicate(client):
    first = submit(client, [LABEL_FIX])
    r = client.post("/fixes", json={**PAGE, "fixes": [LABEL_FIX]}).json()
    assert r["ids"] == first and r["created"] == [False]
    fixes = client.get("/fixes", params=PAGE).json()["fixes"]
    assert len(fixes) == 1 and fixes[0]["sightings"] == 2


def test_new_layout_does_not_get_old_fixes(client):
    submit(client, [LABEL_FIX])
    r = client.get("/fixes", params={**PAGE, "fingerprint": "00000000"}).json()
    assert r["fixes"] == [] and r["stale"] == 1


def test_reported_fix_is_no_longer_served(client):
    [fix_id] = submit(client, [LABEL_FIX])
    assert client.post(f"/fixes/{fix_id}/report").json()["status"] == "reported"
    assert client.get("/fixes", params=PAGE).json()["fixes"] == []
    queue = client.get("/review").json()
    assert queue[0]["id"] == fix_id and queue[0]["pattern"] == PAGE["pattern"]


def test_review_verify_and_reject(client):
    a, b = submit(client, [LABEL_FIX, BUTTON_FIX])
    assert client.post(f"/review/{a}", json={"decision": "verify"}).json()["status"] == "verified"
    assert client.post(f"/review/{b}", json={"decision": "reject"}).json()["status"] == "rejected"
    served = client.get("/fixes", params=PAGE).json()["fixes"]
    assert [f["id"] for f in served] == [a]
    stats = client.get("/stats").json()
    assert stats["by_status"] == {"verified": 1, "rejected": 1}
    assert stats["by_source"] == {"rule": 2}


def test_unsafe_attributes_are_rejected(client):
    for attrs in ({"onclick": "alert(1)"}, {"role": "presentation"}, {"href": "https://evil.example"}, {"tabindex": "5"}, {}):
        r = client.post("/fixes", json={**PAGE, "fixes": [{**LABEL_FIX, "attrs": attrs}]})
        assert r.status_code == 422, attrs


def test_pattern_with_query_string_is_rejected(client):
    r = client.post("/fixes", json={"pattern": "x.in/form?token=abc", "fingerprint": "cf31099a", "fixes": []})
    assert r.status_code == 422


def test_typed_values_are_never_stored(client):
    fix = {**LABEL_FIX, "locator": {**LABEL_FIX["locator"], "attrs": {"name": "lns", "value": "1AB21CS001"}}}
    submit(client, [fix])
    stored = client.get("/fixes", params=PAGE).json()["fixes"][0]
    assert "value" not in stored["locator"]["attrs"]
