// Content script: runs inside every page you open.
//
// Pipeline (Stage 3):
//   1. wait for the page to settle                         (settle.ts)
//   2. identify the page                                   (identify.ts)
//   4. detect issues on the original page                  (detect.ts, customChecks.ts)
//   3. apply known fixes from the shared library           (library.ts)
//   5. rule-based repairs for anything still missing       (../repair/*)
//      re-scan to measure what is left
//   7. announce the result to the screen reader            (../repair/announce.ts)
//   -> send new fixes to the library, and the report to the background worker
//   6. AI labelling for what the rules could not name      (../ai/*)  -- runs last, in the
//      background, so the page is already usable while the AI answers
//
// Step 4 runs before step 3 on purpose: "problems found" always describes the page as the
// website made it, whether or not the library already knew it.
import { waitForSettle } from "./settle";
import { cleanUrl, fingerprint } from "./identify";
import { runAxe } from "./detect";
import { findFakeButtons } from "./customChecks";
import { applyLibraryFixes, fetchLibrary, reportToLibrary, submitNewFixes } from "./library";
import { FixApplier, runRepairs, announce, LIVE_REGION_SELECTOR } from "../repair";
import { AiLabeller, aiEnabledByUser } from "../ai/labeller";
import type {
  AiStatus,
  Issue,
  LibraryStatus,
  PageReport,
  ReportFixMessage,
  ReportFocusedMessage,
  ReportMessage,
  ToggleMessage,
} from "../shared/types";

const applier = new FixApplier();
let report: PageReport | null = null;
let busy = false;

async function scan(): Promise<Issue[]> {
  const axeIssues = await runAxe(document, [LIVE_REGION_SELECTOR]);
  return [...axeIssues, ...findFakeButtons(document)];
}

function summary(fixes: number, reused: number): string {
  const base = fixes === 1 ? "Chashma: 1 fix applied" : `Chashma: ${fixes} fixes applied`;
  return reused > 0 ? `${base}, ${reused} from the shared library.` : `${base}.`;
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

  const pagePattern = cleanUrl(location.href);
  const pageFingerprint = fingerprint(document);

  busy = true;
  // Ask the library while axe scans the original page: both take a moment.
  const [issues, lookup] = await Promise.all([scan(), fetchLibrary(pagePattern, pageFingerprint)]);

  const library: LibraryStatus = { state: lookup ? "connected" : "offline", reused: 0, saved: 0, notFound: 0, stale: lookup?.stale ?? 0 };
  if (lookup) {
    const result = applyLibraryFixes(document, applier, lookup.fixes);
    library.reused = result.applied;
    library.notFound = result.notFound;
  }
  runRepairs(document, applier);
  const issuesAfter = await scan();
  busy = false;

  const fixes = applier.records();
  const aiOn = await aiEnabledByUser();
  // AI goes through the library too, but its requests may wait much longer than the 3 s lookup,
  // so a slow lookup does not switch AI off. If the library really is unreachable, the labeller
  // marks AI as unavailable when its first request fails.
  const ai: AiStatus = { state: aiOn ? "on" : "off", asked: 0, labelled: 0, cached: 0, skipped: 0 };
  report = {
    pagePattern,
    fingerprint: pageFingerprint,
    durationMs: Math.round(performance.now() - started),
    issues,
    issuesAfter,
    fixes,
    fixesEnabled: true,
    library,
    ai,
    createdAt: new Date().toISOString(),
  };

  if (fixes.length > 0) announce(document, summary(fixes.length, library.reused));

  // Developer view: F12 > Console.
  console.groupCollapsed(
    `[Chashma] ${issues.length} issues -> ${issuesAfter.length} after ${fixes.length} fixes (${library.reused} from library, ${library.state}) on ${pagePattern} (${report.durationMs} ms)`,
  );
  console.table(fixes.map(({ type, value, method, source }) => ({ type, value, method, source })));
  console.groupEnd();

  await sendReport();

  // Save this visit's fixes for the next visitor. Tried even if the lookup was too slow:
  // the server may be awake by now, and saving has a longer time limit.
  library.saved = await submitNewFixes(pagePattern, pageFingerprint, fixes, true);
  await sendReport();
  watchForNewContent(pagePattern, pageFingerprint);

  // AI labelling goes through the library (that is where the AI key lives) and needs the user's consent.
  if (ai.state === "on") startAi(pagePattern, pageFingerprint, ai);
}

function startAi(pattern: string, fp: string, ai: AiStatus): void {
  const labeller = new AiLabeller(document, applier, { pattern, fingerprint: fp }, ai, async (applied) => {
    if (!report) return;
    announce(document, applied === 1 ? "Chashma: 1 more fix from an AI suggestion." : `Chashma: ${applied} more fixes from AI suggestions.`);
    busy = true;
    report.issuesAfter = await scan(); // keep the numbers honest
    busy = false;
    report.fixes = applier.records();
    await sendReport();
  });
  labeller.start();
  void sendReport(); // shows "asked" in the popup straight away
}

/** Repair content the page adds later. Re-scanning with axe is skipped here to stay fast. */
function watchForNewContent(pattern: string, fp: string): void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const observer = new MutationObserver((mutations) => {
    const relevant = mutations.some((m) =>
      Array.from(m.addedNodes).some((n) => n.nodeType === Node.ELEMENT_NODE && (n as Element).id !== "chashma-live"),
    );
    if (!relevant || busy || !applier.enabled) return;
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const before = applier.records().length;
      runRepairs(document, applier);
      const added = applier.records().length - before;
      if (added > 0 && report) {
        report.fixes = applier.records();
        announce(document, added === 1 ? "Chashma: 1 more fix applied." : `Chashma: ${added} more fixes applied.`);
        if (report) report.library.saved += await submitNewFixes(pattern, fp, report.fixes);
        void sendReport();
      }
    }, 500);
  });
  observer.observe(document.body, { childList: true, subtree: true });
}

/** Switch one fix off, tell the user, and tell the library so nobody else gets it. */
async function reportFix(index: number): Promise<boolean> {
  const record = applier.remove(index);
  if (!record) return false;
  announce(document, `Chashma: fix removed and reported, "${record.value}".`);
  if (record.serverId !== undefined) await reportToLibrary(record.serverId);
  await sendReport();
  return true;
}

chrome.runtime.onMessage.addListener(
  (message: ToggleMessage | ReportFixMessage | ReportFocusedMessage, _sender, sendResponse) => {
    if (message?.type === "chashma/toggle") {
      applier.setEnabled(!applier.enabled);
      announce(document, applier.enabled ? "Chashma fixes on." : "Chashma fixes off. The page is back to its original state.");
      if (report) {
        report.fixesEnabled = applier.enabled;
        void sendReport();
      }
      sendResponse({ enabled: applier.enabled });
      return;
    }
    if (message?.type === "chashma/report-fix") {
      void reportFix(message.index).then((ok) => sendResponse({ ok }));
      return true; // answer comes later
    }
    if (message?.type === "chashma/report-focused") {
      const index = applier.indexFor(document.activeElement);
      if (index < 0) {
        announce(document, "Chashma: no fix on this element.");
        sendResponse({ ok: false });
        return;
      }
      void reportFix(index).then((ok) => sendResponse({ ok }));
      return true;
    }
  },
);

main().catch((err) => console.error("[Chashma] failed:", err));
