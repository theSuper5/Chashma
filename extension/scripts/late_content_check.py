"""Checks that fields added AFTER the page loads get named, even when the fix library is slow.

The page opens on one form; the script then switches to another (like the OTR tab on the National
Scholarship Portal) and reads every field's name. A fake library that answers after 12 seconds
makes sure Chashma's background work can't delay the repair of new content.

Run from the extension folder after `npm run build`:
    python scripts/late_content_check.py
"""
import asyncio, functools, http.server, os, socketserver, sys, threading, time
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
EXT = os.path.join(HERE, "..", "dist")
PAGES = os.path.join(HERE, "..", "..", "test-pages")
PORT, SLOW_PORT = 8797, 8796
CLICK_AFTER_MS = int(os.environ.get("CLICK_AFTER_MS", "4500"))
EXPECT = {"otr": "Enter OTR (One Time Registration) no., required", "password": "Password, required"}
NAMES_JS = """() => Object.fromEntries([...document.querySelectorAll('input')].map(el => {
  const by = el.getAttribute('aria-labelledby');
  const name = el.getAttribute('aria-label') || (by ? by.split(/\\s+/).map(id => (document.getElementById(id)?.textContent || '').trim()).join(' ') : '')
    || (el.labels && el.labels[0] ? el.labels[0].textContent.trim() : '');
  return [el.id, name.replace(/\\s+/g, ' ').replace(/\\*$/, '').trim() || null];
}))"""


def serve(port, handler):
    socketserver.TCPServer.allow_reuse_address = True
    socketserver.ThreadingTCPServer(("127.0.0.1", port), handler).serve_forever()


class Slow(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def _slow(self):
        time.sleep(12)
        self.send_response(503); self.end_headers()
    do_GET = do_POST = _slow


async def main():
    pages = functools.partial(http.server.SimpleHTTPRequestHandler, directory=PAGES)
    pages.log_message = lambda *a: None
    threading.Thread(target=serve, args=(PORT, pages), daemon=True).start()
    threading.Thread(target=serve, args=(SLOW_PORT, Slow), daemon=True).start()
    async with async_playwright() as p:
        ctx = await p.chromium.launch_persistent_context(os.path.join(HERE, ".e2e-late"), headless=False,
            args=["--headless=new", f"--disable-extensions-except={EXT}", f"--load-extension={EXT}",
                  "--disable-features=DisableLoadExtensionCommandLineSwitch", "--no-sandbox"])
        sw = ctx.service_workers[0] if ctx.service_workers else await ctx.wait_for_event("serviceworker")
        await sw.evaluate(f"chrome.storage.local.set({{libraryUrl: 'http://127.0.0.1:{SLOW_PORT}'}})")
        page = await ctx.new_page()
        await page.goto(f"http://127.0.0.1:{PORT}/tabbed-login.html")
        await page.wait_for_timeout(CLICK_AFTER_MS)  # the first pass is done, saving is still waiting
        await page.click("#tab-otr")
        await page.wait_for_timeout(2000)
        names = await page.evaluate(NAMES_JS)
        await ctx.close()
    bad = 0
    for key, want in EXPECT.items():
        ok = names.get(key) == want
        bad += not ok
        print(f"{key:<10} {str(names.get(key)):<45} {'ok' if ok else 'WRONG, expected ' + repr(want)}")
    sys.exit(1 if bad else 0)


asyncio.run(main())
