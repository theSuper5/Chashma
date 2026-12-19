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

export function repairFakeButtons(doc: Document, applier: FixApplier): void {
  for (const el of findFakeButtonElements(doc)) {
    // Text of the box itself, ignoring images, decides whether we can name it.
    const name = (el.textContent ?? "").replace(/\s+/g, " ").trim();
    if (!name && !innerName(el)) continue; // nothing to read out: left for Stage 4 (AI)

    const attrs: Record<string, string> = { role: "button" };
    if (!el.hasAttribute("tabindex")) attrs.tabindex = "0";

    const made = applier.apply(el, attrs, { type: "fake-button", value: (name || innerName(el)).slice(0, 80), method: "pointer-cursor" }, true);
    if (made && name) hideDecorativeImages(el, applier);
  }
}
