// Step 6a: which elements still need a name after the rules? Those go to the AI.
//
//  - link-name:   links and buttons with no name and no clue (icon fonts, SVG icons)
//  - fake-button: clickable boxes with no text at all
//  - image-alt:   meaningful-looking images with no alt attribute, and image buttons
//
// Anything Chashma already fixed is skipped, and at most MAX_PER_PAGE elements are sent,
// to keep the page fast and AI costs low.
import type { FixApplier } from "../repair/applier";
import { findFakeButtonElements } from "../content/customChecks";
import { hasAccessibleName, isVisible } from "../shared/a11y";

export type AiFixType = "link-name" | "fake-button" | "image-alt";

export interface Candidate {
  el: Element;
  type: AiFixType;
}

export const MAX_PER_PAGE = 20;
const MIN_IMAGE_SIZE = 16; // smaller images are almost always spacers or bullets

export function findAiCandidates(doc: Document, applier: FixApplier): Candidate[] {
  const out: Candidate[] = [];
  const seen = new Set<Element>();
  const add = (el: Element, type: AiFixType) => {
    if (seen.has(el) || applier.has(el) || out.length >= MAX_PER_PAGE) return;
    seen.add(el);
    out.push({ el, type });
  };

  doc.querySelectorAll("input[type=image]").forEach((el) => {
    if (isVisible(el) && !hasAccessibleName(el)) add(el, "image-alt");
  });

  doc.querySelectorAll("a[href], button, [role=button], [role=link]").forEach((el) => {
    if (isVisible(el) && !hasAccessibleName(el)) add(el, "link-name");
  });

  for (const el of findFakeButtonElements(doc)) {
    if ((el.textContent ?? "").trim() === "" && !hasAccessibleName(el)) add(el, "fake-button");
  }

  doc.querySelectorAll("img:not([alt])").forEach((img) => {
    if (!isVisible(img)) return;
    const r = img.getBoundingClientRect();
    if (r.width < MIN_IMAGE_SIZE || r.height < MIN_IMAGE_SIZE) return;
    // Inside a control that has a name: decoration, handled by the rules.
    const control = img.closest("a[href], button, [role=button], [role=link]");
    if (control && hasAccessibleName(control)) return;
    add(img, "image-alt");
  });

  return out;
}
