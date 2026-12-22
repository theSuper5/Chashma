// Our own checks, for problems axe-core does not catch.
//
// Stage 1 ships one check: "fake buttons" — <div>/<span> elements that act like
// buttons or links for mouse users (pointer cursor, click handler) but are not
// real buttons or links, so Tab skips them and screen readers don't list them.
// Example: the exam list on the VTU results home page.
//
// YOUR TURN (Member 1): add a second check here, "fake headings" — text that is
// large and bold but is not marked up as <h1>–<h6> or role="heading".
// See docs/stage-1.md for hints.
import type { Issue } from "../shared/types";
import { hasRealLabel } from "../shared/a11y";
import { getSelector, getSnippet } from "../shared/selector";

/** Elements that keyboard users can already reach and screen readers already announce. */
const NATIVE_INTERACTIVE = "a[href], button, input, select, textarea, summary, label, option, area[href], iframe";

const INTERACTIVE_ROLES = new Set([
  "button", "link", "checkbox", "radio", "tab", "menuitem", "menuitemcheckbox",
  "menuitemradio", "option", "switch", "combobox", "textbox", "slider", "spinbutton", "treeitem",
]);

function isInteractive(el: Element): boolean {
  if (el.matches(NATIVE_INTERACTIVE)) return true;
  const role = el.getAttribute("role");
  return !!role && INTERACTIVE_ROLES.has(role.trim().toLowerCase());
}

function isVisible(el: Element): boolean {
  const rect = el.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return false;
  const style = getComputedStyle(el);
  return style.visibility !== "hidden" && style.display !== "none";
}

/** True if the element looks clickable to a mouse user. */
function looksClickable(el: Element): boolean {
  if (el.hasAttribute("onclick")) return true;
  return getComputedStyle(el).cursor === "pointer";
}

/** The clickable boxes themselves. Stage 2's repair rule uses this list too. */
export function findFakeButtonElements(doc: Document = document): Element[] {
  const found: Element[] = [];
  const all = doc.body ? doc.body.querySelectorAll("*") : [];

  for (const el of Array.from(all)) {
    if (isInteractive(el) || !looksClickable(el) || !isVisible(el)) continue;
    if (el.id === "chashma-live") continue;

    // Skip anything inside a real control: a pointer <span> inside a <button> is fine.
    if (el.parentElement?.closest(NATIVE_INTERACTIVE) || hasInteractiveAncestor(el)) continue;

    // cursor:pointer is inherited, so children of a clickable <div> also look clickable.
    // Only report the outermost one.
    const parent = el.parentElement;
    if (parent && parent !== doc.body && looksClickable(parent) && !isInteractive(parent)) continue;

    // An icon with no text right next to a real link is a duplicate click target for mouse users,
    // not a barrier: keyboard users use the link (e.g. "Read More" + arrow icon on Parivahan).
    if (isRedundantIcon(el)) continue;

    found.push(el);
  }
  return found;
}

function isRedundantIcon(el: Element): boolean {
  const hasText = (el.textContent ?? "").trim() !== "" || el.hasAttribute("title") || el.hasAttribute("aria-label");
  if (hasText) return false;
  const parent = el.parentElement;
  return !!parent && Array.from(parent.querySelectorAll("a[href]")).some((a) => (a.textContent ?? "").trim() !== "");
}

export function findFakeButtons(doc: Document = document): Issue[] {
  return findFakeButtonElements(doc).map((el) => ({
    source: "chashma",
    ruleId: "fake-button",
    impact: "serious",
    help: "Clickable element is not a real button or link, so keyboard and screen reader users cannot reach it",
    selector: getSelector(el),
    snippet: getSnippet(el),
  }));
}

/**
 * Fields whose only name is their placeholder: the example text inside the box. axe-core accepts
 * these, but NVDA then reads "123456" or "DD/MM/YYYY" instead of "Roll Number", and the example
 * disappears as soon as the user starts typing.
 */
const TEXT_FIELDS = "input:not([type]), input[type=text], input[type=email], input[type=tel], input[type=number], input[type=password], input[type=search], input[type=url], input[type=date], textarea";
export function findPlaceholderOnly(doc: Document = document): Issue[] {
  return Array.from(doc.querySelectorAll(TEXT_FIELDS))
    .filter((el) => (el.getAttribute("placeholder") ?? "").trim() !== "" && isVisible(el) && !hasRealLabel(el))
    .map((el) => ({
      source: "chashma" as const,
      ruleId: "placeholder-only",
      impact: "serious" as const,
      help: "Field has no label: the screen reader reads its example text (placeholder) instead of what it is for",
      selector: getSelector(el),
      snippet: getSnippet(el),
    }));
}

function hasInteractiveAncestor(el: Element): boolean {
  let current = el.parentElement;
  while (current) {
    const role = current.getAttribute("role");
    if (role && INTERACTIVE_ROLES.has(role.trim().toLowerCase())) return true;
    current = current.parentElement;
  }
  return false;
}
