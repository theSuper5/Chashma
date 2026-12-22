// Step 3 of the pipeline: the shared fix library.
//
//  - fetchLibrary(): ask the backend (through the background worker) for fixes saved for
//    this page pattern + fingerprint. Gives up after 3 s so a slow or missing server
//    never blocks the page for long: Chashma then simply works alone, as in Stage 2.
//    (The background worker also "wakes" the server while the page is still loading.)
//  - applyLibraryFixes(): find each fix's element with its locators and apply it,
//    after checking its attributes against the safe list.
//  - submitNewFixes(): send fixes worked out on this visit, so the next visitor reuses them.
import type { FixApplier } from "../repair/applier";
import { findByLocator } from "../shared/locator";
import { safeAttrs } from "../shared/safeAttrs";
import { hasAccessibleName, hasRealLabel } from "../shared/a11y";
import type { FixRecord, LibraryFix, LibraryRequest } from "../shared/types";

/** How long the page waits for saved fixes. Saving and reporting happen afterwards and may take longer. */
const LOOKUP_TIMEOUT_MS = 3000;
const SAVE_TIMEOUT_MS = 10000;

function ask<T>(request: LibraryRequest, timeoutMs: number): Promise<T | null> {
  const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), timeoutMs));
  const call = chrome.runtime
    .sendMessage(request)
    .then((r: { ok: boolean; data?: T }) => (r?.ok ? (r.data as T) : null))
    .catch(() => null);
  return Promise.race([call, timeout]);
}

export interface LookupResult {
  fixes: LibraryFix[];
  stale: number;
}

export function fetchLibrary(pattern: string, fingerprint: string): Promise<LookupResult | null> {
  return ask<LookupResult>({ type: "chashma/lib-get", pattern, fingerprint }, LOOKUP_TIMEOUT_MS);
}

/**
 * Has the website fixed this problem itself since the fix was saved? Then leave it alone.
 * The test depends on the kind of fix: a clickable box with text "A-" already "has a name",
 * but it is still not a button, so for those we look at the role instead.
 */
function siteFixedItself(fix: LibraryFix, el: Element): boolean {
  switch (fix.type) {
    case "label":
      return hasRealLabel(el); // a placeholder is an example, not a label
    case "link-name":
      return hasAccessibleName(el);
    case "fake-button":
      return el.hasAttribute("role") || el.matches("a[href], button, input, select, textarea, summary");
    case "landmark":
    case "heading":
      return el.hasAttribute("role") || el.matches("main, header, nav, footer, h1, h2, h3, h4, h5, h6");
    case "decorative-image":
      return el.getAttribute("alt") === "";
    case "image-alt":
      return el.hasAttribute("alt");
  }
}

/**
 * Apply saved fixes. Chashma's own rules run first (they need no server), so an element may already
 * be repaired: then the saved fix just confirms it ("confirmed"), and the rule's repair is linked to
 * the library entry, so a report reaches everyone. Returns applied, confirmed and not-found counts.
 */
export function applyLibraryFixes(
  doc: Document,
  applier: FixApplier,
  fixes: LibraryFix[],
): { applied: number; confirmed: number; notFound: number } {
  let applied = 0;
  let confirmed = 0;
  let notFound = 0;
  for (const fix of fixes) {
    const attrs = safeAttrs(fix.attrs);
    if (!attrs) continue; // unsafe attribute in a library fix: ignore the whole fix

    const el = findByLocator(doc, fix.locator);
    if (!el) {
      notFound++;
      continue;
    }
    if (applier.has(el)) {
      const record = applier.records()[applier.indexFor(el)];
      if (record && !record.removed && record.type === fix.type) {
        record.serverId ??= fix.id;
        confirmed++;
      }
      continue;
    }
    if (siteFixedItself(fix, el)) continue;

    const ok = applier.apply(
      el,
      attrs,
      { type: fix.type, value: fix.value, method: fix.method, source: "library", serverId: fix.id, status: fix.status, confidence: fix.confidence },
      fix.keyboard && attrs.role === "button",
    );
    if (ok) applied++;
  }
  return { applied, confirmed, notFound };
}

/**
 * The library stores fixes in a form that works on any visit:
 * a label made with aria-labelledby points at an id Chashma generated on THIS visit,
 * so for sharing it becomes aria-label with the label's text.
 */
function shareable(record: FixRecord): object | null {
  if (!record.locator || !record.attrs) return null;
  let attrs = { ...record.attrs };
  if (attrs["aria-labelledby"]) {
    delete attrs["aria-labelledby"];
    attrs["aria-label"] = record.value;
  }
  const safe = safeAttrs(attrs);
  if (!safe) return null;
  attrs = safe;
  return {
    type: record.type,
    value: record.value.slice(0, 200),
    method: record.method,
    source: record.source === "ai" ? "ai" : "rule",
    locator: record.locator,
    attrs,
    keyboard: !!record.keyboard,
  };
}

/**
 * Send this visit's new fixes. Sets serverId on each record that was saved. Returns the count of NEW fixes saved.
 * With includeReused, fixes reused from the library are sent too: the library counts them as one more
 * "sighting", which is the usage signal that moves well-used fixes up the review queue.
 */
export async function submitNewFixes(pattern: string, fingerprint: string, records: FixRecord[], includeReused = false): Promise<number> {
  const pending = records.filter(
    (r) => !r.removed && (r.source === "library" ? includeReused : r.serverId === undefined),
  );
  const payload: object[] = [];
  const owners: FixRecord[] = [];
  for (const record of pending) {
    const item = shareable(record);
    if (item) {
      payload.push(item);
      owners.push(record);
    }
  }
  if (payload.length === 0) return 0;

  const result = await ask<{ ids: number[]; created: boolean[] }>({ type: "chashma/lib-submit", pattern, fingerprint, fixes: payload }, SAVE_TIMEOUT_MS);
  if (!result) return 0;
  result.ids.forEach((id, i) => {
    owners[i].serverId = id;
    owners[i].status ??= "suggested";
  });
  return result.created.filter(Boolean).length;
}

export function reportToLibrary(id: number): Promise<unknown> {
  return ask({ type: "chashma/lib-report", id }, SAVE_TIMEOUT_MS);
}
