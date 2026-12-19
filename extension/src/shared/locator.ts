// Locators: several independent ways to find the same element again on a later visit.
//
// A saved fix is applied only when at least two locators agree on the same element,
// and, if the element had an id, attributes or text, at least one of those agrees
// (the two position-based locators, CSS path and XPath, break together, so they
// can't be the only evidence). Content that matches several elements only counts
// for the one the position points to.
import { getSelector } from "./selector";

export interface Locator {
  css: string;
  xpath?: string;
  id?: string;
  tag: string;
  /** The element's own visible text, if short */
  text?: string;
  /** Stable attributes: name, type, class, role, title, placeholder, href, alt, src */
  attrs: Record<string, string>;
}

const LOCATOR_ATTRS = ["name", "type", "class", "role", "title", "placeholder", "href", "alt", "src"];

function xpathOf(el: Element): string {
  const parts: string[] = [];
  for (let node: Element | null = el; node && node.nodeType === Node.ELEMENT_NODE; node = node.parentElement) {
    let index = 1;
    for (let sib = node.previousElementSibling; sib; sib = sib.previousElementSibling) {
      if (sib.tagName === node.tagName) index++;
    }
    parts.unshift(`${node.tagName.toLowerCase()}[${index}]`);
  }
  return "/" + parts.join("/");
}

/** Remove anything after "?" or "#", and data: URIs: they can carry tokens or be huge. */
function safeUrl(value: string): string {
  if (value.startsWith("data:")) return "";
  return value.split(/[?#]/)[0].slice(0, 200);
}

const own = (el: Element) => (el.textContent ?? "").replace(/\s+/g, " ").trim();

/** Build a locator. Call this BEFORE changing the element, so role/title are the page's own. */
export function buildLocator(el: Element): Locator {
  const doc = el.ownerDocument;
  const attrs: Record<string, string> = {};
  for (const name of LOCATOR_ATTRS) {
    const raw = el.getAttribute(name);
    if (raw === null) continue;
    const value = name === "href" || name === "src" ? safeUrl(raw) : raw.slice(0, 200);
    if (value) attrs[name] = value;
  }
  const text = own(el);
  const idIsStable = el.id && !el.id.startsWith("chashma-") && doc.querySelectorAll(`#${CSS.escape(el.id)}`).length === 1;
  return {
    css: getSelector(el, 8),
    xpath: xpathOf(el),
    id: idIsStable ? el.id : undefined,
    tag: el.tagName.toLowerCase(),
    text: text && text.length <= 120 ? text : undefined,
    attrs,
  };
}

function attrSelector(loc: Locator): string | null {
  const keys = Object.keys(loc.attrs).filter((k) => k !== "href" && k !== "src");
  if (keys.length === 0) return null;
  return loc.tag + keys.map((k) => `[${k}="${CSS.escape(loc.attrs[k])}"]`).join("");
}

/** Find the element a locator describes, or null if the evidence is not strong enough. */
export function findByLocator(doc: Document, loc: Locator): Element | null {
  const votes = new Map<Element, { total: number; strong: number }>();
  const vote = (el: Element | null | undefined, strong: boolean) => {
    if (!el || el.tagName.toLowerCase() !== loc.tag) return;
    const v = votes.get(el) ?? { total: 0, strong: 0 };
    v.total++;
    if (strong) v.strong++;
    votes.set(el, v);
  };

  // Position-based (weak: they break together)
  try {
    vote(doc.querySelector(loc.css), false);
  } catch {
    /* invalid selector on this page */
  }
  if (loc.xpath) {
    try {
      vote(doc.evaluate(loc.xpath, doc, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null).singleNodeValue as Element, false);
    } catch {
      /* invalid xpath */
    }
  }

  // Content-based (strong). If content matches exactly one element, that is a vote.
  // If it matches several (three identical arrow icons), it still confirms the element
  // the position points to, as long as that element is one of them.
  const positional = new Set(votes.keys());
  const confirm = (matches: Element[]) => {
    if (matches.length === 1) vote(matches[0], true);
    else for (const el of matches) if (positional.has(el)) vote(el, true);
  };
  if (loc.id) vote(doc.getElementById(loc.id), true);
  const sel = attrSelector(loc);
  if (sel) {
    try {
      confirm(Array.from(doc.querySelectorAll(sel)));
    } catch {
      /* ignore */
    }
  }
  if (loc.text) {
    confirm(Array.from(doc.getElementsByTagName(loc.tag)).filter((el) => own(el) === loc.text));
  }

  const hasStrongInfo = !!(loc.id || sel || loc.text);
  let best: Element | null = null;
  let bestVotes = 0;
  for (const [el, v] of votes) {
    if (v.total < 2) continue;
    if (hasStrongInfo && v.strong < 1) continue;
    if (v.total > bestVotes) {
      best = el;
      bestVotes = v.total;
    }
  }
  return best;
}
