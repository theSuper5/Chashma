// Popup shown when you click the Chashma icon.
// The popup itself must be accessible too: real headings, lists, a real button
// and a status line, so a screen reader user can review it with H, Tab and arrows.
import type { FixRecord, Issue, PageReport, ToggleMessage } from "../shared/types";

const IMPACT_ORDER = ["critical", "serious", "moderate", "minor"];
const FIX_NAMES: Record<FixRecord["type"], string> = {
  label: "Field label",
  "fake-button": "Clickable box made a button",
  "link-name": "Icon link named",
  "decorative-image": "Decorative image hidden",
  landmark: "Main area marked",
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
  for (const fix of fixes) {
    const item = el("li");
    item.append(el("strong", FIX_NAMES[fix.type]), document.createTextNode(`: ${fix.value} `), el("span", `(${fix.method})`, "hint"));
    list.append(item);
  }
  byId("fixes").hidden = fixes.length === 0;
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
  status.textContent = report.fixesEnabled
    ? `${report.fixes.length} fixes applied. ${left.length} problems left.`
    : `Fixes are off. ${left.length} problems on the original page.`;

  byId("summary").hidden = false;
  byId("before").textContent = String(report.issues.length);
  byId("after").textContent = String(report.issuesAfter.length);
  byId("fixcount").textContent = String(report.fixes.length);
  byId("toggle").textContent = report.fixesEnabled ? "Turn fixes off" : "Turn fixes on";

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

byId("toggle").addEventListener("click", async () => {
  if (tabId === undefined) return;
  const message: ToggleMessage = { type: "chashma/toggle" };
  try {
    await chrome.tabs.sendMessage(tabId, message);
  } catch {
    byId("status").textContent = "Could not reach the page. Reload it and try again.";
    return;
  }
  // Give the background worker a moment to store the updated report.
  setTimeout(load, 150);
});

load();
