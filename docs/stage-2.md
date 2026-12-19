# Stage 2: Repair (rule-based, no AI)

**Goal:** Chashma now fixes the page so a screen reader gets the missing information, announces what it did, shows before/after numbers, and can undo everything with one shortcut.

**Owner:** Member 1 (extension core). Everyone should be able to run it.

## 1. Update and run

```bash
git pull
cd extension
npm install
npm run build
npm test           # should say 14 passed (18 from Stage 2.1)
```

Then click the reload icon on Chashma in `chrome://extensions` and refresh the page.

## 2. What you should see on `test-pages/results-form.html`

- Badge: **2** (problems left), was 13.
- NVDA announces: *"Chashma: 12 fixes applied."*
- Popup: Problems found 13 · Left after fixes 2 · Fixes applied 12, a list of each fix, and a **Turn fixes off** button.

> The test page changed slightly in this stage: the captcha is now an image (like real portals) and the logo links to `index.php` (like VTU). That is why "before" is now 13, not 14.

| Before (Stage 1) | After (Stage 2) |
| --- | --- |
| USN box: *"edit, blank"* | *"Enter USN, edit"* |
| Captcha box: *"edit, blank"* | *"Enter Captcha Code, edit"* |
| Exam list: skipped by Tab, not in links list | *"December-2025/January-2026 Examination, button"*, reachable by Tab, opens with Enter |
| Logo: *"link, graphic"* | *"Home, link"* |
| Captcha refresh: *"link"* | *"Refresh, link"* |
| No main area | NVDA's **D** key jumps to the form |

The two problems left are "content outside page sections" for the header and the left panel. We don't guess those yet.

## 3. The five repair rules

| Rule | File | What it does | How it decides |
| --- | --- | --- | --- |
| Field labels | `src/repair/labels.ts` | Points each unlabelled field at its visible label text with `aria-labelledby` | Nearest text to the left on the same line (≤ 220 px) or just above (≤ 48 px), within the same form |
| Clickable boxes | `src/repair/controls.ts` | Adds `role="button"`, `tabindex="0"` and Enter/Space activation | Uses Stage 1's fake-button check; skips boxes with no text (left for AI) |
| Icon links | `src/repair/names.ts` | Adds `aria-label` to links/buttons with no name | 1) link target (`index.php` → Home, `admit_card.pdf` → "Admit card (PDF)"), 2) class names (`fa-refresh` → Refresh), 3) image file name (`print.png` → Print). No clue → left for AI |
| Decorative images | `src/repair/names.ts` | Sets `alt=""` on images inside a named control | Image has no alt, or a generic alt like "arrow" or "icon" |
| Main area | `src/repair/landmarks.ts` | Adds `role="main"` | Only if the page has no main area and exactly one form; marks the form's container |

Supporting files:

- `src/repair/applier.ts`: **the only code that changes the page.** Records the original value of every attribute it sets, so fixes can be switched off and on.
- `src/repair/announce.ts`: a hidden "live region" whose text NVDA reads out automatically.
- `src/repair/clues.ts`: pure text helpers (clean label text, icon words, file names). Unit-tested.
- `src/shared/a11y.ts`: decides whether an element already has a name a screen reader can read.

## 4. Safety rules (say these to judges)

- Chashma only **adds attributes** (`aria-labelledby`, `aria-label`, `role`, `tabindex`, `alt`) and one keyboard listener on repaired boxes.
- It **never** changes text, links or form values, never submits a form, never clicks anything by itself. Enter on a repaired box triggers the same click a mouse user would make.
- It never overrides an existing role or name. If the page already says something, Chashma stays quiet.
- **Alt + Shift + U** (or the popup button) switches every fix off and restores the original page; press again to switch back on.

## 5. Check with NVDA (Member 5 records the "after" audio)

1. Screen curtain on (**NVDA + Ctrl + Esc**), open the test page.
2. Listen for *"Chashma: 12 fixes applied."*
3. **Tab** through: Home link → three exam buttons → *"Enter USN, edit"* → *"Enter Captcha Code, edit"* → Refresh → Submit → Cancel.
4. On an exam button press **Enter**: the results heading changes.
5. Press **D**: NVDA jumps to the main area.
6. Press **Alt + Shift + U**: *"Chashma fixes off"*. Tab again and hear the old *"edit, blank"*. Press again to restore.

Record steps 3 and 6 for the demo: same page, before and after.

## 6. Your turn

**Member 1:** once your fake-heading check works, add a sixth repair rule in `src/repair/headings.ts`: give each fake heading `role="heading"` and an `aria-level` (biggest text = 1, next size = 2, and so on). Call it in `src/repair/index.ts`. Then NVDA's **H** key will reach them.

**Member 4:** save one real portal into `test-pages/` (see its README), open it with Chashma, and record before/after/fixes from the popup in the table in `test-pages/README.md`. Note any wrong labels: those become rule improvements.

## Known limitations

- Label matching is by position only. A form with labels far from their boxes, or two labels near one box, may be matched wrongly. Real-portal testing will show this.
- Boxes, icons and images with no text or clue are not fixed yet: that is Stage 4 (AI).
- New content added after loading is repaired, but not re-scanned, so the badge count does not update for it.
- Fixes are not saved or shared yet: every page load works them out again. That is Stage 3 (backend).
