// Repair rule 1: link form fields to their visible label text.
//
// Problem: "Enter USN" is written on or next to the box, but nothing connects the two,
// so NVDA says "edit, blank".
// Fix: find the text a sighted person would read as the label, and point the field at
// it with aria-labelledby. The real on-page text is reused, so if the site changes the
// wording, so does the label.
//
// Where a label can sit, best first:
//   overlay  text drawn ON the box (a "floating label" or fake placeholder, as on the
//            VTU results form)
//   left     on the same line, up to 220 px to the left
//   above    up to 48 px above, overlapping the box horizontally, with no other field
//            in between
//   right    checkboxes and radio buttons only: up to 40 px to the right, on the same
//            line ("[ ] I have read and understood the guidelines", as on the National
//            Scholarship Portal). Their text may be long, up to 200 characters, and may
//            wrap: its FIRST line is what sits beside the box.
//            Text ABOVE a checkbox or radio is never used: there it is the question for
//            the whole group ("I agree to the following:", "Gender"), not the box's name.
//
// Safety: a wrong label is worse than none, because a blind user would type the wrong
// thing into the box. So each piece of text may label at most ONE field, and every
// visible field, even one that already has a name, competes for the text around it.
// The closest pairs are settled first. Example: "Enter USN" is drawn on the USN box,
// so it belongs to that box and can never be given to the captcha box below it.
import type { FixApplier } from "./applier";
import { cleanLabelText } from "./clues";
import { hasAccessibleName, isVisible } from "../shared/a11y";

const FIELDS = "input:not([type=hidden]):not([type=submit]):not([type=reset]):not([type=button]):not([type=image]), select, textarea";
const CONTROLS = "input, select, textarea, button";

/** Max distances in CSS pixels. Wider than this and the text probably belongs to something else. */
const MAX_LEFT_GAP = 220;
const MAX_ABOVE_GAP = 48;
const MAX_RIGHT_GAP = 40;
/** Label text length: short for boxes, longer for the sentence beside a checkbox. */
const MAX_LABEL = 60;
const MAX_TICK_LABEL = 200;
/** Text counts as drawn on the box when at least this share of it lies inside the box. */
const OVERLAY_SHARE = 0.5;

type Method = "layout-overlay" | "layout-left" | "layout-above" | "layout-right";

interface Match {
  field: Element;
  el: Element;
  method: Method;
  /** Lower is better. Overlay beats everything; then the smallest gap. */
  score: number;
}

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
    if (text && text.length <= MAX_TICK_LABEL && isVisible(el)) out.push(el);
  });
  return out;
}

/** Search area: the field's form, or a few levels of its containers. */
function scopeFor(field: Element): Element {
  const form = field.closest("form, fieldset, table");
  if (form) return form;
  let scope: Element = field;
  for (let i = 0; i < 3 && scope.parentElement && scope.parentElement !== field.ownerDocument.body; i++) {
    scope = scope.parentElement;
  }
  return scope;
}

/** Is another field sitting between this text (above) and this field? Then the text is not ours. */
function fieldInBetween(text: DOMRect, box: DOMRect, field: Element, all: Map<Element, DOMRect>): boolean {
  for (const [other, r] of all) {
    if (other === field) continue;
    const overlapsX = r.left < box.right && r.right > box.left;
    if (overlapsX && r.top >= text.bottom - 4 && r.bottom <= box.top + 4) return true;
  }
  return false;
}

/** Checkboxes and radio buttons: their label is usually the text to their right. */
function isTick(field: Element): boolean {
  return field instanceof HTMLInputElement && (field.type === "checkbox" || field.type === "radio");
}

function matchesFor(field: Element, box: DOMRect, all: Map<Element, DOMRect>, texts: Element[]): Match[] {
  const out: Match[] = [];
  const midY = box.top + box.height / 2;
  const tick = isTick(field);
  for (const el of texts) {
    const r = el.getBoundingClientRect();
    const area = r.width * r.height;
    if (area <= 0) continue;
    if (!tick && cleanLabelText(el.textContent ?? "").length > MAX_LABEL) continue;

    // Drawn on top of the box: a floating label or fake placeholder.
    const ix = Math.max(0, Math.min(r.right, box.right) - Math.max(r.left, box.left));
    const iy = Math.max(0, Math.min(r.bottom, box.bottom) - Math.max(r.top, box.top));
    if (ix * iy >= OVERLAY_SHARE * area) {
      out.push({ field, el, method: "layout-overlay", score: -1 });
      continue;
    }
    // Checkbox or radio: text just to the right, on the same line. Preferred over the left.
    // Wrapped text spans several lines, so look at its first line only.
    const first = el.getClientRects()[0] ?? r;
    if (tick && first.left >= box.right - 4 && first.top <= midY && first.bottom >= midY) {
      const gap = first.left - box.right;
      if (gap <= MAX_RIGHT_GAP) out.push({ field, el, method: "layout-right", score: gap });
      continue;
    }
    // Left of the field, on the same line.
    if (r.right <= box.left + 4 && r.top <= midY && r.bottom >= midY) {
      const gap = box.left - r.right;
      if (gap <= MAX_LEFT_GAP) out.push({ field, el, method: "layout-left", score: tick ? gap + 2 : gap });
      continue;
    }
    // Just above the field, overlapping it horizontally, nothing in between. Not for checkboxes
    // and radios: text above them is the group's question.
    if (!tick && r.bottom <= box.top + 4 && r.left < box.right && r.right > box.left) {
      const gap = box.top - r.bottom;
      if (gap <= MAX_ABOVE_GAP && !fieldInBetween(r, box, field, all)) {
        out.push({ field, el, method: "layout-above", score: gap });
      }
    }
  }
  return out;
}

/**
 * Pair fields with label texts, one to one, closest pairs first (a greedy matching).
 * Fields that already have a name take part too, so they keep "their" text.
 */
export function pairLabels(doc: Document): Map<Element, Match> {
  const fields = Array.from(doc.querySelectorAll(FIELDS)).filter(isVisible);
  const boxes = new Map(fields.map((f) => [f, f.getBoundingClientRect()] as const));
  const textsByScope = new Map<Element, Element[]>();

  const all: Match[] = [];
  for (const field of fields) {
    const scope = scopeFor(field);
    let texts = textsByScope.get(scope);
    if (!texts) {
      texts = candidateTexts(scope);
      textsByScope.set(scope, texts);
    }
    all.push(...matchesFor(field, boxes.get(field)!, boxes, texts));
  }

  all.sort((a, b) => a.score - b.score);
  const usedText = new Set<Element>();
  const result = new Map<Element, Match>();
  for (const m of all) {
    if (result.has(m.field) || usedText.has(m.el)) continue;
    result.set(m.field, m);
    usedText.add(m.el);
  }
  return result;
}

/** A dropdown whose first option is a prompt ("Select slot", "-- Choose --") can be named by it. */
function promptOption(select: HTMLSelectElement): string {
  const first = select.options[0];
  if (!first) return "";
  const text = cleanLabelText(first.textContent ?? "");
  if (!text || text.length > 60) return "";
  const looksLikePrompt = first.value === "" || first.disabled || /^[\s\-–—*]*(select|choose|please)\b/i.test(text);
  return looksLikePrompt ? text : "";
}

/**
 * One-digit boxes in a row ("Enter OTP" over six small boxes, PIN or date parts): one piece of text
 * names the whole row, so each box gets "Enter OTP, digit 3 of 6". Found by shape: at least four
 * small text boxes (each at most 80 px wide) side by side, in the same area of the page.
 */
const DIGIT_TYPES = new Set(["text", "tel", "number", "password", ""]);
function digitRows(fields: Element[]): Element[][] {
  const rows = new Map<string, Element[]>();
  const scopes = new Map<Element, number>();
  for (const f of fields) {
    if (!(f instanceof HTMLInputElement) || !DIGIT_TYPES.has(f.getAttribute("type") ?? "")) continue;
    const r = f.getBoundingClientRect();
    if (r.width > 80) continue;
    const scope = scopeFor(f);
    if (!scopes.has(scope)) scopes.set(scope, scopes.size);
    const key = `${scopes.get(scope)}:${Math.round(r.top / 6)}`;
    rows.set(key, [...(rows.get(key) ?? []), f]);
  }
  return Array.from(rows.values())
    .filter((row) => row.length >= 4)
    .map((row) => row.sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left));
}

export function repairLabels(doc: Document, applier: FixApplier): void {
  const fields = Array.from(doc.querySelectorAll(FIELDS)).filter(isVisible);
  const needName = (f: Element) => !hasAccessibleName(f) && !applier.has(f);
  if (!fields.some(needName)) return; // nothing to do: skip the layout work (this runs again on every page change)
  const pairs = pairLabels(doc);

  // Rows of one-digit boxes first, so the row's text names every box, not just one.
  for (const row of digitRows(fields)) {
    const text = row.map((f) => pairs.get(f)).find((m) => m && m.method !== "layout-overlay");
    const label = text ? cleanLabelText(text.el.textContent ?? "") : "";
    if (!label) continue;
    row.forEach((box, i) => {
      if (!needName(box)) return;
      const value = `${label}, digit ${i + 1} of ${row.length}`;
      applier.apply(box, { "aria-label": value }, { type: "label", value, method: "digit-row" });
    });
  }

  doc.querySelectorAll(FIELDS).forEach((field) => {
    if (!isVisible(field) || hasAccessibleName(field) || applier.has(field)) return;
    const match = pairs.get(field);
    if (match) {
      const id = applier.ensureId(match.el);
      applier.apply(field, { "aria-labelledby": id }, {
        type: "label",
        value: cleanLabelText(match.el.textContent ?? ""),
        method: match.method,
      });
      return;
    }
    if (field instanceof HTMLSelectElement) {
      const prompt = promptOption(field);
      if (prompt) applier.apply(field, { "aria-label": prompt }, { type: "label", value: prompt, method: "first-option" });
    }
    // Anything else is left alone: no label is better than a guessed one.
  });
}
