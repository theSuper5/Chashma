// Pure text helpers used by the repair rules. No DOM access, so they are easy to unit-test.

/** Tidy label text: "Enter USN :*" -> "Enter USN". Returns "" if nothing useful is left. */
export function cleanLabelText(raw: string): string {
  const text = raw
    .replace(/\s+/g, " ")
    .replace(/[\s:*]+$/g, "") // trailing colon, asterisk (required marker), spaces
    .replace(/^[\s*]+/g, "")
    .trim();
  return /[\p{L}\p{N}]/u.test(text) ? text : "";
}

/**
 * Icon words we recognise in class names and file names, and the label to use.
 * Order matters: the first match wins.
 */
const ICON_WORDS: Array<[RegExp, string]> = [
  [/refresh|reload|redo|sync/, "Refresh"],
  [/download/, "Download"],
  [/print/, "Print"],
  [/search/, "Search"],
  [/close|times|cancel/, "Close"],
  [/home/, "Home"],
  [/menu|hamburger|bars/, "Menu"],
  [/edit|pencil/, "Edit"],
  [/trash|delete|remove/, "Delete"],
  [/logout|sign-?out|log-?out/, "Log out"],
  [/login|sign-?in|log-?in/, "Log in"],
  [/user|profile|account/, "Profile"],
  [/share/, "Share"],
  [/help|question/, "Help"],
  [/info/, "Information"],
  [/back|arrow-left|chevron-left|prev/, "Previous"],
  [/next|arrow-right|chevron-right|forward/, "Next"],
  [/upload/, "Upload"],
  [/calendar|date/, "Choose date"],
  [/mail|envelope/, "Email"],
  [/phone|call/, "Call"],
];

/** Look for a known icon word in a class list or file name. */
export function iconWordLabel(text: string): string {
  const lower = text.toLowerCase();
  for (const [pattern, label] of ICON_WORDS) {
    if (pattern.test(lower)) return label;
  }
  return "";
}

/**
 * Turn a link target into a label, if the file name says what it is.
 * "/files/admit_card.pdf" -> "Admit card (PDF)". "index.php" -> "Home".
 */
export function labelFromHref(href: string, pageUrl: string): string {
  let url: URL;
  try {
    url = new URL(href, pageUrl);
  } catch {
    return "";
  }
  const page = new URL(pageUrl);
  if (url.href === page.href || href.trim() === "#" || href.startsWith("javascript:")) return "";

  const file = decodeURIComponent(url.pathname.split("/").pop() ?? "");
  const sameSite = url.host === page.host;
  if (sameSite && (file === "" || /^(index|default|home)\.\w+$/i.test(file))) return "Home";

  const match = file.match(/^(.+)\.(pdf|docx?|xlsx?|csv|zip|jpg|jpeg|png)$/i);
  if (match) {
    const words = match[1].replace(/[_\-+.]+/g, " ").replace(/\s+/g, " ").trim();
    if (!/[a-z]{3,}/i.test(words)) return ""; // "12345.pdf" says nothing useful
    const nice = words.charAt(0).toUpperCase() + words.slice(1).toLowerCase();
    return `${nice} (${match[2].toUpperCase()})`;
  }
  return "";
}
