// Repair rule 1: link form fields to their visible label text.
//
// Problem: "Enter USN" is written next to the box, but nothing connects the two,
// so NVDA says "edit, blank".
// Fix: find the text a sighted person would read as the label (left on the same
// line, or just above), and point the field at it with aria-labelledby.
// The real on-page text is reused, so if the site changes the wording, so does the label.
import type { FixApplier } from "./applier";
import { cleanLabelText } from "./clues";
import { hasAccessibleName, isVisible } from "../shared/a11y";

const FIELDS = "input:not([type=hidden]):not([type=submit]):not([type=reset]):not([type=button]):not([type=image]), select, textarea";
const CONTROLS = "input, select, textarea, button";

/** Max distances in CSS pixels. Wider than this and the text probably belongs to something else. */
const MAX_LEFT_GAP = 220;
const MAX_ABOVE_GAP = 48;

/** Elements whose own text (not their children's) could be a label. */
function candidateTexts(scope: Element): Element[] {
  const out: Element[] = [];
  scope.querySelectorAll("*").forEach((el) => {
    if (el.matches(CONTROLS) || el.closest("button, a, select, option, script, style")) return;
    const ownText = Array.from(el.childNodes)
      .filter((n) => n.nodeType === Node.TEXT_NODE)
      .map((n) => n.textContent ?? "")
      .join(" ");
    const text = cleanLabelText(ownText);
    if (text && text.length <= 60 && isVisible(el)) out.push(el);
  });
  return out;
}

/** Search area: the field's form, or a few levels of its containers. */
function scopeFor(field: Element): Element {
  const form = field.closest("form, fieldset, table");
  if (form) return form;
  let scope: Element = field;
  for (let i = 0; i < 3 && scope.parentElement && scope.parentElement !== document.body; i++) {
    scope = scope.parentElement;
  }
  return scope;
}

interface Match {
  el: Element;
  method: "layout-left" | "layout-above";
  distance: number;
}

function findVisualLabel(field: Element): Match | null {
  const box = field.getBoundingClientRect();
  const midY = box.top + box.height / 2;
  let best: Match | null = null;

  for (const el of candidateTexts(scopeFor(field))) {
    const r = el.getBoundingClientRect();
    let match: Match | null = null;

    // Left of the field, on the same line.
    if (r.right <= box.left + 4 && r.top <= midY && r.bottom >= midY) {
      const gap = box.left - r.right;
      if (gap <= MAX_LEFT_GAP) match = { el, method: "layout-left", distance: gap };
    }
    // Just above the field, overlapping it horizontally.
    if (!match && r.bottom <= box.top + 4 && r.left < box.right && r.right > box.left) {
      const gap = box.top - r.bottom;
      if (gap <= MAX_ABOVE_GAP) match = { el, method: "layout-above", distance: gap };
    }
    if (match && (!best || match.distance < best.distance)) best = match;
  }
  return best;
}

export function repairLabels(doc: Document, applier: FixApplier): void {
  doc.querySelectorAll(FIELDS).forEach((field) => {
    if (!isVisible(field) || hasAccessibleName(field)) return;
    const match = findVisualLabel(field);
    if (!match) return; // left for Stage 4 (AI)

    const id = applier.ensureId(match.el);
    applier.apply(field, { "aria-labelledby": id }, {
      type: "label",
      value: cleanLabelText(match.el.textContent ?? ""),
      method: match.method,
    });
  });
}
