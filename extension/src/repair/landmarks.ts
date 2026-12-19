// Repair rule 5: mark the main content area.
//
// Problem: without a "main" landmark, a screen reader user must listen to the
// header and menus on every page. With one, NVDA's D key (or Insert + F7 >
// Landmarks) jumps straight to the form.
// Fix (cautious): only when the page has no main area AND has exactly one form
// (not counting a search box), mark the form's container as role="main".
import type { FixApplier } from "./applier";

export function repairMainLandmark(doc: Document, applier: FixApplier): void {
  if (doc.querySelector("main, [role=main]")) return;
  // A small search box in the header doesn't count: we want the page's own form.
  const forms = Array.from(doc.querySelectorAll("form")).filter((f) => !isSearchForm(f));
  if (forms.length !== 1) return;

  const container = forms[0].parentElement;
  if (!container || container === doc.body || container === doc.documentElement) return;
  if (container.hasAttribute("role")) return; // never override an existing role

  applier.apply(container, { role: "main" }, { type: "landmark", value: "main", method: "single-form-container" });
}

// Repair rule 6: mark the search form, so NVDA can jump to it (D key / landmarks list).
const SEARCH_WORD = /search|keys|query|^q$/i;

function looksLikeSearchInput(input: Element): boolean {
  if (input.getAttribute("type") === "search") return true;
  const words = ["name", "id", "placeholder", "aria-label", "title"].map((a) => input.getAttribute(a) ?? "");
  return words.some((w) => SEARCH_WORD.test(w.trim()));
}

/** A search form has one or two fields, and one of them looks like search. */
function isSearchForm(form: Element): boolean {
  const fields = form.querySelectorAll("input:not([type=hidden]):not([type=submit]):not([type=button]), select, textarea");
  if (fields.length === 0 || fields.length > 2) return false;
  return Array.from(fields).some(looksLikeSearchInput);
}

export function repairSearchLandmark(doc: Document, applier: FixApplier): void {
  if (doc.querySelector("search, [role=search]")) return;
  doc.querySelectorAll("form").forEach((form) => {
    if (form.hasAttribute("role") || !isSearchForm(form)) return;
    applier.apply(form, { role: "search" }, { type: "landmark", value: "search", method: "search-form" });
  });
}

// Repair rule 7: mark the site header as the banner.
// Cautious: only if the page has no banner yet, only an element whose id or class
// says "header", near the top of the page, and not containing the main content.
const HEADER_WORD = /header|masthead|top-?bar/i;

function hasBanner(doc: Document): boolean {
  if (doc.querySelector("[role=banner]")) return true;
  // A <header> counts as the banner unless it sits inside an article, section, main, nav or aside.
  return Array.from(doc.querySelectorAll("header")).some((h) => !h.parentElement?.closest("article, section, main, nav, aside, [role=main]"));
}

export function repairBannerLandmark(doc: Document, applier: FixApplier): void {
  if (hasBanner(doc)) return;
  const candidates = Array.from(doc.body.querySelectorAll("[id], [class]")).filter((el) => {
    const words = `${el.id} ${el.getAttribute("class") ?? ""}`;
    if (!HEADER_WORD.test(words) || el.hasAttribute("role")) return false;
    if (/^(h[1-6]|th|thead|tr|td)$/i.test(el.tagName)) return false; // "table-header", "page-header" headings
    if (el.closest("main, nav, footer, form, [role=main], [role=navigation], [role=contentinfo]")) return false;
    if (el.querySelector("main, [role=main]")) return false;
    const r = el.getBoundingClientRect();
    return r.height > 0 && r.top + window.scrollY < 200;
  });
  // Outermost candidate wins: skip any that sits inside another candidate.
  const outer = candidates.find((el) => !candidates.some((other) => other !== el && other.contains(el)));
  if (!outer) return;
  applier.apply(outer, { role: "banner" }, { type: "landmark", value: "banner", method: "header-class" });
}
