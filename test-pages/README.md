# Test pages

Pages we develop and demo on, so we don't depend on live government sites (which change or go down, and should not receive automated traffic).

| File | What it is |
| --- | --- |
| `results-form.html` | Fictional exam-results portal with the same mistakes as real ones: unlabelled fields, clickable `div`s, unnamed icon links, an image-only captcha |
| `floating-labels.html` | Copies the layout of the VTU results form (Dec 2026): field names drawn **on top of** the boxes ("floating labels"), a slot dropdown whose first option is the prompt, plus a second form with labels above closely stacked boxes and one box with no label at all. `scripts/label_check.py` checks every field's name on it |
| `tabbed-login.html` | Copies the student login of the National Scholarship Portal (Dec 2026): opens on the Aadhaar tab (labels above the boxes, a row of six one-digit OTP boxes); choosing OTR **replaces** the form after the page has loaded. `scripts/late_content_check.py` checks the OTR fields get named even when the library is slow |
| `form-patterns.html` | Many common government form layouts on one page: example values inside boxes with labels beside them (DigiLocker/CBSE results style: "123456", "DD/MM/YYYY"), a table form with a wide label column and ":" cells, labels above with a red "*", radios in a table, "From [box] To [box]", fields already labelled correctly (must not change), and fields with no label at all |
| `cbse-style.html` | Patterns from cbse.gov.in: A+/A/A- text-size links plus a second "A", quick links that start with a picture described as "image", and "New_img" badges |

Every element with a `data-expect` attribute must get exactly that name from Chrome with Chashma on (`""` = silent). `npm run check` builds the extension and runs every check on every page.
| `gov-portal.html` | Fictional department home page with patterns from parivahan.gov.in: A-/A/A+ controls, icon search button, header block, hidden skip link, no main area, service cards with duplicate arrow links, and elements only AI can name (print icon, menu icon, badge image, icon button next to a filled-in field) |

## Adding a real portal

1. Open the portal in Chrome and press **Ctrl + S** → *Webpage, Complete*.
2. Save it here as `portal-name.html` (for example `vtu-results-form.html`).
3. Open it and check it still looks right. Some pages need their scripts; if it breaks, note that below.
4. Never save a page that shows your own USN, name, marks or any personal details.

These copies are for our own testing only. Don't publish them.

## Saved portals

| File | Source | Saved on | Notes |
| --- | --- | --- | --- |
| | | | |

## Live portal results

| Portal page | Date | Chashma version | Before | After | Fixes | Fixes correct? | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| parivahan.gov.in (home) | 19 Dec 2026 | 0.2.0 | 51 | 39 | 9 | to check | |
| parivahan.gov.in (home) | 19 Dec 2026 | 0.2.1 | 51 | 34 | 10 | 6 of 10 | 4 arrow links wrongly named "Next"; fixed in 0.2.2 |
| parivahan.gov.in (home) | 19 Dec 2026 | 0.2.2 | 51 | 11 | 11 | to check | One "main area" fix clears ~25 "outside page sections" problems at once |
| parivahan.gov.in/content/screen-reader-access | 19 Dec 2026 | 0.2.0 | 19 | 12 | 4 | 3 of 4 named badly | A-/A/A+ read as symbols; fixed in 0.2.1 |
| parivahan.gov.in/content/screen-reader-access | 19 Dec 2026 | 0.2.1 | 19 | 4 | 7 | 7 of 7 | Left: logo/title block, marquee (moving text), footer heading jump |
