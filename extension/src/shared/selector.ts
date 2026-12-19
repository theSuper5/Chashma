// Builds a CSS selector that points at one element.
// Stage 1 uses it for reporting; later stages store several locators per fix
// (see docs/stage-1.md, "What comes next").

function escapeId(id: string): string {
  return typeof CSS !== "undefined" && CSS.escape ? CSS.escape(id) : id.replace(/([^\w-])/g, "\\$1");
}

export function getSelector(el: Element, maxDepth = 6): string {
  const parts: string[] = [];
  let current: Element | null = el;

  while (current && current.nodeType === Node.ELEMENT_NODE && parts.length < maxDepth) {
    const doc: Document = current.ownerDocument;

    // A unique id is the most stable anchor, so stop there.
    if (current.id && doc.querySelectorAll(`#${escapeId(current.id)}`).length === 1) {
      parts.unshift(`#${escapeId(current.id)}`);
      break;
    }

    const tag = current.tagName.toLowerCase();
    if (tag === "html" || tag === "body") {
      parts.unshift(tag);
      break;
    }

    // Position among siblings with the same tag name: div:nth-of-type(3)
    let index = 1;
    let sibling = current.previousElementSibling;
    while (sibling) {
      if (sibling.tagName === current.tagName) index++;
      sibling = sibling.previousElementSibling;
    }
    parts.unshift(`${tag}:nth-of-type(${index})`);
    current = current.parentElement;
  }

  return parts.join(" > ");
}

/** First part of an element's HTML, for logs. */
export function getSnippet(el: Element, max = 160): string {
  const html = el.outerHTML.replace(/\s+/g, " ").trim();
  return html.length > max ? `${html.slice(0, max)}…` : html;
}
