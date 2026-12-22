// Small helpers that answer: "would a screen reader have a name to read for this element?"
// This is a simplified version of the browser's accessible-name calculation,
// good enough to decide whether Chashma should step in.

const clean = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();

function textFromIds(doc: Document, ids: string): string {
  return clean(
    ids
      .split(/\s+/)
      .map((id) => doc.getElementById(id)?.textContent ?? "")
      .join(" "),
  );
}

/** Text a screen reader would get from inside an element (its text plus image alt text). */
export function innerName(el: Element): string {
  let text = clean(el.textContent);
  el.querySelectorAll("img[alt]").forEach((img) => {
    text += " " + clean(img.getAttribute("alt"));
  });
  el.querySelectorAll("svg title").forEach((t) => {
    text += " " + clean(t.textContent);
  });
  return clean(text);
}

/** True if the element already has a non-empty accessible name. */
export function hasAccessibleName(el: Element): boolean {
  const doc = el.ownerDocument;
  if (clean(el.getAttribute("aria-label"))) return true;
  const labelledBy = el.getAttribute("aria-labelledby");
  if (labelledBy && textFromIds(doc, labelledBy)) return true;
  if (clean(el.getAttribute("title"))) return true;

  if (el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement) {
    if (el.labels && Array.from(el.labels).some((l) => clean(l.textContent))) return true;
    if ("placeholder" in el && clean(el.placeholder)) return true;
    if (el instanceof HTMLInputElement && ["submit", "reset", "button"].includes(el.type)) {
      return !!clean(el.value) || el.type !== "button";
    }
    if (el instanceof HTMLInputElement && el.type === "image") return !!clean(el.alt);
    return false;
  }

  return !!innerName(el);
}

/**
 * True if a form field has a REAL label: from aria-label, aria-labelledby, a <label> or a title.
 * The placeholder does not count. Chrome falls back to it when there is no label, so NVDA reads the
 * example inside the box ("123456", "DD/MM/YYYY") instead of what the box is for ("Roll Number").
 * For anything that is not a form field this is the same as hasAccessibleName.
 */
export function hasRealLabel(el: Element): boolean {
  if (!(el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement)) {
    return hasAccessibleName(el);
  }
  const doc = el.ownerDocument;
  if (clean(el.getAttribute("aria-label"))) return true;
  const labelledBy = el.getAttribute("aria-labelledby");
  if (labelledBy && textFromIds(doc, labelledBy)) return true;
  if (clean(el.getAttribute("title"))) return true;
  if (el.labels && Array.from(el.labels).some((l) => clean(l.textContent))) return true;
  if (el instanceof HTMLInputElement && ["submit", "reset", "button", "image"].includes(el.type)) return hasAccessibleName(el);
  return false;
}

export function isVisible(el: Element): boolean {
  const rect = el.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return false;
  const style = getComputedStyle(el);
  return style.visibility !== "hidden" && style.display !== "none";
}
