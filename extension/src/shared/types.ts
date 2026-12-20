// Shared data shapes used by the content script, background worker and popup.

/** How serious a problem is for a screen reader user (same scale axe-core uses). */
export type Impact = "critical" | "serious" | "moderate" | "minor";

/** One accessibility problem found on one element of the page. */
export interface Issue {
  /** "axe" = found by axe-core, "chashma" = found by our own custom checks */
  source: "axe" | "chashma";
  /** Rule identifier, e.g. "label", "button-name", "fake-button" */
  ruleId: string;
  impact: Impact;
  /** Short human-readable description of the problem */
  help: string;
  /** CSS selector that points at the element */
  selector: string;
  /** Start of the element's HTML, for debugging (trimmed) */
  snippet: string;
}

import type { Locator } from "./locator";

/** The kinds of repair Chashma makes. */
export type FixType = "label" | "fake-button" | "link-name" | "decorative-image" | "landmark" | "heading" | "image-alt";

/** One repair Chashma made on the page. */
export interface FixRecord {
  type: FixType;
  /** CSS selector of the repaired element */
  selector: string;
  /** What a screen reader will now hear, e.g. "Enter USN" or "button" */
  value: string;
  /** Which rule produced it, e.g. "layout-above", "class-keyword", "href-home" */
  method: string;
  /** "rule" = worked out on this visit; "library" = reused from the shared fix library */
  source: "rule" | "library" | "ai";
  /** Attributes Chashma set (as shared with the library) */
  attrs?: Record<string, string>;
  /** True if Enter/Space activation was added */
  keyboard?: boolean;
  /** How to find the element again on a later visit */
  locator?: Locator;
  /** Id of this fix in the shared library, once saved there */
  serverId?: number;
  /** Library review status: suggested | verified */
  status?: string;
  /** True after the user reported it as wrong (it is then switched off) */
  removed?: boolean;
  /** AI confidence, 0 to 1 (AI fixes only) */
  confidence?: number;
}

/** What happened with the shared fix library on this page. */
export interface LibraryStatus {
  state: "connected" | "offline";
  /** Fixes reused from the library on this visit */
  reused: number;
  /** New fixes this visit saved to the library */
  saved: number;
  /** Library fixes whose element could not be found confidently, so were not applied */
  notFound: number;
  /** Fixes saved for an older layout of this page (not used) */
  stale: number;
}

/** What happened with AI labelling on this page (Stage 4). */
export interface AiStatus {
  /** on = working; off = switched off by the user; unavailable = library offline or no AI key on the server */
  state: "on" | "off" | "unavailable";
  /** Elements Chashma asked about (rules could not name them) */
  asked: number;
  /** New AI suggestions applied */
  labelled: number;
  /** Answered from the library without an AI call */
  cached: number;
  /** AI was not confident, so the element was left alone */
  skipped: number;
}

/** Everything Chashma learned about one page load. */
export interface PageReport {
  /** Cleaned URL pattern, e.g. "results.example.in/student/{id}/form" */
  pagePattern: string;
  /** Hash of the page structure, used to notice redesigns */
  fingerprint: string;
  /** Milliseconds from script start to report ready */
  durationMs: number;
  /** Problems found before any repair */
  issues: Issue[];
  /** Problems still found after the repairs (re-scan) */
  issuesAfter: Issue[];
  /** Repairs made on this page */
  fixes: FixRecord[];
  /** False when the user has switched fixes off */
  fixesEnabled: boolean;
  /** Shared fix library result */
  library: LibraryStatus;
  /** AI labelling result (Stage 4) */
  ai: AiStatus;
  /** ISO timestamp */
  createdAt: string;
}

/** Message the content script sends to the background worker. */
export interface ReportMessage {
  type: "chashma/report";
  report: PageReport;
}

/** Message sent to a page (from the shortcut or the popup) to switch fixes off or on. */
export interface ToggleMessage {
  type: "chashma/toggle";
}

/** Popup -> page: the user says fix number `index` is wrong. */
export interface ReportFixMessage {
  type: "chashma/report-fix";
  index: number;
}

/** Shortcut (Alt+Shift+R) -> page: report the fix on the element that has keyboard focus. */
export interface ReportFocusedMessage {
  type: "chashma/report-focused";
}

/** A fix as the library stores and returns it. */
export interface LibraryFix {
  id: number;
  type: FixType;
  value: string;
  method: string;
  source: "rule" | "ai" | "human";
  status: string;
  confidence: number;
  locator: Locator;
  attrs: Record<string, string>;
  keyboard: boolean;
}

/** Page -> background: talk to the library (the background worker does the network calls). */
/** One element to label with AI: where it is on screen, what to black out, and what to ask. */
export interface AiItem {
  rect: { x: number; y: number; width: number; height: number };
  masks: Array<{ x: number; y: number; width: number; height: number }>;
  request: { type: "link-name" | "fake-button" | "image-alt"; locator: unknown; context: unknown };
}

export interface AiResult {
  fix: LibraryFix | null;
  cached?: boolean;
  reason?: string | null;
  error?: string;
}

export type LibraryRequest =
  | { type: "chashma/lib-health" }
  | { type: "chashma/lib-get"; pattern: string; fingerprint: string }
  | { type: "chashma/ai-label"; pattern: string; fingerprint: string; dpr: number; items: AiItem[] }
  | { type: "chashma/lib-submit"; pattern: string; fingerprint: string; fixes: unknown[] }
  | { type: "chashma/lib-report"; id: number };
