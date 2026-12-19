"""Automated smoke test: loads the built extension in Chromium, opens
test-pages/results-form.html and prints every issue Chashma found.

Run from the extension folder after `npm run build`:
    pip install playwright && python -m playwright install chromium
    python scripts/e2e_check.py
Branded Google Chrome no longer accepts --load-extension; use Playwright's Chromium
(default) or set CHROME_PATH to a Chrome for Testing binary.
"""
import asyncio, sys, json, threading, http.server, functools, socketserver
from playwright.async_api import async_playwright
import os
HERE = os.path.dirname(os.path.abspath(__file__))
EXT = os.path.join(HERE, "..", "dist")
PAGES = os.path.join(HERE, "..", "..", "test-pages")
CHROME = os.environ.get("CHROME_PATH")  # optional: path to Chrome for Testing / Chromium
def serve():
    h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=PAGES)
    h.log_message = lambda *a: None
    socketserver.TCPServer.allow_reuse_address = True
    s = socketserver.TCPServer(("127.0.0.1", 8799), h); s.serve_forever()
threading.Thread(target=serve, daemon=True).start()
async def main():
    async with async_playwright() as p:
        ctx = await p.chromium.launch_persistent_context(os.path.join(HERE, ".e2e-profile"), executable_path=CHROME,
            headless=False, args=["--headless=new", f"--disable-extensions-except={EXT}", f"--load-extension={EXT}",
            "--disable-features=DisableLoadExtensionCommandLineSwitch", "--no-sandbox"])
        page = await ctx.new_page()
        logs = []
        page.on("console", lambda m: logs.append(m.text))
        await page.goto("http://127.0.0.1:8799/results-form.html")
        await page.wait_for_timeout(4000)
        print("\n".join(l for l in logs if "Chashma" in l) or "NO CHASHMA LOG")
        sws = ctx.service_workers
        if not sws:
            sws = [await ctx.wait_for_event("serviceworker", timeout=5000)]
        sw = sws[0]
        data = await sw.evaluate("chrome.storage.session.get(null)")
        for k, r in data.items():
            print(k, r["pagePattern"], r["fingerprint"], r["durationMs"], "ms")
            for i in r["issues"]:
                print(f'  {i["source"]:8} {i["ruleId"]:14} {i["impact"]:9} {i["selector"]}')
        ext_id = sw.url.split("/")[2]
        pop = await ctx.new_page()
        tid = list(data.keys())[0].split(":")[1]
        await pop.goto(f"chrome-extension://{ext_id}/popup.html?tabId={tid}")
        await pop.wait_for_timeout(500)
        await pop.screenshot(path=os.path.join(HERE, "popup.png"), full_page=True)
        print("Popup screenshot saved to scripts/popup.png")
        await ctx.close()
asyncio.run(main())
