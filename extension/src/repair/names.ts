// Repair rule 3: name icon links and buttons from clues already on the page.
//
// Problem: a link that only contains an icon (logo, refresh symbol) has no text,
// so NVDA says just "link".
// Clues we trust, in order:
//   0. a named link next to it going to the same address (Stage 2.2)
//   1. where the link goes: index.php -> "Home", admit_card.pdf -> "Admit card (PDF)"
//   2. icon words in class names: "fa-refresh", "btn-print" -> "Refresh", "Print"
//   3. icon words in an image's file name: print.png -> "Print"
// No clue? We leave it for Stage 4, where AI looks at the icon.
//
// Repair rule 4: images inside a link we just named are decorative -> alt="".
import type { FixApplier } from "./applier";
import { iconWordLabel, isGenericLinkText, isSkipTarget, labelFromHref } from "./clues";
import { hasAccessibleName, innerName, isVisible } from "../shared/a11y";

const ICON_CONTROLS = "a[href], button, [role=button], [role=link]";

/** Alt texts that describe the picture, not its purpose. Inside a named control they are just noise. */
const GENERIC_ALT = /^(arrow|icon|image|img|bullet|spacer|dot|pic|picture|graphic|logo)$/i;

/**
 * Inside a control that already has a name, hide images that add nothing:
 * no alt at all, or a generic alt like "arrow". NVDA then reads
 * "December-2025 Examination, button" instead of "arrow December-2025 Examination, button".
 */
export function hideDecorativeImages(control: Element, applier: FixApplier): void {
  control.querySelectorAll("img").forEach((img) => {
    const alt = img.getAttribute("alt");
    if (alt === null || GENERIC_ALT.test(alt.trim())) {
      applier.apply(img, { alt: "" }, { type: "decorative-image", value: "(skipped by screen reader)", method: alt === null ? "inside-named-control" : "generic-alt" });
    }
  });
}

function classClues(el: Element): string {
  const parts = [el.getAttribute("class") ?? ""];
  el.querySelectorAll("[class]").forEach((child) => parts.push(child.getAttribute("class") ?? ""));
  return parts.join(" ");
}

function imageFileClues(el: Element): string {
  return Array.from(el.querySelectorAll("img[src]"))
    .map((img) => {
      const src = img.getAttribute("src") ?? "";
      return src.startsWith("data:") ? "" : (src.split("/").pop() ?? "").split("?")[0];
    })
    .join(" ");
}

/**
 * Clue 0: an icon link next to a named link that goes to the same address is a duplicate
 * (e.g. "Read More" + an arrow icon). Name it like that link; if that link only says
 * "Read more", use the card's heading instead, e.g. "mParivahan".
 */
function sameHrefLabel(el: Element, doc: Document): string {
  const href = (el as HTMLAnchorElement).href;
  if (!href || (el.getAttribute("href") ?? "").trim() === "#") return "";
  let container: Element | null = el.parentElement;
  for (let level = 0; level < 4 && container && container !== doc.body; level++, container = container.parentElement) {
    const twin = Array.from(container.querySelectorAll("a[href]")).find(
      (a) => a !== el && (a as HTMLAnchorElement).href === href && innerName(a),
    );
    if (!twin) continue;
    const twinText = innerName(twin);
    if (!isGenericLinkText(twinText)) return twinText;
    // Generic twin: look for the nearest heading in the same card.
    for (let c: Element | null = container; c && c !== doc.body; c = c.parentElement) {
      const heading = c.querySelector("h1, h2, h3, h4, h5, h6, [role=heading]");
      if (heading && innerName(heading)) return innerName(heading);
    }
    return twinText;
  }
  return "";
}

export function repairIconNames(doc: Document, applier: FixApplier): void {
  doc.querySelectorAll(ICON_CONTROLS).forEach((el) => {
    if (!isVisible(el) || hasAccessibleName(el)) return;

    let label = sameHrefLabel(el, doc);
    let method = "same-href";
    const href = el.getAttribute("href");
    if (!label && href) {
      label = labelFromHref(href, doc.location.href);
      method = label === "Home" ? "href-home" : "href-file";
    }
    if (!label) {
      label = iconWordLabel(classClues(el));
      method = "class-keyword";
    }
    if (!label) {
      label = iconWordLabel(imageFileClues(el));
      method = "image-filename";
    }
    if (!label) return; // left for Stage 4 (AI)

    const named = applier.apply(el, { "aria-label": label }, { type: "link-name", value: label, method });

    // The link's name now says everything; its images are decoration.
    if (named) hideDecorativeImages(el, applier);
  });
}

/**
 * Empty "skip to main content" links. They are often hidden until focused,
 * so unlike other rules this one does not require the link to be visible.
 */
export function repairSkipLinks(doc: Document, applier: FixApplier): void {
  doc.querySelectorAll("a[href^='#']").forEach((el) => {
    if (hasAccessibleName(el) || !isSkipTarget(el.getAttribute("href") ?? "")) return;
    applier.apply(el, { "aria-label": "Skip to main content" }, { type: "link-name", value: "Skip to main content", method: "skip-link" });
  });
}
