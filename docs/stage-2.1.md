# Stage 2.1: Fixes from the first real-portal test (Parivahan)

**Why this stage exists:** we tested Stage 2 on parivahan.gov.in (19 Dec 2026). It worked, but showed one regression and two gaps. This stage fixes them.

## What we found on Parivahan

| Finding | Cause | Fix in 2.1 |
| --- | --- | --- |
| "A-", "A", "A+" text-size controls read as *"A minus, button"* | They had good `title` tooltips ("Font Size Decrease"), but once Rule 2 made them buttons, screen readers named them from their visible text | Rule 2 now uses the `title` when the visible text is just a symbol or a letter or two; with no title, it recognises the A-/A/A+ pattern |
| Empty link `#main-content` with no name | A hidden "skip to main content" link; Rule 3 skipped hidden elements and found no clue | New rule: empty in-page links to `#main`, `#content`, `#main-content` etc. are named *"Skip to main content"*, even when hidden |
| 10 × "content outside page sections" | The header bar and search box were in no landmark | New rules: mark the search form as **search**, and the header block as **banner** |

## The new rules

| Rule | File | Decides by | Sets |
| --- | --- | --- | --- |
| Symbol buttons named from title | `src/repair/controls.ts` | Visible text ≤ 2 characters, or no word of 3+ letters, and a `title` exists | `aria-label` = title |
| GIGW text-size pattern | `src/repair/clues.ts` → `textSizeLabel()` | Text is exactly "A-", "A", or "A+" and there is no title | "Decrease / Normal / Increase text size" |
| Skip links | `src/repair/names.ts` → `repairSkipLinks()` | Empty link whose `href` is `#main`, `#main-content`, `#content`, `#primary`… | `aria-label="Skip to main content"` |
| Search area | `src/repair/landmarks.ts` → `repairSearchLandmark()` | A form with 1–2 fields, one of them named/placeholdered like search (`search`, `keys`, `q`) | `role="search"` |
| Banner | `src/repair/landmarks.ts` → `repairBannerLandmark()` | No banner yet; outermost element whose id/class contains "header", "masthead" or "top-bar", within 200 px of the top, not inside main/nav/footer/form, not containing main | `role="banner"` |

Also changed: Rule 5 (main area) now ignores a header search box when counting forms, so "exactly one form" still works on pages with a search box.

**Deliberately not fixed:** heading levels that skip (h1 → h3). Changing levels on a guess could mislead more than help.

## New test page: `test-pages/gov-portal.html`

A fictional department home page with Parivahan's header patterns: A-/A/A+ with and without titles, an icon-only search button, a "headertop" block, an empty hidden skip link, and a footer h3.

## Results

| Page | Before | After | Fixes |
| --- | --- | --- | --- |
| `results-form.html` | 13 | **1** (was 2 in Stage 2) | 13 |
| `gov-portal.html` | 12 | **2** | 10 |

The 2 left on `gov-portal.html` are the footer heading jump (left alone on purpose) and the logo row. On `results-form.html` the header is now the banner; the left panel is the one remaining.

Tests: 18 unit tests (4 new: symbolic text, text-size names, skip targets, Kannada words with vowel signs). Run the browser test on the new page with:

```bash
PAGE=gov-portal.html python scripts/e2e_check.py
```

(On Windows PowerShell: `$env:PAGE="gov-portal.html"; python scripts/e2e_check.py`)

## Check on Parivahan again

1. Rebuild (`npm run build`), reload Chashma, open parivahan.gov.in.
2. Tab to the text-size controls: expect *"Font Size Decrease, button"*, not *"A minus"*.
3. Popup: the banner and search fixes should appear, and "content outside page sections" should drop.
4. Record the new numbers in `test-pages/README.md`.

## Bug found while building

`isSymbolicText` first treated Kannada "ಹೆಸರು" as a symbol, because Kannada vowel signs are not "letters" in Unicode but "marks". The rule now counts both letters and marks. A unit test keeps it fixed.
