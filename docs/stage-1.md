# Stage 1: Detect

**Goal:** the extension scans every page, finds the accessibility problems screen reader users hit, and shows them in a popup. It does not change pages yet.

**Owner:** Member 1 (extension core). Everyone should be able to run it.

## 1. Run it

```bash
cd extension
npm install        # first time only
npm run build      # creates extension/dist
npm test           # unit tests, should say 6 passed
```

Load it in Chrome:

1. Go to `chrome://extensions` and turn on **Developer mode**.
2. **Load unpacked** → choose `extension/dist`.
3. To test the saved pages in `test-pages/`, also click **Details** on Chashma and turn on **Allow access to file URLs**. Or serve them: `cd test-pages && python -m http.server 8000`, then open `http://localhost:8000/results-form.html`.

While coding, run `npm run watch` so every save rebuilds, then click the reload icon on the Chashma card in `chrome://extensions` and refresh the page.

## 2. What you should see

> Numbers below are from Stage 1. In Stage 2 the test page was adjusted (image captcha, logo links to `index.php`), so the scan now finds 13 problems before repairs. See [stage-2.md](stage-2.md).

On `test-pages/results-form.html` the badge on the Chashma icon shows **14**, and the popup lists:

| Problem | Rule | Count |
| --- | --- | --- |
| Form fields with no label (USN, captcha) | `label` | 2 |
| Logo image with no description | `image-alt` | 1 |
| Clickable exam list that isn't real links | `fake-button` (ours) | 3 |
| Links with no name (logo, captcha refresh) | `link-name` | 2 |
| Content outside page sections | `region` | 6 |

Developer view: press F12 → Console → open the `[Chashma] 14 issues…` group for a table with selectors.

## 3. How the code works

| File | Job |
| --- | --- |
| `src/content/content.ts` | Runs in every page. Calls the steps below in order and sends the report to the background worker |
| `src/content/settle.ts` | Waits until the page has stopped changing for 500 ms (max 5 s), using a `MutationObserver` |
| `src/content/identify.ts` | `cleanUrl()` strips query strings and replaces ids with `{id}`; `fingerprint()` hashes the page skeleton (tag counts + form field order), ignoring text |
| `src/content/detect.ts` | Runs axe-core with only the 16 rules that matter to screen reader users |
| `src/content/customChecks.ts` | Our own check: clickable `div`s/`span`s that aren't real buttons or links |
| `src/background/background.ts` | Stores each tab's report and sets the badge count |
| `src/popup/*` | The popup. Built with real headings, lists and a status line so it is itself screen-reader friendly |
| `src/shared/selector.ts` | Builds a CSS selector for an element |
| `tests/identify.test.ts` | Unit tests for URL cleaning and hashing |
| `scripts/e2e_check.py` | Optional automated check: loads the extension in Chromium and prints the issues |

### Why these choices (be ready to explain these to judges)

- **Why wait for the page to settle?** Many portals build menus and forms with JavaScript after the page loads. Scanning too early misses them.
- **Why clean the URL?** So one set of fixes serves every user of the same page, and no tokens or personal ids are ever stored or sent.
- **Why fingerprint structure, not text?** Notices and dates change daily; that isn't a redesign. Field counts and order changing is.
- **Why only 16 axe rules?** Speed, and focus on problems Chashma can actually repair for screen reader users. Colour contrast, for example, matters for low-vision users but isn't something we repair.
- **Why our own fake-button check?** axe-core doesn't flag a `div` with a click handler, but Tab skips it and NVDA doesn't list it as a link. This is exactly the VTU exam list problem.
- **How does the fake-button check avoid duplicates?** `cursor: pointer` is inherited, so every child of a clickable `div` looks clickable too. We only report the outermost one.

## 4. Check with NVDA

1. Open `test-pages/results-form.html` with NVDA running and the screen curtain on (**NVDA + Ctrl + Esc**).
2. Press **Tab**: it skips the exam list and reaches the USN box as *"edit, blank"*.
3. Press **Insert + F7**: the exam list isn't in the links list.

Stage 2 will fix exactly these. Record this "before" audio now for the demo.

## 5. Your turn (Member 1): add a "fake heading" check

Add `findFakeHeadings()` in `src/content/customChecks.ts` and call it in `content.ts`.

A fake heading is text that **looks** like a heading but isn't one, so pressing **H** in NVDA skips it. In the test page, "Result notifications" is one.

Hints:

1. Look at elements with direct text that aren't `h1`–`h6` and have no `role="heading"`.
2. Use `getComputedStyle(el)`: `fontWeight` of 600 or more, and `fontSize` noticeably bigger than the body text (for example at least 1.1 times `getComputedStyle(document.body).fontSize`).
3. Keep it short: real headings are rarely more than about 80 characters.
4. Skip text inside links, buttons and form fields.
5. Report it with `ruleId: "fake-heading"`, `impact: "moderate"`.

Test it on `results-form.html` (should find the page title and the two panel titles), then on one saved real portal. Note in this file what you changed and what you learned.

## What comes next (Stage 2)

Rule-based repairs: link labels to fields by page layout, turn fake buttons into real keyboard-reachable buttons, add page sections, and announce *"N fixes applied"* to the screen reader.
