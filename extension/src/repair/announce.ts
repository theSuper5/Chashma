// Tells the screen reader what Chashma did, using an ARIA live region:
// a hidden element whose text changes are read out automatically.
// "polite" means NVDA finishes what it is saying first, then reads our message.

const LIVE_ID = "chashma-live";

function liveRegion(doc: Document): HTMLElement {
  let region = doc.getElementById(LIVE_ID);
  if (!region) {
    region = doc.createElement("div");
    region.id = LIVE_ID;
    region.setAttribute("role", "status");
    region.setAttribute("aria-live", "polite");
    // Visually hidden, but still read by screen readers (display:none would silence it).
    region.style.cssText =
      "position:absolute!important;width:1px!important;height:1px!important;overflow:hidden!important;clip:rect(0 0 0 0)!important;white-space:nowrap!important;margin:-1px!important;padding:0!important;border:0!important;";
    doc.body.appendChild(region);
  }
  return region;
}

export function announce(doc: Document, message: string): void {
  const region = liveRegion(doc);
  region.textContent = "";
  // Screen readers notice a change more reliably after a short pause.
  setTimeout(() => {
    region.textContent = message;
  }, 250);
}

export const LIVE_REGION_SELECTOR = `#${LIVE_ID}`;
