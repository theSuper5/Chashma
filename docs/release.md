# Packaging the extension for download

Until Chashma is on the Chrome Web Store, users install a zip in developer mode. The landing page's download button expects a GitHub Release asset named `chashma-extension.zip`. The extension's files (`manifest.json` and the rest) sit at the top of the zip, so Windows' **Extract All** gives one folder, `chashma-extension`, that users select in **Load unpacked**. (Version 0.5.0's first upload had an extra folder level inside the zip, which made users pick the wrong folder; this was fixed on 20 December 2026.)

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
3. Drop `release\chashma-extension.zip` into the **Attach binaries by dropping them here or selecting them** area **below** the description box, not into the description itself. Wait for the upload to finish.
4. Leave **Set as a pre-release** unticked, then **Publish release**. Under **Assets** you should see three files: `chashma-extension.zip` and the two "Source code" files GitHub adds.

If the zip lands in the description by mistake, it shows as a link in the release text and the website's download button says **Not Found**. Edit the release, delete the link and attach the file in the right area.

## Replacing the zip in an existing release

Edit the release (pencil icon) → in the attached files list, delete the old `chashma-extension.zip` → attach the new one → **Update release**. Do this for packaging-only fixes; for code changes, bump the version in `extension/manifest.json` and make a new release (see below).

## Releasing a new version

1. Bump `version` in `extension/manifest.json` and `extension/package.json` (for example `0.5.1`).
2. `npm run package`, commit, push.
3. New release with tag `v0.5.1`, attach the zip, publish. It becomes **Latest**, and the website's button serves it automatically.
4. Users who already installed Chashma: download, extract over the old folder, then press the reload button on Chashma's card in `chrome://extensions`.

The link `.../releases/latest/download/chashma-extension.zip` now downloads it. Note: if the repository is private, visitors cannot download release files; it must be public for this to work.

## The fix library address

`npm run build` (development) uses `http://localhost:8000`. `npm run package` (release) uses `libraryUrl` from `release.config.json`, so downloaded copies talk to the live library.
