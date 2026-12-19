// Content script: runs inside every page you open.
//
// Pipeline (Stage 2):
//   1. wait for the page to settle                 (settle.ts)
//   2. identify the page                           (identify.ts)
//   4. detect issues: axe-core + custom checks     (detect.ts, customChecks.ts)
//   5. rule-based repairs, no AI                   (../repair/*)
//   7. announce the result to the screen reader    (../repair/announce.ts)
//   -> re-scan to measure what is left, and send the report to the background worker
//
// Later, if the page adds new content (a pop-up, the next step of a form),
// steps 5 and 7 run again for the new parts.
import { waitForSettle } from "./settle";
import { cleanUrl, fingerprint } from "./identify";
import { runAxe } from "./detect";
import { findFakeButtons } from "./customChecks";
import { FixApplier, runRepairs, announce, LIVE_REGION_SELECTOR } from "../repair";
import type { Issue, PageReport, ReportMessage, ToggleMessage } from "../shared/types";

const applier = new FixApplier();
let report: PageReport | null = null;
let busy = false;

async function scan(): Promise<Issue[]> {
  const axeIssues = await runAxe(document, [LIVE_REGION_SELECTOR]);
  return [...axeIssues, ...findFakeButtons(document)];
}

function summary(fixCount: number): string {
  return fixCount === 1 ? "Chashma: 1 fix applied." : `Chashma: ${fixCount} fixes applied.`;
}

async function sendReport(): Promise<void> {
  if (!report) return;
  const message: ReportMessage = { type: "chashma/report", report };
  try {
    await chrome.runtime.sendMessage(message);
  } catch {
    // The background worker may be restarting; the console output is still available.
  }
}

async function main(): Promise<void> {
  // Only the top page for now; pages inside iframes come in a later stage.
  if (window.top !== window) return;

  const started = performance.now();
  await waitForSettle();

  busy = true;
  const issues = await scan();
  runRepairs(document, applier);
  const issuesAfter = await scan();
  busy = false;

  const fixes = applier.records();
  report = {
    pagePattern: cleanUrl(location.href),
    fingerprint: fingerprint(document),
    durationMs: Math.round(performance.now() - started),
    issues,
    issuesAfter,
    fixes,
    fixesEnabled: true,
    createdAt: new Date().toISOString(),
  };

  if (fixes.length > 0) announce(document, summary(fixes.length));

  // Developer view: F12 > Console.
  console.groupCollapsed(
    `[Chashma] ${issues.length} issues -> ${issuesAfter.length} after ${fixes.length} fixes on ${report.pagePattern} (${report.durationMs} ms)`,
  );
  console.table(fixes);
  console.groupEnd();

  await sendReport();
  watchForNewContent();
}

/** Repair content the page adds later. Re-scanning with axe is skipped here to stay fast. */
function watchForNewContent(): void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const observer = new MutationObserver((mutations) => {
    const relevant = mutations.some((m) =>
      Array.from(m.addedNodes).some((n) => n.nodeType === Node.ELEMENT_NODE && (n as Element).id !== "chashma-live"),
    );
    if (!relevant || busy || !applier.enabled) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      const before = applier.records().length;
      runRepairs(document, applier);
      const added = applier.records().length - before;
      if (added > 0 && report) {
        report.fixes = applier.records();
        announce(document, added === 1 ? "Chashma: 1 more fix applied." : `Chashma: ${added} more fixes applied.`);
        void sendReport();
      }
    }, 500);
  });
  observer.observe(document.body, { childList: true, subtree: true });
}

/** Shortcut (Alt+Shift+U) or popup button: switch every fix off, or back on. */
chrome.runtime.onMessage.addListener((message: ToggleMessage, _sender, sendResponse) => {
  if (message?.type !== "chashma/toggle") return;
  applier.setEnabled(!applier.enabled);
  announce(document, applier.enabled ? "Chashma fixes on." : "Chashma fixes off. The page is back to its original state.");
  if (report) {
    report.fixesEnabled = applier.enabled;
    void sendReport();
  }
  sendResponse({ enabled: applier.enabled });
});

main().catch((err) => console.error("[Chashma] failed:", err));
