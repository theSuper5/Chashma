"""Checks what a screen reader would hear for each form field, with and without Chashma.

Run from the extension folder after `npm run build`:
    python scripts/label_check.py                       (floating-labels.html)
    PAGE=results-form.html python scripts/label_check.py
It prints the accessible name of every field, as Chrome computes it, before and after.
Exit code 1 if any field in EXPECT got a different name.
"""
import asyncio, functools, http.server, json, os, socketserver, sys, threading
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
EXT = os.path.join(HERE, "..", "dist")
PAGES = os.path.join(HERE, "..", "..", "test-pages")
PORT = int(os.environ.get("PORT", "8798"))
PAGE = os.environ.get("PAGE", "floating-labels.html")

# What each field MUST be called after Chashma (None = must stay unnamed: no guess is better than a wrong one).
EXPECT = {
    "floating-labels.html": {
        "usn": "Enter USN",
        "captcha": "Enter Captcha Code",
        "slot": "Select slot",
        "mobile": "Mobile number",
        "email": "Email address",
        "pin": "Pincode",
        "unlabelled": None,
        "agree-guidelines": "I have read and understood the guidelines for One time Registration.",
        "agree-consent": "I hereby consent to use the Aadhaar/ OTR for de-duplication on NSP/State/UT Scholarship Portals.",
        "male": "Male",
        "female": "Female",
    },
    "form-patterns.html": {
        "roll": "Roll Number", "school": "School Number", "admit": "Admit Card ID",
        "dob": "Date of Birth", "pin": "Security Pin",
        "regno": "Registration Number", "mobile": "Mobile Number", "pwd": "Password",
        "state": "State", "g-m": "Male", "g-f": "Female",
        "fullname": "Full Name, required", "father": "Father's Name, required",
        "from": "From", "to": "To",
        "email": "Email address", "q": "Search this site", "remember": "Remember me",
        "only-placeholder": "Enter your email", "nothing": None,
    },
    "tabbed-login.html": {
        "aadhaar": "Aadhaar No., required",
        **{f"otp{i}": f"Enter OTP, digit {i} of 6" for i in range(1, 7)},
        "captcha": "Enter Captcha Code, required",
    },
}.get(PAGE, {})

NAMES_JS = """() => [...document.querySelectorAll('input:not([type=hidden]), select, textarea')].map(el => {
  const by = el.getAttribute('aria-labelledby');
  const name = el.getAttribute('aria-label')
    || (by ? by.split(/\\s+/).map(id => (document.getElementById(id)?.textContent || '').trim()).join(' ') : '')
    || (el.labels && el.labels[0] ? el.labels[0].textContent.trim() : '')
    || el.getAttribute('placeholder') || el.getAttribute('title') || '';
  return { id: el.id || el.name, name: name.replace(/\\s+/g, ' ').trim() || null };
})"""


def serve():
    h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=PAGES)
    h.log_message = lambda *a: None
    socketserver.TCPServer.allow_reuse_address = True
    socketserver.TCPServer(("127.0.0.1", PORT), h).serve_forever()


async def names(ctx):
    page = await ctx.new_page()
    await page.goto(f"http://127.0.0.1:{PORT}/{PAGE}")
    await page.wait_for_timeout(3500)
    result = {r["id"]: r["name"] for r in await page.evaluate(NAMES_JS)}
    await page.close()
    return result


async def main():
    threading.Thread(target=serve, daemon=True).start()
    async with async_playwright() as p:
        plain = await p.chromium.launch(args=["--no-sandbox"])
        before = await names(await plain.new_context())
        await plain.close()
        ctx = await p.chromium.launch_persistent_context(os.path.join(HERE, ".e2e-labels"), headless=False,
            args=["--headless=new", f"--disable-extensions-except={EXT}", f"--load-extension={EXT}",
                  "--disable-features=DisableLoadExtensionCommandLineSwitch", "--no-sandbox"])
        after = await names(ctx)
        await ctx.close()

    bad = 0
    print(f"{'field':<16} {'without Chashma':<22} {'with Chashma':<42} check")
    for key, name in after.items():
        want = EXPECT.get(key, "(not checked)")
        ok = "" if want == "(not checked)" else ("ok" if name == want else f"WRONG, expected {want!r}")
        bad += ok.startswith("WRONG")
        print(f"{key:<16} {str(before.get(key))[:20]:<22} {str(name)[:40]:<42} {ok}")
    sys.exit(1 if bad else 0)


asyncio.run(main())
