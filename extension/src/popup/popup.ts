// Popup shown when you click the Chashma icon.
// The popup itself must be accessible too: real headings, lists, a real button
// and a status line, so a screen reader user can review it with H, Tab and arrows.
import type { FixRecord, Issue, PageReport, ReportFixMessage, ToggleMessage } from "../shared/types";

const IMPACT_ORDER = ["critical", "serious", "moderate", "minor"];
const FIX_NAMES: Record<FixRecord["type"], string> = {
  label: "Field label",
  "fake-button": "Clickable box made a button",
  "link-name": "Icon link named",
  "decorative-image": "Decorative image hidden",
  landmark: "Page area marked",
  heading: "Heading marked",
  "image-alt": "Image described",
};

let tabId: number | undefined;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, className?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

const byId = (id: string) => document.getElementById(id)!;

function renderFixes(fixes: FixRecord[]): void {
  const list = byId("fix-list");
  list.replaceChildren();
  fixes.forEach((fix, index) => {
    if (fix.removed) return;
    const item = el("li");
    const percent = fix.confidence !== undefined ? `, ${Math.round(fix.confidence * 100)}%` : "";
    const fromAi = fix.method.startsWith("ai-");
    const origin =
      fix.source === "ai"
        ? `AI suggestion${percent}`
        : fix.source === "library"
          ? `from library${fromAi ? ", AI suggestion" : ""}, ${fix.status ?? "suggested"}`
          : fix.method;
    item.append(el("strong", FIX_NAMES[fix.type]), document.createTextNode(`: ${fix.value} `), el("span", `(${origin})`, "hint"), document.createTextNode(" "));
    const button = el("button", "Report wrong", "small");
    button.type = "button";
    // A unique name for each button, so a screen reader user knows which fix it reports.
    button.setAttribute("aria-label", `Report wrong fix: ${FIX_NAMES[fix.type]}, ${fix.value}`);
    button.addEventListener("click", () => sendToPage({ type: "chashma/report-fix", index }));
    item.append(button);
    list.append(item);
  });
  byId("fixes").hidden = fixes.every((f) => f.removed);
}

function renderAi(report: PageReport): void {
  const ai = report.ai;
  const line = byId("ai");
  if (ai.state === "off") line.textContent = "AI suggestions: switched off.";
  else if (ai.state === "unavailable") line.textContent = "AI suggestions: unavailable right now (the fix library did not answer, or AI is not set up on it).";
  else if (ai.asked === 0) line.textContent = "AI suggestions: nothing needed on this page.";
  else
    line.textContent = `AI suggestions: ${ai.asked} elements needed one. ${ai.labelled} new, ${ai.cached} from the library, ${ai.skipped} left alone (AI not sure).`;
}

function renderLibrary(report: PageReport): void {
  const lib = report.library;
  const line = byId("library");
  if (lib.state === "offline") {
    line.textContent = "Fix library: did not answer in time. Chashma repaired this page on its own and will try again on the next page.";
    return;
  }
  const parts = [`${lib.reused} fixes reused`, `${lib.saved} new saved`];
  if (lib.notFound) parts.push(`${lib.notFound} not applied (element not found)`);
  if (lib.stale) parts.push(`${lib.stale} saved for an older layout`);
  line.textContent = `Fix library: connected. ${parts.join(", ")}.`;
}

function renderIssues(issues: Issue[]): void {
  const groups = new Map<string, Issue[]>();
  for (const issue of issues) {
    const list = groups.get(issue.ruleId) ?? [];
    list.push(issue);
    groups.set(issue.ruleId, list);
  }
  const sorted = [...groups.entries()].sort(
    ([, a], [, b]) => IMPACT_ORDER.indexOf(a[0].impact) - IMPACT_ORDER.indexOf(b[0].impact) || b.length - a.length,
  );

  const container = byId("groups");
  container.replaceChildren();
  for (const [ruleId, group] of sorted) {
    const first = group[0];
    container.append(el("h3", `${first.help} (${group.length})`));
    const meta = el("p");
    meta.append(el("span", first.impact, `impact impact-${first.impact}`), document.createTextNode(` · rule: ${ruleId} · ${first.source}`));
    container.append(meta);
    const list = el("ul");
    for (const issue of group.slice(0, 10)) {
      const item = el("li");
      item.append(el("code", issue.selector));
      list.append(item);
    }
    if (group.length > 10) list.append(el("li", `…and ${group.length - 10} more (see the DevTools console)`));
    container.append(list);
  }
  byId("groups-section").hidden = issues.length === 0;
}

function render(report: PageReport | undefined): void {
  const status = byId("status");
  if (!report) {
    status.textContent = "No report yet. Reload the page, or wait a moment for the scan to finish.";
    return;
  }

  const left = report.fixesEnabled ? report.issuesAfter : report.issues;
  const active = report.fixes.filter((f) => !f.removed).length;
  const fixesText = active === 1 ? "1 fix" : `${active} fixes`;
  const problemsText = left.length === 1 ? "1 problem" : `${left.length} problems`;
  status.textContent = report.fixesEnabled
    ? `${fixesText} applied. ${problemsText} left.`
    : `Fixes are off. ${problemsText} on the original page.`;

  byId("summary").hidden = false;
  byId("before").textContent = String(report.issues.length);
  byId("after").textContent = String(report.issuesAfter.length);
  byId("fixcount").textContent = String(active);
  byId("toggle").textContent = report.fixesEnabled ? "Turn fixes off" : "Turn fixes on";

  renderLibrary(report);
  renderAi(report);
  renderFixes(report.fixesEnabled ? report.fixes : []);
  renderIssues(left);

  byId("meta").hidden = false;
  byId("pattern").textContent = report.pagePattern;
  byId("fingerprint").textContent = report.fingerprint;
  byId("duration").textContent = `${report.durationMs} ms`;
}

async function load(): Promise<void> {
  // ?tabId=123 lets automated tests open the popup as a normal page for a given tab.
  const forced = new URLSearchParams(location.search).get("tabId");
  const [tab] = forced ? [{ id: Number(forced) }] : await chrome.tabs.query({ active: true, currentWindow: true });
  tabId = tab?.id;
  if (tabId === undefined) return render(undefined);
  const key = `report:${tabId}`;
  const stored = await chrome.storage.session.get(key);
  render(stored[key] as PageReport | undefined);
}

async function sendToPage(message: ToggleMessage | ReportFixMessage): Promise<void> {
  if (tabId === undefined) return;
  try {
    await chrome.tabs.sendMessage(tabId, message);
  } catch {
    byId("status").textContent = "Could not reach the page. Reload it and try again.";
    return;
  }
  // Give the background worker a moment to store the updated report.
  setTimeout(load, 250);
}

byId("toggle").addEventListener("click", () => sendToPage({ type: "chashma/toggle" }));

// AI setting: stored in this browser only; applies from the next page load.
const aiBox = byId("ai-enabled") as HTMLInputElement;
chrome.storage.local.get("aiEnabled").then(({ aiEnabled }) => {
  aiBox.checked = aiEnabled !== false;
});
aiBox.addEventListener("change", () => {
  void chrome.storage.local.set({ aiEnabled: aiBox.checked });
  byId("ai").textContent = aiBox.checked ? "AI suggestions switched on. Reload the page to use them." : "AI suggestions switched off from the next page load.";
});

load();
