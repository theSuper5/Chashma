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

/** Everything Chashma learned about one page load. */
export interface PageReport {
  /** Cleaned URL pattern, e.g. "results.example.in/student/{id}/form" */
  pagePattern: string;
  /** Hash of the page structure, used to notice redesigns */
  fingerprint: string;
  /** Milliseconds from script start to report ready */
  durationMs: number;
  issues: Issue[];
  /** ISO timestamp */
  createdAt: string;
}

/** Message the content script sends to the background worker. */
export interface ReportMessage {
  type: "chashma/report";
  report: PageReport;
}
