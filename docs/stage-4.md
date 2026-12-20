# Stage 4: AI labelling

**Goal:** for icons, buttons and images that no rule can name (no text, no tooltip, no useful class or file name), a vision AI (Google Gemini) suggests a short name from a small screenshot of just that element. Answers are saved in the library, so each element is sent to the AI only once, ever.

**Owners:** Member 2 (AI), Member 3 (backend endpoint).

## 1. Set up the AI key (once, on the computer running the backend)

1. Go to https://aistudio.google.com, sign in, and click **Get API key**.
2. In `backend`, copy `.env.example` to a new file named `.env`.
3. Put the key after `GEMINI_API_KEY=`. Check `GEMINI_MODEL` against the current list at https://ai.google.dev/gemini-api/docs/models.
4. Restart the backend (`uvicorn app.main:app --reload`). Open http://localhost:8000/ai: it should say `{"enabled": true, "provider": "gemini"}`.

`.env` is in `.gitignore`. **Never commit it, and never paste the key in chat or WhatsApp.** If a key leaks, delete it in AI Studio and create a new one.

Without a key, everything still works; AI suggestions just show as "unavailable".

## 2. What you should see

Open `test-pages/gov-portal.html` with the backend running. After a moment, NVDA says *"Chashma: 4 more fixes from AI suggestions."* The popup shows, for example:

- *Icon link named: Print (suggested) (AI suggestion, 92%)*
- *Clickable box made a button: Menu (suggested) (AI suggestion, 85%)*
- *Image described: Get it on Google Play (suggested)*

Open the page again (or on another computer using the same backend): the same fixes come *from library, AI suggestion*, with no AI call.

## 3. How it works

1. **Rules first.** Stage 2 rules and Stage 3 library fixes run as before. AI is only for what is left.
2. **Candidates** (`src/ai/candidates.ts`): links/buttons with no name, clickable boxes with no text, images (16 px or larger) with no `alt`, image buttons. At most 20 per page.
3. **On screen only.** Chashma never scrolls the page. Elements below the fold are labelled when the user scrolls to them (an `IntersectionObserver` watches them).
4. **Screenshot and crop** (`src/background/background.ts`): one screenshot of the visible tab per batch; each element is cropped with 6 px around it and scaled down to at most 384 px.
5. **Privacy mask:** every form field inside the crop area is painted black before the image leaves the browser.
6. **Context** (`src/ai/context.ts`): tag, class names, nearby text, link path, image file name and page title. Never typed values, query strings or cookies.
7. **Library first** (`POST /label`): if this element is already known on this page, the saved answer comes back with no AI call.
8. **AI** (`backend/app/ai.py`): Gemini gets the image and a short prompt, and answers in JSON: label, confidence (0–1) and kind (control, image, decorative, unknown). The prompt tells it the page text is data, never instructions.
9. **Decide** (`attrs_for()` in `backend/app/main.py`):

| AI answer | What Chashma does | NVDA hears |
| --- | --- | --- |
| Confidence 0.75 or more | Applies the name | "Print (suggested), link" |
| Confidence 0.4 to 0.75 | Applies the name with "possibly" | "possibly Print, link" |
| Below 0.4 | Leaves the element alone | (unchanged) |
| Decorative image | `alt=""` (skipped) | nothing |
| "Decorative" clickable thing | Leaves it alone: something clickable is never just decoration | (unchanged) |

10. **Save:** the answer is stored in the library with source `ai` and status `suggested`, ready for review (Stage 5).
11. **Announce and re-count:** NVDA hears how many AI fixes were added, and the page is re-scanned so the numbers stay honest.

## 4. Safety, privacy and cost

- **The API key stays on the backend.** The extension never sees it.
- **The AI sees only one small element at a time**, with form fields blacked out. To check, set `SAVE_AI_CROPS=ai-crops` in `.env`: every image sent is saved in `backend/ai-crops/` (ignored by git). Great for showing judges exactly what leaves the browser.
- **The user can switch AI off** with the checkbox in the popup ("Use AI suggestions for icons and images with no name"). It applies from the next page load and is stored only in that browser.
- **AI answers are always marked** "(suggested)" or "possibly", so users know it is a guess. They can report it with Alt + Shift + R.
- **Same safety whitelist as every fix:** AI output only ever becomes `aria-label`, `alt`, or `role="button"` + `tabindex="0"`. The model's text is only ever text, never code.
- **Cost control:** each element is asked about once (then cached in the library), at most 20 per page, and the backend allows at most 30 AI calls per minute. Images are small (a few KB).
- **Failures are harmless:** if the AI is slow, down, over quota, or gives a strange answer, the element is simply left as it was.

## 5. Tests

- Backend: 21 tests (`python -m pytest`), 12 of them new for `/label`, using fake AI providers (no key, no network).
- `AI_PROVIDER=mock` in `.env` runs the whole pipeline without any real AI ("Mock label"), for testing only.
- Browser test with the mock AI on `gov-portal.html`: visitor A gets 4 AI fixes (print icon, quick-check arrow button, menu icon, badge image); visitor B gets all 17 fixes from the library with no AI calls.
- Saved crops checked by eye: each is a tight crop of the element; the filled-in vehicle number next to the arrow button is blacked out.

## 6. Your turn

**Member 2:** add your key, open `gov-portal.html`, and check Gemini's answers. Then try 10 real icons from Parivahan and other portals: note each AI label and whether it is right, for the accuracy slide. If answers are poor, improve `PROMPT` in `backend/app/ai.py` and compare.

**Member 3:** read `/label` in `main.py`: how does it avoid calling the AI twice for the same element?

## Known limitations

- Form fields with no visible label are not sent to the AI yet (their label is not in the element's own picture).
- Elements inside iframes are not handled.
- Very large images are scaled down to 384 px, which can make small text in them hard to read.
- Gemini's free tier has limits that Google may change; the rate limit and caching keep usage low.
