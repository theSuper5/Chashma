# Chashma website (landing page)

A single static page: `index.html` + `styles.css` + `assets/`. No build step, no external libraries, nothing loaded from other sites.

## Preview locally

Double-click `index.html`, or serve the folder:

```powershell
cd website
python -m http.server 8080
```

Then open http://localhost:8080.

## Before it goes live

1. **Download button:** it points to `https://github.com/theSuper5/Chashma/releases/latest/download/chashma-extension.zip`. Create that release (see `docs/release.md`), or change the link.
2. **Demo video:** add a link or embed in the hero or results section once the video is ready.
3. **Numbers:** update the "Results so far" section with your latest real-portal results.
4. **Hosting:** any static host works (GitHub Pages, Netlify, Vercel, Cloudflare Pages). We will choose one together.

## Accessibility

The page itself must work with screen readers: skip link, landmarks, one `h1`, real headings, a table with headers, visible focus outlines, reduced-motion support, light text-on-dark avoided for body text. It scans with 0 axe-core violations; re-check after every edit.
