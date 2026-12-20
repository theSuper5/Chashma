// Step 6: AI labelling for what the rules could not name.
//
// For each candidate element:
//   1. wait until it is on screen (we never scroll the page ourselves: that would move the
//      user's place);
//   2. note its position and the position of any form field near it, to be blacked out;
//   3. the background worker takes ONE screenshot for the whole batch, crops each element,
//      blacks out fields, and asks the library's /label endpoint;
//   4. the library answers from memory if it has seen the element before (no AI call),
//      otherwise asks the AI and saves the answer as "suggested";
//   5. confident answers are applied like any other fix, read as "Print (suggested)".
import type { FixApplier } from "../repair/applier";
import { hideDecorativeImages } from "../repair/names";
import { buildLocator } from "../shared/locator";
import { safeAttrs } from "../shared/safeAttrs";
import type { AiItem, AiResult, AiStatus, LibraryRequest } from "../shared/types";
import { buildContext } from "./context";
import { findAiCandidates, type Candidate } from "./candidates";

const FIELDS = "input:not([type=hidden]):not([type=image]):not([type=submit]):not([type=button]), textarea, select, [contenteditable=true]";
const MARGIN = 6; // px of surroundings kept around the element
const BATCH_DELAY_MS = 400;
const AI_TIMEOUT_MS = 25000;

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

function onScreen(r: DOMRect): boolean {
  return r.width > 0 && r.height > 0 && r.top >= 0 && r.left >= 0 && r.bottom <= window.innerHeight && r.right <= window.innerWidth;
}

function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

/** Form fields inside the crop area: their contents must never reach the AI. */
function masksFor(doc: Document, crop: Rect): Rect[] {
  const masks: Rect[] = [];
  doc.querySelectorAll(FIELDS).forEach((field) => {
    const r = field.getBoundingClientRect();
    const rect = { x: r.left, y: r.top, width: r.width, height: r.height };
    if (rect.width > 0 && overlaps(rect, crop)) masks.push(rect);
  });
  return masks;
}

export async function aiEnabledByUser(): Promise<boolean> {
  const { aiEnabled } = await chrome.storage.local.get("aiEnabled");
  return aiEnabled !== false; // on unless the user switched it off
}

export class AiLabeller {
  private queue: Candidate[] = [];
  private timer: ReturnType<typeof setTimeout> | undefined;
  private observer: IntersectionObserver;
  private waiting = new Map<Element, Candidate>();
  private running = false;

  constructor(
    private doc: Document,
    private applier: FixApplier,
    private page: { pattern: string; fingerprint: string },
    public status: AiStatus,
    /** Called after each batch that applied at least one fix */
    private onFixes: (applied: number) => void,
  ) {
    // Elements below the fold are labelled when the user scrolls to them.
    this.observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting || entry.intersectionRatio < 0.99) continue;
          const candidate = this.waiting.get(entry.target);
          if (!candidate) continue;
          this.waiting.delete(entry.target);
          this.observer.unobserve(entry.target);
          this.enqueue(candidate);
        }
      },
      { threshold: [0.99] },
    );
  }

  /** Find candidates and start labelling the ones on screen. */
  start(): void {
    for (const candidate of findAiCandidates(this.doc, this.applier)) {
      this.status.asked++;
      if (onScreen(candidate.el.getBoundingClientRect())) this.enqueue(candidate);
      else {
        this.waiting.set(candidate.el, candidate);
        this.observer.observe(candidate.el);
      }
    }
  }

  stop(): void {
    this.observer.disconnect();
    clearTimeout(this.timer);
  }

  private enqueue(candidate: Candidate): void {
    this.queue.push(candidate);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), BATCH_DELAY_MS);
  }

  private async flush(): Promise<void> {
    if (this.running) {
      this.timer = setTimeout(() => void this.flush(), BATCH_DELAY_MS);
      return;
    }
    const batch = this.queue.splice(0, this.queue.length).filter((c) => !this.applier.has(c.el) && c.el.isConnected);
    if (batch.length === 0) return;
    this.running = true;

    // Positions must be read right before the screenshot.
    const items: AiItem[] = [];
    const kept: Candidate[] = [];
    for (const candidate of batch) {
      const r = candidate.el.getBoundingClientRect();
      if (!onScreen(r)) continue; // scrolled away meanwhile: wait for it again
      const rect = { x: r.left - MARGIN, y: r.top - MARGIN, width: r.width + 2 * MARGIN, height: r.height + 2 * MARGIN };
      items.push({
        rect,
        masks: masksFor(this.doc, rect),
        request: { type: candidate.type, locator: buildLocator(candidate.el), context: buildContext(candidate.el) },
      });
      kept.push(candidate);
    }

    const request: LibraryRequest = { type: "chashma/ai-label", ...this.page, dpr: window.devicePixelRatio || 1, items };
    let results: AiResult[] | null = null;
    try {
      const reply = await Promise.race([
        chrome.runtime.sendMessage(request) as Promise<{ ok: boolean; data?: AiResult[] }>,
        new Promise<null>((resolve) => setTimeout(() => resolve(null), AI_TIMEOUT_MS)),
      ]);
      results = reply && reply.ok ? (reply.data ?? null) : null;
    } catch {
      results = null;
    }
    this.running = false;

    if (!results) {
      this.status.state = "unavailable";
      return;
    }

    let applied = 0;
    results.forEach((result, i) => {
      const candidate = kept[i];
      if (result.error === "ai-off") this.status.state = "unavailable";
      if (!result.fix) {
        if (!result.error) this.status.skipped++;
        return;
      }
      const attrs = safeAttrs(result.fix.attrs);
      if (!attrs || this.applier.has(candidate.el)) return;
      const ok = this.applier.apply(
        candidate.el,
        attrs,
        {
          type: result.fix.type,
          value: result.fix.value,
          method: result.fix.method,
          source: "ai",
          serverId: result.fix.id,
          status: result.fix.status,
          confidence: result.fix.confidence,
        },
        result.fix.keyboard && attrs.role === "button",
      );
      if (!ok) return;
      applied++;
      if (result.cached) this.status.cached++;
      else this.status.labelled++;
      if (attrs["aria-label"]) hideDecorativeImages(candidate.el, this.applier);
    });
    if (applied > 0) this.onFixes(applied);
  }
}
