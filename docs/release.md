# Packaging the extension for download

Until Chashma is on the Chrome Web Store, users install a zip in developer mode. The landing page's download button expects a GitHub Release asset named `chashma-extension.zip` containing a folder named `chashma-extension`.

## Make the zip (PowerShell)

```powershell
cd C:\dev\chashma\Chashma\extension
npm run build
Remove-Item -Recurse -Force ..\release -ErrorAction SilentlyContinue
New-Item -ItemType Directory ..\release\chashma-extension | Out-Null
Copy-Item -Recurse dist\* ..\release\chashma-extension\
Get-ChildItem ..\release\chashma-extension -Filter *.map | Remove-Item
Compress-Archive -Path ..\release\chashma-extension -DestinationPath ..\release\chashma-extension.zip -Force
```

The `release` folder is ignored by git.

## Publish it

1. On GitHub: the Chashma repo → **Releases** → **Draft a new release**.
2. Tag: `v0.4.1` (match `manifest.json`). Title: `Chashma 0.4.1`.
3. Drag in `release\chashma-extension.zip`, then **Publish release**.

The link `.../releases/latest/download/chashma-extension.zip` now downloads it. Note: if the repository is private, visitors cannot download release files; it must be public for this to work.

## Important: the fix library address

A downloaded copy of the extension talks to the fix library at `http://localhost:8000` unless that is changed. For other people to share fixes and use AI suggestions, the backend must be hosted and the extension's default address updated. That is the deployment step we will do next.
