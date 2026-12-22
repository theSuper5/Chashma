// Step 5 of the pipeline: rule-based repairs (no AI).
// Order matters a little: labels first, then controls, then names, then page areas (landmarks).
import type { FixApplier } from "./applier";
import { repairLabels } from "./labels";
import { repairFakeButtons } from "./controls";
import { repairIconNames, repairNoisyNames, repairSkipLinks } from "./names";
import { repairBannerLandmark, repairMainByHeadings, repairMainLandmark, repairSearchLandmark } from "./landmarks";

export function runRepairs(doc: Document, applier: FixApplier): void {
  repairLabels(doc, applier);
  repairFakeButtons(doc, applier);
  repairIconNames(doc, applier);
  repairSkipLinks(doc, applier);
  repairNoisyNames(doc, applier);
  repairMainLandmark(doc, applier);
  repairSearchLandmark(doc, applier);
  repairBannerLandmark(doc, applier);
  repairMainByHeadings(doc, applier); // after banner/search, so they are excluded
}

export { FixApplier } from "./applier";
export { announce, LIVE_REGION_SELECTOR } from "./announce";
