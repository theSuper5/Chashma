import { describe, expect, it } from "vitest";
import { cleanLabelText, iconWordLabel, labelFromHref } from "../src/repair/clues";

describe("cleanLabelText", () => {
  it("removes trailing colons, asterisks and spaces", () => {
    expect(cleanLabelText("  Enter USN :* ")).toBe("Enter USN");
    expect(cleanLabelText("* Name")).toBe("Name");
  });
  it("returns empty for text with no letters or digits", () => {
    expect(cleanLabelText(" : * ")).toBe("");
  });
  it("keeps Kannada and Hindi text", () => {
    expect(cleanLabelText("ಹೆಸರು:")).toBe("ಹೆಸರು");
    expect(cleanLabelText("नाम *")).toBe("नाम");
  });
});

describe("iconWordLabel", () => {
  it("finds icon words in class names", () => {
    expect(iconWordLabel("fa fa-refresh")).toBe("Refresh");
    expect(iconWordLabel("btn btn-print")).toBe("Print");
    expect(iconWordLabel("icon-download-alt")).toBe("Download");
  });
  it("returns empty when there is no clue", () => {
    expect(iconWordLabel("col-md-4 pull-left")).toBe("");
  });
});

describe("labelFromHref", () => {
  const page = "https://results.example.in/exam/index.php";
  it("names links to the site's index page Home", () => {
    expect(labelFromHref("index.php", "https://results.example.in/results/form.php")).toBe("Home");
    expect(labelFromHref("/", page)).toBe("Home");
  });
  it("names document links from their file name", () => {
    expect(labelFromHref("/files/admit_card.pdf", page)).toBe("Admit card (PDF)");
    expect(labelFromHref("Fee-Structure-2026.xlsx", page)).toBe("Fee structure 2026 (XLSX)");
  });
  it("ignores links that give no clue", () => {
    expect(labelFromHref("#", page)).toBe("");
    expect(labelFromHref("javascript:void(0)", page)).toBe("");
    expect(labelFromHref("/files/12345.pdf", page)).toBe("");
    expect(labelFromHref("https://other.site/", page)).toBe("");
  });
});

import { isSkipTarget, isSymbolicText, textSizeLabel } from "../src/repair/clues";

describe("isSymbolicText", () => {
  it("treats short or symbol-only text as not a usable name", () => {
    expect(isSymbolicText("A-")).toBe(true);
    expect(isSymbolicText("A +")).toBe(true);
    expect(isSymbolicText("»")).toBe(true);
    expect(isSymbolicText("")).toBe(true);
  });
  it("accepts real words", () => {
    expect(isSymbolicText("June/July-2025 Examination")).toBe(false);
    expect(isSymbolicText("ಹೆಸರು")).toBe(false);
  });
});

describe("textSizeLabel", () => {
  it("names the GIGW text size controls", () => {
    expect(textSizeLabel("A-")).toBe("Decrease text size");
    expect(textSizeLabel("A −")).toBe("Decrease text size");
    expect(textSizeLabel("A+")).toBe("Increase text size");
    expect(textSizeLabel("A")).toBe("Normal text size");
    expect(textSizeLabel("Apply")).toBe("");
  });
});

describe("isSkipTarget", () => {
  it("recognises main-content targets", () => {
    expect(isSkipTarget("#main-content")).toBe(true);
    expect(isSkipTarget("#content")).toBe(true);
    expect(isSkipTarget("#footer")).toBe(false);
  });
});

import { isGenericLinkText } from "../src/repair/clues";

describe("isGenericLinkText", () => {
  it("spots link texts that don't say where they go", () => {
    expect(isGenericLinkText("Read More")).toBe(true);
    expect(isGenericLinkText("Click here »")).toBe(true);
    expect(isGenericLinkText("mParivahan")).toBe(false);
  });
});
