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

/** The kinds of repair Stage 2 makes. */
export type FixType = "label" | "fake-button" | "link-name" | "decorative-image" | "landmark";

/** One repair Chashma made on the page. */
export interface FixRecord {
  type: FixType;
  /** CSS selector of the repaired element */
  selector: string;
  /** What a screen reader will now hear, e.g. "Enter USN" or "button" */
  value: string;
  /** Which rule produced it, e.g. "layout-above", "class-keyword", "href-home" */
  method: string;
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
