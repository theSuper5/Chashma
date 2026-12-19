// The only attributes a fix from the shared library may set, and their allowed values.
// Same list as the backend (backend/app/schemas.py). Checked on both sides, so even a
// compromised or buggy server cannot make Chashma add onclick, href, style or scripts.

const ALLOWED_ROLES = new Set(["button", "link", "main", "search", "banner", "navigation", "contentinfo", "heading", "img"]);

export function isSafeAttr(name: string, value: string): boolean {
  if (value.length > 200) return false;
  switch (name) {
    case "aria-label":
    case "alt":
      return true;
    case "role":
      return ALLOWED_ROLES.has(value);
    case "tabindex":
      return value === "0" || value === "-1";
    case "aria-level":
      return /^[1-6]$/.test(value);
    default:
      return false;
  }
}

/** Keep only safe attributes. Returns null if anything unsafe was present: then skip the whole fix. */
export function safeAttrs(attrs: Record<string, string>): Record<string, string> | null {
  const entries = Object.entries(attrs);
  if (entries.length === 0) return null;
  return entries.every(([k, v]) => isSafeAttr(k, v)) ? attrs : null;
}
