// Step 5 of the pipeline: rule-based repairs (no AI).
// Order matters a little: labels first, then controls, then names, then landmarks.
import type { FixApplier } from "./applier";
import { repairLabels } from "./labels";
import { repairFakeButtons } from "./controls";
import { repairIconNames } from "./names";
import { repairMainLandmark } from "./landmarks";

export function runRepairs(doc: Document, applier: FixApplier): void {
  repairLabels(doc, applier);
  repairFakeButtons(doc, applier);
  repairIconNames(doc, applier);
  repairMainLandmark(doc, applier);
}

export { FixApplier } from "./applier";
export { announce, LIVE_REGION_SELECTOR } from "./announce";
