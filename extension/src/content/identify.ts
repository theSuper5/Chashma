// Step 2 of the pipeline: identify the page.
//
// cleanUrl()    turns a real URL into a privacy-safe pattern shared by every user
//               of the same page:  /student/12345/form?token=abc  ->  /student/{id}/form
// fingerprint() hashes the page's structure (not its text), so we can notice
//               when a site is redesigned and old fixes may no longer fit.

/** A path segment that looks like an identifier rather than a page name. */
function looksLikeId(segment: string): boolean {
  if (/^\d{3,}$/.test(segment)) return true; // 12345
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(segment)) return true; // UUID
  if (/^[0-9a-f]{16,}$/i.test(segment)) return true; // long hex token
  // Long mixed letters + digits, e.g. a USN or session token: 1AB21CS001, a8F3kQ9xZ2...
  if (segment.length >= 8 && /\d/.test(segment) && /[a-z]/i.test(segment) && !/\.\w{2,5}$/.test(segment)) {
    return true;
  }
  return false;
}

export function cleanUrl(href: string): string {
  const url = new URL(href);
  const segments = url.pathname
    .split("/")
    .map((s) => (s && looksLikeId(decodeURIComponent(s)) ? "{id}" : s));
  const path = segments.join("/") || "/";
  // Query string and #hash are always dropped: they often carry tokens or personal data.
  if (url.protocol === "file:") return `file://${path}`;
  return `${url.host.toLowerCase()}${path}`;
}

/** 32-bit FNV-1a hash, returned as 8 hex characters. Fast and good enough for change detection. */
export function fnv1a(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

const TRACKED_TAGS = ["form", "input", "select", "textarea", "button", "a", "img", "table", "h1", "h2", "h3", "nav", "main"];

/**
 * Hash of the page skeleton: how many of each important tag there are,
 * plus the order and type of form fields. Text content is ignored on purpose,
 * so changing a date or a notice does not count as a redesign.
 */
export function fingerprint(doc: Document): string {
  const counts = TRACKED_TAGS.map((tag) => `${tag}:${doc.getElementsByTagName(tag).length}`).join(",");
  const fields = Array.from(doc.querySelectorAll("input, select, textarea, button"))
    .map((el) => `${el.tagName.toLowerCase()}/${(el as HTMLInputElement).type || ""}`)
    .join(",");
  return fnv1a(`${counts}|${fields}`);
}
