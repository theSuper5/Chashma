// Repair rule 5: mark the main content area.
//
// Problem: without a "main" landmark, a screen reader user must listen to the
// header and menus on every page. With one, NVDA's D key (or Insert + F7 >
// Landmarks) jumps straight to the form.
// Fix (cautious): only when the page has no main area AND has exactly one form,
// mark the form's container as role="main".
import type { FixApplier } from "./applier";

export function repairMainLandmark(doc: Document, applier: FixApplier): void {
  if (doc.querySelector("main, [role=main]")) return;
  const forms = doc.querySelectorAll("form");
  if (forms.length !== 1) return;

  const container = forms[0].parentElement;
  if (!container || container === doc.body || container === doc.documentElement) return;
  if (container.hasAttribute("role")) return; // never override an existing role

  applier.apply(container, { role: "main" }, { type: "landmark", value: "main", method: "single-form-container" });
}
