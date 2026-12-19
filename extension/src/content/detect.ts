// Step 4 of the pipeline: detect what is broken, using axe-core.
// We only run the rules that matter most to screen reader users,
// so the scan is fast and the list is focused on what Chashma can repair.
import axe from "axe-core";
import type { Impact, Issue } from "../shared/types";
import { getSelector, getSnippet } from "../shared/selector";

export const AXE_RULES = [
  "button-name", // buttons with no name
  "label", // form fields with no label
  "select-name", // dropdowns with no label
  "image-alt", // images with no description
  "input-image-alt", // image buttons with no description
  "link-name", // links with no text
  "frame-title", // iframes with no title
  "region", // content outside any page section
  "heading-order", // headings that skip levels
  "document-title", // page has no <title>
  "html-has-lang", // page language not set
  "aria-allowed-attr", // broken ARIA attributes
  "aria-required-attr",
  "aria-valid-attr",
  "aria-valid-attr-value",
  "aria-hidden-focus",
];

/** Run the scan. `exclude` lists selectors to skip, such as Chashma's own live region. */
export async function runAxe(root: Document = document, exclude: string[] = []): Promise<Issue[]> {
  // Ignore any rule id this axe-core version doesn't know, instead of crashing.
  const known = new Set(axe.getRules().map((r) => r.ruleId));
  const rules = AXE_RULES.filter((id) => known.has(id));

  // With only `exclude` given, axe scans the whole document except those parts.
  const context: axe.ElementContext = exclude.length ? { exclude: exclude.map((sel) => [sel]) } : root;
  const results = await axe.run(context, {
    runOnly: { type: "rule", values: rules },
    resultTypes: ["violations"],
  });

  const issues: Issue[] = [];
  for (const violation of results.violations) {
    for (const node of violation.nodes) {
      // node.target is axe's own selector; we resolve it to the real element
      // so every issue uses the same selector style as our custom checks.
      const axeSelector = String(node.target[0]);
      const el = safeQuery(root, axeSelector);
      issues.push({
        source: "axe",
        ruleId: violation.id,
        impact: (node.impact ?? violation.impact ?? "moderate") as Impact,
        help: violation.help,
        selector: el ? getSelector(el) : axeSelector,
        snippet: el ? getSnippet(el) : node.html.slice(0, 160),
      });
    }
  }
  return issues;
}

function safeQuery(root: Document, selector: string): Element | null {
  try {
    return root.querySelector(selector);
  } catch {
    return null;
  }
}
