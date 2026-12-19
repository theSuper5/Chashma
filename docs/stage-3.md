# Stage 3: The shared fix library

**Goal:** fixes found on a page are saved on a server, so the next person who opens the same page gets them immediately. Users can report a wrong fix, and it stops being shared. Chashma still works fully when the server is off.

**Owners:** Member 3 (backend), Member 1 (extension side).

Nothing here is specific to one website: a page is identified only by its cleaned address and structure fingerprint (Stage 1), which any site has.

## 1. Run it

Terminal 1, the library (see `backend/README.md` for first-time setup):

```powershell
cd backend
.venv\Scripts\Activate.ps1
uvicorn app.main:app --reload
```

Terminal 2, the extension:

```powershell
cd extension
npm run build
```

Reload Chashma in `chrome://extensions`. Chrome may ask to allow access to `localhost`: that is the library.

## 2. What you should see

1. Open `test-pages/results-form.html`. Popup: *"Fix library: connected. 0 fixes reused, 13 new saved."*
2. Open it again in a new tab (or on another teammate's computer pointing at the same server). Popup: *"13 fixes reused, 0 new saved"*, and each fix says *"from library, suggested"*.
3. Click **Report wrong** next to a fix (or focus the element and press **Alt + Shift + R**). NVDA says *"Chashma: fix removed and reported"*. Reload: that fix is no longer served.
4. Stop the server and reload: *"Fix library: offline. Chashma is working on its own."* Everything else still works.

Check the library directly: http://localhost:8000/stats and http://localhost:8000/review.

## 3. How it works

```
open page -> settle -> identify (pattern + fingerprint)
          -> scan the original page            } at the same time
          -> ask the library for saved fixes   } (library gives up after 1.5 s)
          -> apply library fixes (locators must agree, attributes must be safe)
          -> run the rules for anything still missing
          -> re-scan, announce
          -> send new fixes to the library (and count reused ones as sightings)
```

| Part | File | Job |
| --- | --- | --- |
| Library calls | `src/content/library.ts` | Fetch, apply and submit fixes; report wrong ones |
| Network | `src/background/background.ts` | Does the actual HTTP calls (pages on https can't call http://localhost; the extension's worker can, via `host_permissions`) |
| Locators | `src/shared/locator.ts` | Records 5 ways to find an element; finds it again on a later visit |
| Safety | `src/shared/safeAttrs.ts` | The only attributes a shared fix may set (same list as the backend) |
| Server | `backend/app/*` | Stores pages and fixes; serves, counts, reports, reviews |

### Locators: finding the same element next time

Each saved fix carries five clues: CSS path, XPath, id, the element's own text, and stable attributes (name, type, class, role, title, placeholder, link and image addresses without query strings).

A fix is applied only if **at least two clues point at the same element**, and, when the element had an id, attributes or text, **at least one of those agrees**. CSS path and XPath both describe position, so they break together and can't be the only proof. If several elements share the same content (three identical arrow icons), the content clue only confirms the one the position points to.

### Fingerprint: redesigns

Fixes are stored per *pattern + fingerprint*. When a site changes its layout, the fingerprint changes and the old fixes are not served (the popup shows how many were "saved for an older layout"). The rules then work out fresh fixes for the new layout.

### Status of a fix

| Status | Meaning | Served? |
| --- | --- | --- |
| suggested | Found by a rule (or AI, Stage 4), not yet checked by a person | Yes |
| verified | A reviewer confirmed it | Yes |
| reported | A user said it is wrong | No, until reviewed |
| rejected | A reviewer said it is wrong | No |

Every time a visitor gets the same fix again, its **sightings** count goes up. The review queue shows reported fixes first, then the most-seen suggestions.

### Site fixed itself?

Before applying a saved fix, Chashma checks whether the website has since fixed the problem (a label added, a real button used). If so, the saved fix is skipped. The check depends on the type of fix: a clickable box with the text "A-" already has a name, but it is still not a button.

## 4. Security and privacy

- **Only safe attributes can be shared:** `aria-label`, `alt`, `role` (from a fixed list), `tabindex` (0 or -1), `aria-level` (1–6). The server rejects anything else, and the extension checks again before applying. A shared fix can never add `onclick`, `href`, `style` or scripts.
- **No personal data:** only the cleaned page pattern, the fingerprint, locators and the fix. Typed values are never sent; the server also drops a `value` attribute if one ever arrives. Link and image addresses lose their query strings.
- **No accounts:** reports are anonymous.
- **Labels become text:** a label fix made with `aria-labelledby` points at an id Chashma created on that visit, so it is shared as `aria-label` with the label's text instead.

## 5. Tests

- Backend: 9 tests (`python -m pytest` in `backend`).
- Extension: 19 unit tests (`npm test`).
- `scripts/e2e_library_check.py` (needs the server running): visitor A saves, visitor B reuses, B reports one fix, the library stops serving it. Results:

| Test page | Visitor A | Visitor B |
| --- | --- | --- |
| `results-form.html` | 13 fixes by rules, 13 saved | 13 of 13 from the library |
| `gov-portal.html` | 12 fixes by rules, 12 saved | 12 of 12 from the library |

- With the server stopped: same results as Stage 2.2, no delay.

## 6. Bugs found and fixed while building

- **Identical icons not found again.** Three arrow images with `alt="arrow"` made the content clue ambiguous, so the safety rule refused all three. Content that matches several elements now confirms the one the position points to.
- **Library fixes skipped on symbol buttons.** The "site fixed itself" check treated the visible "A-" as a name. It now depends on the fix type.
- **"New saved" counted re-sent fixes.** The server now says which fixes were really new.

## 7. Your turn

**Member 3:** run the backend, open `/docs`, and try each endpoint by hand. Then add a `GET /pages` endpoint listing pages with their fix counts (useful for the Stage 5 dashboard). Add a test for it.

**Member 1:** read `locator.ts` and explain to the team, in your own words, why two position clues alone are not enough.

## Known limitations

- The library runs on `localhost` only for now (`host_permissions`). For a shared server across the team or the public, it needs a real address with HTTPS and a matching permission. That is a deployment step for after Round 1.
- Anyone running the extension can submit fixes. Safety comes from the attribute whitelist and the review status; abuse protection (rate limits, signed clients) is future work.
- Fixes from the library are applied after the first scan, not before, so "problems found" always describes the original page.
