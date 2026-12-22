"""Runs every automated browser check on the test pages and prints one summary.

Run from the extension folder after `npm run build` (or just `npm run check`, which builds first):
    python scripts/check_all.py
Every field on every test page must get exactly the expected name (or none, where guessing would be
wrong), and fields that appear after the page has loaded must be repaired too.
"""
import os, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
PAGES = ["form-patterns.html", "tabbed-login.html", "floating-labels.html", "results-form.html", "gov-portal.html"]

failed = []
for page in PAGES:
    r = subprocess.run([sys.executable, os.path.join(HERE, "label_check.py")], env={**os.environ, "PAGE": page},
                       capture_output=True, text=True)
    lines = [l for l in r.stdout.splitlines() if l and not l.startswith("field")]
    wrong = [l for l in lines if "WRONG" in l]
    print(f"{'PASS' if r.returncode == 0 else 'FAIL'}  {page:<22} {len(lines)} fields" + (f", {len(wrong)} wrong" if wrong else ""))
    for l in wrong:
        print("      " + l)
    if r.returncode:
        failed.append(page)

# The same pages (plus cbse-style.html), checked against Chrome's own accessibility tree: the names NVDA gets.
for page in ["cbse-style.html", "form-patterns.html", "floating-labels.html", "tabbed-login.html"]:
    r = subprocess.run([sys.executable, os.path.join(HERE, "name_check.py")], env={**os.environ, "PAGE": page},
                       capture_output=True, text=True)
    lines = [l for l in r.stdout.splitlines() if l and not l.startswith("element")]
    wrong = [l for l in lines if "WRONG" in l]
    print(f"{'PASS' if r.returncode == 0 else 'FAIL'}  {page:<22} {len(lines)} elements, Chrome's own names" + (f", {len(wrong)} wrong" if wrong else ""))
    for l in wrong:
        print("      " + l)
    if r.returncode:
        failed.append(page + " (Chrome names)")

for ms in ("300", "1500", "4500"):
    r = subprocess.run([sys.executable, os.path.join(HERE, "late_content_check.py")], env={**os.environ, "CLICK_AFTER_MS": ms},
                       capture_output=True, text=True)
    print(f"{'PASS' if r.returncode == 0 else 'FAIL'}  form opened after load, at {ms} ms, slow library")
    if r.returncode:
        failed.append(f"late content {ms} ms")
        print("      " + r.stdout.replace("\n", "\n      "))

print("\nAll checks passed." if not failed else f"\nFAILED: {', '.join(failed)}")
sys.exit(1 if failed else 0)
