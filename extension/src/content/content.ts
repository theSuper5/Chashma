// Content script: runs inside every page you open.
// Stage 1 = detect only. It does NOT change the page yet (repairs arrive in Stage 2).
//
// Pipeline so far:
//   1. wait for the page to settle      (settle.ts)
//   2. identify the page                (identify.ts)
//   4. detect issues: axe-core + custom (detect.ts, customChecks.ts)
//   -> send the report to the background worker, which shows a badge and feeds the popup
import { waitForSettle } from "./settle";
import { cleanUrl, fingerprint } from "./identify";
import { runAxe } from "./detect";
import { findFakeButtons } from "./customChecks";
import type { PageReport, ReportMessage } from "../shared/types";

async function main(): Promise<void> {
  // Only the top page for now; pages inside iframes come in a later stage.
  if (window.top !== window) return;

  const started = performance.now();
  await waitForSettle();

  const pagePattern = cleanUrl(location.href);
  const pageFingerprint = fingerprint(document);

  const [axeIssues, customIssues] = await Promise.all([runAxe(document), Promise.resolve(findFakeButtons(document))]);
  const issues = [...axeIssues, ...customIssues];

  const report: PageReport = {
    pagePattern,
    fingerprint: pageFingerprint,
    durationMs: Math.round(performance.now() - started),
    issues,
    createdAt: new Date().toISOString(),
  };

  // Developer view: open DevTools (F12) > Console to see this table.
  console.groupCollapsed(`[Chashma] ${issues.length} issues on ${pagePattern} (${report.durationMs} ms)`);
  console.table(issues.map(({ ruleId, impact, help, selector }) => ({ ruleId, impact, help, selector })));
  console.groupEnd();

  const message: ReportMessage = { type: "chashma/report", report };
  try {
    await chrome.runtime.sendMessage(message);
  } catch {
    // The background worker may be restarting; the console output above is still available.
  }
}

main().catch((err) => console.error("[Chashma] scan failed:", err));
