"""Automated smoke test: loads the built extension in Chromium, opens
test-pages/results-form.html and prints every issue Chashma found.

Run from the extension folder after `npm run build`:
    pip install playwright && python -m playwright install chromium
    python scripts/e2e_check.py
    PAGE=gov-portal.html python scripts/e2e_check.py      (another test page)
Branded Google Chrome no longer accepts --load-extension; use Playwright's Chromium
(default) or set CHROME_PATH to a Chrome for Testing binary.
"""
import asyncio, sys, json, threading, http.server, functools, socketserver
from playwright.async_api import async_playwright
import os
HERE = os.path.dirname(os.path.abspath(__file__))
EXT = os.path.join(HERE, "..", "dist")
PAGES = os.path.join(HERE, "..", "..", "test-pages")
PORT = int(os.environ.get("PORT", "8799"))
PAGE = os.environ.get("PAGE", "results-form.html")  # any file in test-pages/
CHROME = os.environ.get("CHROME_PATH")  # optional: path to Chrome for Testing / Chromium
def serve():
    h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=PAGES)
    h.log_message = lambda *a: None
    socketserver.TCPServer.allow_reuse_address = True
    s = socketserver.TCPServer(("127.0.0.1", PORT), h); s.serve_forever()
threading.Thread(target=serve, daemon=True).start()
async def main():
    async with async_playwright() as p:
        ctx = await p.chromium.launch_persistent_context(os.path.join(HERE, ".e2e-profile"), executable_path=CHROME,
            headless=False, args=["--headless=new", f"--disable-extensions-except={EXT}", f"--load-extension={EXT}",
            "--disable-features=DisableLoadExtensionCommandLineSwitch", "--no-sandbox"])
        page = await ctx.new_page()
        logs = []
        page.on("console", lambda m: logs.append(m.text))
        await page.goto(f"http://127.0.0.1:{PORT}/{PAGE}")
        await page.wait_for_timeout(4000)
        print("\n".join(l for l in logs if "Chashma" in l) or "NO CHASHMA LOG")

        sws = ctx.service_workers or [await ctx.wait_for_event("serviceworker", timeout=5000)]
        sw = sws[0]
        data = await sw.evaluate("chrome.storage.session.get(null)")
        key = list(data.keys())[0]
        r = data[key]
        print(f"\nPage {r['pagePattern']}  fingerprint {r['fingerprint']}  {r['durationMs']} ms")
        print(f"Problems before: {len(r['issues'])}   after: {len(r['issuesAfter'])}   fixes: {len(r['fixes'])}")
        for f in r["fixes"]:
            print(f"  FIX  {f['type']:17} {f['value']!r:40} via {f['method']}")
        for i in r["issuesAfter"]:
            print(f"  LEFT {i['ruleId']:14} {i['impact']:9} {i['selector']}")

        print("\nWhat a screen reader is given now (accessibility tree):")
        print(await page.locator("body").aria_snapshot())

        print("\nPressing Tab through the page:")
        for _ in range(14):
            await page.keyboard.press("Tab")
            info = await page.evaluate("""() => { const e = document.activeElement; if (!e || e === document.body) return 'body';
              const lb = e.getAttribute('aria-labelledby'); const name = e.getAttribute('aria-label') || (lb && document.getElementById(lb)?.textContent) || e.textContent.trim().slice(0,40) || e.value || '';
              return `${e.tagName.toLowerCase()} role=${e.getAttribute('role')||'-'} name=${JSON.stringify(name.trim())}`; }""")
            print("  ", info)

        # Enter on a repaired exam "button" should do what a mouse click does.
        if await page.locator("#exam-name").count():
            await page.locator("[data-chashma-fix=fake-button]").nth(1).focus()
            await page.keyboard.press("Enter")
            print("\nAfter Enter on 2nd exam button, heading reads:", await page.locator("#exam-name").text_content())

        ext_id = sw.url.split("/")[2]
        tid = key.split(":")[1]
        pop = await ctx.new_page()
        await pop.goto(f"chrome-extension://{ext_id}/popup.html?tabId={tid}")
        await pop.wait_for_timeout(500)
        await pop.screenshot(path=os.path.join(HERE, "popup.png"), full_page=True)
        await pop.click("#toggle")
        await pop.wait_for_timeout(800)
        off = await page.evaluate("document.querySelectorAll('[data-chashma-fix]').length")
        live = await page.evaluate("document.getElementById('chashma-live').textContent")
        print(f"\nAfter 'Turn fixes off': {off} repaired elements left on page; live region says {live!r}")
        await pop.screenshot(path=os.path.join(HERE, "popup-off.png"), full_page=True)
        print("Popup screenshots saved to scripts/popup.png and scripts/popup-off.png")
        await ctx.close()
asyncio.run(main())
