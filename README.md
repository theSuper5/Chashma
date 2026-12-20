# Chashma

**Spectacles for your screen reader.** Chashma is a browser extension that finds and repairs accessibility problems on web pages, so blind and low-vision people can use government, exam and banking portals without handing their Aadhaar, bank details or passwords to a sighted helper.

Built by team **theSuper5** for INCEPTRIX 3.0.

## How it works (full plan)

1. Wait for the page to settle
2. Identify the page (privacy-safe URL pattern + structure fingerprint)
3. Apply known fixes from the shared fix library
4. Detect issues with axe-core and our own checks
5. Rule-based repairs, no AI
6. AI labelling for leftovers, with privacy masking
7. Announce the result to the screen reader

Department reports, the review dashboard and the PDF/OCR feature come in Stage 5 and later.

## Current status: Stage 4 (detect + rule-based repair + shared fix library + AI labelling)

The extension scans every page, repairs what it can with clear rules (field labels, clickable boxes, icon links, skip links, decorative images, main/search/banner areas), announces the fixes to the screen reader, and shows before/after numbers. **Alt + Shift + U** switches all fixes off and on; **Alt + Shift + R** reports a wrong fix. Fixes are saved in a shared library (FastAPI backend) and reused by the next visitor; without the backend, Chashma works on its own. Icons and images no rule can name get a suggested name from Google Gemini, via the backend; each element is asked about once, with form fields blacked out.

- [docs/stage-1.md](docs/stage-1.md): detection
- [docs/stage-2.md](docs/stage-2.md): repairs
- [docs/stage-2.1.md](docs/stage-2.1.md): fixes after the first real-portal test (Parivahan)
- [docs/stage-2.2.md](docs/stage-2.2.md): fixes after the Parivahan home page test
- [docs/stage-3.md](docs/stage-3.md): the shared fix library
- [docs/stage-4.md](docs/stage-4.md): AI labelling
- [docs/deploy.md](docs/deploy.md): making Chashma live (Vercel + Supabase)
- [docs/release.md](docs/release.md): packaging the extension for download
- [website/README.md](website/README.md): the landing page
- [backend/README.md](backend/README.md): running the backend

## Repository layout

```
extension/    Chrome extension (TypeScript, Manifest V3)
backend/      FastAPI fix library (SQLite by default, PostgreSQL optional)
dashboard/    Review dashboard (Stage 5)
test-pages/   Pages we test on, including deliberately broken ones
website/      Landing page (static HTML/CSS)
docs/         How each stage works, metrics, slides
```

## Quick start

Requirements: [Node.js 20+](https://nodejs.org) and Google Chrome.

```bash
cd extension
npm install
npm run build
```

Then in Chrome:

1. Open `chrome://extensions`
2. Turn on **Developer mode** (top right)
3. Click **Load unpacked** and choose the `extension/dist` folder
4. Open a page and click the Chashma icon (pin it from the puzzle-piece menu)

Optional, for the shared fix library: start the backend as described in [backend/README.md](backend/README.md). Without it, Chashma still works on its own.

Details, including how to test with NVDA, are in the `docs/` folder.

## Team

| Member | Owns |
| --- | --- |
| 1 | Extension core: page watching, fingerprinting, applying fixes, rule-based repairs |
| 2 | AI labelling and OCR |
| 3 | Backend and fix library |
| 4 | Review dashboard, report generator, automated tests |
| 5 | User research, NVDA testing, metrics, pitch |

## Credits

- [axe-core](https://github.com/dequelabs/axe-core) by Deque Systems (MPL-2.0): accessibility rule engine
- [esbuild](https://esbuild.github.io), [TypeScript](https://www.typescriptlang.org), [Vitest](https://vitest.dev), [Playwright](https://playwright.dev): build and test tools
- [fflate](https://github.com/101arrowz/fflate): packaging the release zip
- [FastAPI](https://fastapi.tiangolo.com), [SQLAlchemy](https://www.sqlalchemy.org), [Pydantic](https://docs.pydantic.dev), [Uvicorn](https://www.uvicorn.org): backend
- [Google Gemini API](https://ai.google.dev): AI labelling
- Later stages: pdf.js, Tesseract OCR

## Use of AI tools

In line with the INCEPTRIX guidelines on responsible AI use: the initial project structure and the Stage 1 to 4 code were drafted with the help of an AI assistant (Claude). Each team member owns one module, reviews and modifies it, tests it on real portals, and documents it in `docs/`. Further AI-assisted work (for example GitHub Copilot) is noted in each stage's doc.

## Licence

See [LICENSE](LICENSE).
