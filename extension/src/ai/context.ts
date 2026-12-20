// A little information about an element, sent with its screenshot so the AI can
// make a better guess. Only page content: never anything the user typed, no query
// strings, no cookies.

export interface LabelContext {
  tag: string;
  role?: string;
  classes: string;
  nearby_text: string;
  href_path: string;
  src_file: string;
  page_title: string;
}

const tidy = (s: string | null | undefined, max: number) => (s ?? "").replace(/\s+/g, " ").trim().slice(0, max);

function classNames(el: Element): string {
  const parts = [el.getAttribute("class") ?? ""];
  el.querySelectorAll("[class]").forEach((c) => parts.push(c.getAttribute("class") ?? ""));
  return tidy(parts.join(" "), 200);
}

/** Text around the element: its parent's text, or its grandparent's if the parent has none. */
function nearbyText(el: Element): string {
  for (let c = el.parentElement, level = 0; c && level < 3; c = c.parentElement, level++) {
    const text = tidy(c.textContent, 200);
    if (text) return text;
  }
  return "";
}

function path(url: string | null, base: string): string {
  if (!url || url.startsWith("data:") || url.startsWith("javascript:")) return "";
  try {
    return new URL(url, base).pathname.slice(0, 200);
  } catch {
    return "";
  }
}

export function buildContext(el: Element): LabelContext {
  const base = el.ownerDocument.location.href;
  const src = path(el.getAttribute("src"), base);
  return {
    tag: el.tagName.toLowerCase(),
    role: el.getAttribute("role") ?? undefined,
    classes: classNames(el),
    nearby_text: nearbyText(el),
    href_path: path(el.getAttribute("href"), base),
    src_file: src.split("/").pop()?.slice(0, 100) ?? "",
    page_title: tidy(el.ownerDocument.title, 120),
  };
}
