# Chashma

**Spectacles for your screen reader.** Chashma is a browser extension that finds and repairs accessibility problems on web pages, so blind and low-vision people can use government, exam and banking portals without handing their Aadhaar, bank details or passwords to a sighted helper.

Built by team **theSuper5** for INCEPTRIX 3.0.

## How it works (full plan)

1. Wait for the page to settle
2. Identify the page (privacy-safe URL pattern + structure fingerprint)
3. Apply known fixes from the shared fix library *(Stage 3)*
4. Detect issues with axe-core and our own checks
5. Rule-based repairs, no AI *(Stage 2)*
6. AI labelling for leftovers, with privacy masking *(Stage 4)*
7. Announce the result to the screen reader *(Stage 2)*

Department reports, the review dashboard and the PDF/OCR feature come in Stage 5 and later.

## Current status: Stage 1 (detect only)

The extension scans every page you open and lists the problems it finds. **It does not change pages yet.** See [docs/stage-1.md](docs/stage-1.md).

## Repository layout

```
extension/    Chrome extension (TypeScript, Manifest V3)
backend/      FastAPI + PostgreSQL (Stage 3)
dashboard/    Review dashboard (Stage 5)
test-pages/   Pages we test on, including deliberately broken ones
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

Details, including how to test with NVDA, are in [docs/stage-1.md](docs/stage-1.md).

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
- Later stages: pdf.js, Tesseract OCR, FastAPI, PostgreSQL

## Use of AI tools

In line with the INCEPTRIX guidelines on responsible AI use: the initial project structure and Stage 1 code were drafted with the help of an AI assistant (Claude). Each team member owns one module, reviews and modifies it, tests it on real portals, and documents it in `docs/`. Further AI-assisted work (for example GitHub Copilot) is noted in each stage's doc.
