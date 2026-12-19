// Repair rule 2: make clickable boxes work like real buttons.
//
// Problem: the exam list is made of <div>s with a click handler. A mouse user can
// click them, but Tab skips them and NVDA does not list them.
// Fix: role="button" (NVDA now says "button"), tabindex="0" (Tab now stops on it),
// and Enter/Space trigger the same click the mouse would.
import type { FixApplier } from "./applier";
import { findFakeButtonElements } from "../content/customChecks";
import { innerName } from "../shared/a11y";
import { hideDecorativeImages } from "./names";
import { isSymbolicText, textSizeLabel } from "./clues";

export function repairFakeButtons(doc: Document, applier: FixApplier): void {
  for (const el of findFakeButtonElements(doc)) {
    // Text of the box itself, ignoring images, decides whether we can name it.
    const name = (el.textContent ?? "").replace(/\s+/g, " ").trim();
    const title = (el.getAttribute("title") ?? "").replace(/\s+/g, " ").trim();

    const attrs: Record<string, string> = { role: "button" };
    if (!el.hasAttribute("tabindex")) attrs.tabindex = "0";

    // As a button, a screen reader names it from its visible text, not its title.
    // If that text is just a symbol ("A-", "A+"), use the title or a known pattern instead.
    let value = name || innerName(el);
    let method = "pointer-cursor";
    if (isSymbolicText(name)) {
      const better = title || textSizeLabel(name);
      if (better) {
        attrs["aria-label"] = better;
        value = better;
        method = title ? "title-attribute" : "text-size-pattern";
      }
    }
    if (!value) continue; // nothing to read out: left for Stage 4 (AI)

    const made = applier.apply(el, attrs, { type: "fake-button", value: value.slice(0, 80), method }, true);
    if (made && name) hideDecorativeImages(el, applier);
  }
}
