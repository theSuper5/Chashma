# Packaging the extension for download

Until Chashma is on the Chrome Web Store, users install a zip in developer mode. The landing page's download button expects a GitHub Release asset named `chashma-extension.zip` containing a folder named `chashma-extension`.

## Make the zip

1. Put the live addresses in `extension/release.config.json` (see `docs/deploy.md`, step 4).
2. Run:

```powershell
cd C:\dev\chashma\Chashma\extension
npm run package
```

This builds with the live addresses and writes `release\chashma-extension.zip` (source maps left out). It refuses to run until `libraryUrl` is a live `https://` address. The `release` folder is ignored by git.

## Publish it

1. On GitHub: the Chashma repo → **Releases** → **Draft a new release**.
2. Tag: `v0.5.0` (match `manifest.json`). Title: `Chashma 0.5.0`.
3. Drag in `release\chashma-extension.zip`, then **Publish release**.

The link `.../releases/latest/download/chashma-extension.zip` now downloads it. Note: if the repository is private, visitors cannot download release files; it must be public for this to work.

## The fix library address

`npm run build` (development) uses `http://localhost:8000`. `npm run package` (release) uses `libraryUrl` from `release.config.json`, so downloaded copies talk to the live library.
