"""Automated check of the shared fix library (Stage 3).

Needs the backend running at http://localhost:8000 (see backend/README.md), then
from the extension folder, after `npm run build`:
    python scripts/e2e_library_check.py
    PAGE=gov-portal.html python scripts/e2e_library_check.py

What it does
  1. Visitor A opens the test page with a fresh browser profile -> fixes worked out by rules,
     then saved to the library.
  2. Visitor B (another fresh profile) opens the same page -> fixes come from the library.
  3. Visitor B reports one fix as wrong from the popup -> the library stops serving it.
"""
import asyncio
import functools
import http.server
import json
import os
import shutil
import socketserver
import threading
import urllib.parse
import urllib.request

from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
EXT = os.path.join(HERE, "..", "dist")
PAGES = os.path.join(HERE, "..", "..", "test-pages")
PORT = int(os.environ.get("PORT", "8799"))
PAGE = os.environ.get("PAGE", "results-form.html")
LIBRARY = os.environ.get("LIBRARY", "http://localhost:8000")
CHROME = os.environ.get("CHROME_PATH")


def serve():
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=PAGES)
    handler.log_message = lambda *a: None
    socketserver.TCPServer.allow_reuse_address = True
    socketserver.TCPServer(("127.0.0.1", PORT), handler).serve_forever()


def library_get(path):
    with urllib.request.urlopen(LIBRARY + path) as r:
        return json.load(r)


async def visit(p, name):
    profile = os.path.join(HERE, f".e2e-{name}")
    shutil.rmtree(profile, ignore_errors=True)
    ctx = await p.chromium.launch_persistent_context(
        profile,
        executable_path=CHROME,
        headless=False,
        args=["--headless=new", f"--disable-extensions-except={EXT}", f"--load-extension={EXT}",
              "--disable-features=DisableLoadExtensionCommandLineSwitch", "--no-sandbox"],
    )
    page = await ctx.new_page()
    await page.goto(f"http://127.0.0.1:{PORT}/{PAGE}")
    await page.wait_for_timeout(int(os.environ.get('WAIT_MS', '4500')))
    sw = ctx.service_workers[0] if ctx.service_workers else await ctx.wait_for_event("serviceworker")
    data = await sw.evaluate("chrome.storage.session.get(null)")
    key = list(data.keys())[0]
    report = data[key]
    lib = report["library"]
    sources = {}
    for f in report["fixes"]:
        sources[f["source"]] = sources.get(f["source"], 0) + 1
    print(f"Visitor {name}: {len(report['issues'])} -> {len(report['issuesAfter'])} problems, "
          f"{len(report['fixes'])} fixes {sources}; library {lib}")
    print(f"   AI: {report.get('ai')}")
    for f in report["fixes"]:
        if f["source"] == "ai" or f["method"].startswith("ai-"):
            print(f"   AI fix: {f['type']:12} {f['value']!r} ({f['source']}, {f.get('confidence')})")
    return ctx, page, sw, key, report


async def main():
    threading.Thread(target=serve, daemon=True).start()
    print("Library before:", library_get("/stats"))
    async with async_playwright() as p:
        ctx, *_ = await visit(p, "A")
        await ctx.close()
        print("Library after A:", library_get("/stats"))

        ctx, page, sw, key, report = await visit(p, "B")
        # Report the first fix as wrong, the way a user would: popup button.
        ext_id = sw.url.split("/")[2]
        popup = await ctx.new_page()
        await popup.goto(f"chrome-extension://{ext_id}/popup.html?tabId={key.split(':')[1]}")
        await popup.wait_for_timeout(500)
        first = report["fixes"][0]
        await popup.locator("#fix-list button").first.click()
        await popup.wait_for_timeout(1200)
        live = await page.evaluate("document.getElementById('chashma-live').textContent")
        print(f"Reported '{first['value']}' (library id {first.get('serverId')}); page says: {live!r}")
        await popup.screenshot(path=os.path.join(HERE, "popup-library.png"), full_page=True)
        await ctx.close()

    print("Library after report:", library_get("/stats"))
    # Pattern as the extension cleans it: host:port/path
    pattern = f"127.0.0.1:{PORT}/{PAGE}"
    served = library_get("/fixes?" + urllib.parse.urlencode({"pattern": pattern, "fingerprint": report["fingerprint"]}))
    print(f"Now served for this page: {len(served['fixes'])}; review queue first item:",
          library_get("/review")[0]["status"])


asyncio.run(main())
