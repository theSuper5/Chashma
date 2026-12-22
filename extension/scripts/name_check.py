"""Checks the names Chrome itself gives to elements (what NVDA receives), with and without Chashma.

Each test page says what it expects: data-expect="Roll Number" on an element means Chrome must name
it exactly that with Chashma on; data-expect="" means it must be silent (an ignored image).
Names come from Chrome's accessibility tree through the DevTools protocol, not from our own code.

Run from the extension folder after `npm run build`:
    PAGE=cbse-style.html python scripts/name_check.py
"""
import asyncio, functools, http.server, os, socketserver, sys, threading
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
EXT = os.path.join(HERE, "..", "dist")
PAGES = os.path.join(HERE, "..", "..", "test-pages")
PORT = int(os.environ.get("PORT", "8795"))
PAGE = os.environ.get("PAGE", "cbse-style.html")


def serve():
    h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=PAGES)
    h.log_message = lambda *a: None
    socketserver.TCPServer.allow_reuse_address = True
    socketserver.TCPServer(("127.0.0.1", PORT), h).serve_forever()


async def chrome_names(ctx):
    page = await ctx.new_page()
    await page.goto(f"http://127.0.0.1:{PORT}/{PAGE}")
    await page.wait_for_timeout(3500)
    cdp = await ctx.new_cdp_session(page)
    root = (await cdp.send("DOM.getDocument", {"depth": -1}))["root"]["nodeId"]
    ids = await cdp.send("DOM.querySelectorAll", {"nodeId": root, "selector": "[data-expect]"})
    out = []
    for node_id in ids["nodeIds"]:
        attrs = (await cdp.send("DOM.getAttributes", {"nodeId": node_id}))["attributes"]
        a = dict(zip(attrs[::2], attrs[1::2]))
        ax = (await cdp.send("Accessibility.getPartialAXTree", {"nodeId": node_id, "fetchRelatives": False}))["nodes"][0]
        name = "" if ax.get("ignored") else (ax.get("name") or {}).get("value", "")
        out.append((a.get("id") or a.get("alt") or "?", a["data-expect"], " ".join(name.split())))
    await page.close()
    return out


async def main():
    threading.Thread(target=serve, daemon=True).start()
    async with async_playwright() as p:
        plain = await p.chromium.launch(args=["--no-sandbox"])
        before = {k: n for k, _, n in await chrome_names(await plain.new_context())}
        await plain.close()
        ctx = await p.chromium.launch_persistent_context(os.path.join(HERE, ".e2e-names"), headless=False,
            args=["--headless=new", f"--disable-extensions-except={EXT}", f"--load-extension={EXT}",
                  "--disable-features=DisableLoadExtensionCommandLineSwitch", "--no-sandbox"])
        after = await chrome_names(ctx)
        await ctx.close()
    bad = 0
    print(f"{'element':<14} {'without Chashma':<34} {'with Chashma':<34} check")
    for key, want, got in after:
        ok = got == want
        bad += not ok
        print(f"{key:<14} {before.get(key, '')[:32]!r:<34} {got[:32]!r:<34} {'ok' if ok else 'WRONG, expected ' + repr(want)}")
    sys.exit(1 if bad else 0)


asyncio.run(main())
