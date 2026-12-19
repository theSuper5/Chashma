// The FixApplier is the only code that changes the page.
// Every change goes through it, so it can remember the original state
// and switch all fixes off (and back on) with one shortcut.
//
// Safety rules enforced here:
//  - we only set attributes (aria-*, role, tabindex, alt, id) and one keyboard listener;
//  - we never change text, links or form values, never submit, never click by ourselves.
import type { FixRecord } from "../shared/types";
import { getSelector } from "../shared/selector";

interface AppliedFix {
  el: Element;
  before: Record<string, string | null>;
  after: Record<string, string>;
  listener?: (e: Event) => void;
  record: FixRecord;
}

let idCounter = 0;

export class FixApplier {
  private applied: AppliedFix[] = [];
  private fixed = new WeakSet<Element>();
  enabled = true;

  /** Set attributes on an element as one fix. Returns false if Chashma already fixed this element. */
  apply(
    el: Element,
    attrs: Record<string, string>,
    record: Omit<FixRecord, "selector">,
    keyboardActivation = false,
  ): boolean {
    if (this.fixed.has(el)) return false;
    this.fixed.add(el);

    const before: Record<string, string | null> = {};
    for (const name of Object.keys(attrs)) before[name] = el.getAttribute(name);
    before["data-chashma-fix"] = null;

    const after = { ...attrs, "data-chashma-fix": record.type };
    const fix: AppliedFix = { el, before, after, record: { ...record, selector: getSelector(el) } };

    if (keyboardActivation) {
      // A real button responds to Enter and Space; a clickable <div> does not, so we add that.
      fix.listener = (event: Event) => {
        const e = event as KeyboardEvent;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          (el as HTMLElement).click();
        }
      };
    }

    this.applied.push(fix);
    if (this.enabled) this.set(fix);
    return true;
  }

  /** Give an element an id (if it has none) so other elements can point at it. Not undone: harmless. */
  ensureId(el: Element): string {
    if (!el.id) el.id = `chashma-${++idCounter}`;
    return el.id;
  }

  setEnabled(on: boolean): void {
    if (on === this.enabled) return;
    this.enabled = on;
    for (const fix of this.applied) (on ? this.set(fix) : this.unset(fix));
  }

  records(): FixRecord[] {
    return this.applied.map((f) => f.record);
  }

  private set(fix: AppliedFix): void {
    for (const [name, value] of Object.entries(fix.after)) fix.el.setAttribute(name, value);
    if (fix.listener) fix.el.addEventListener("keydown", fix.listener);
  }

  private unset(fix: AppliedFix): void {
    for (const [name, value] of Object.entries(fix.before)) {
      if (value === null) fix.el.removeAttribute(name);
      else fix.el.setAttribute(name, value);
    }
    if (fix.listener) fix.el.removeEventListener("keydown", fix.listener);
  }
}
