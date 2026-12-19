// Popup shown when you click the Chashma icon.
// The popup itself must be accessible too: real headings, lists and a status line,
// so a screen reader user can review the report with H and arrow keys.
import type { Issue, PageReport } from "../shared/types";

const IMPACT_ORDER = ["critical", "serious", "moderate", "minor"];

function el<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, className?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function render(report: PageReport | undefined): void {
  const status = document.getElementById("status")!;
  if (!report) {
    status.textContent = "No report yet. Reload the page, or wait a moment for the scan to finish.";
    return;
  }

  const total = report.issues.length;
  status.textContent = total === 0 ? "No issues found on this page." : `${total} issues found on this page.`;

  document.getElementById("meta")!.hidden = false;
  document.getElementById("pattern")!.textContent = report.pagePattern;
  document.getElementById("fingerprint")!.textContent = report.fingerprint;
  document.getElementById("duration")!.textContent = `${report.durationMs} ms`;

  // Group issues by rule, most serious groups first.
  const groups = new Map<string, Issue[]>();
  for (const issue of report.issues) {
    const list = groups.get(issue.ruleId) ?? [];
    list.push(issue);
    groups.set(issue.ruleId, list);
  }
  const sorted = [...groups.entries()].sort(
    ([, a], [, b]) => IMPACT_ORDER.indexOf(a[0].impact) - IMPACT_ORDER.indexOf(b[0].impact) || b.length - a.length,
  );

  const container = document.getElementById("groups")!;
  container.replaceChildren();
  for (const [ruleId, issues] of sorted) {
    const first = issues[0];
    container.append(el("h2", `${first.help} (${issues.length})`));
    const meta = el("p");
    meta.append(el("span", first.impact, `impact impact-${first.impact}`), document.createTextNode(` · rule: ${ruleId} · ${first.source}`));
    container.append(meta);

    const list = el("ul");
    for (const issue of issues.slice(0, 10)) {
      const item = el("li");
      item.append(el("code", issue.selector));
      list.append(item);
    }
    if (issues.length > 10) list.append(el("li", `…and ${issues.length - 10} more (see the DevTools console)`));
    container.append(list);
  }
}

async function load(): Promise<void> {
  // ?tabId=123 lets automated tests open the popup as a normal page for a given tab.
  const forced = new URLSearchParams(location.search).get("tabId");
  const [tab] = forced ? [{ id: Number(forced) }] : await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id === undefined) return render(undefined);
  const key = `report:${tab.id}`;
  const stored = await chrome.storage.session.get(key);
  render(stored[key] as PageReport | undefined);
}

load();
