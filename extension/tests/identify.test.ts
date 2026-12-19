import { describe, expect, it } from "vitest";
import { cleanUrl, fnv1a } from "../src/content/identify";

describe("cleanUrl", () => {
  it("drops query strings and hashes", () => {
    expect(cleanUrl("https://portal.example.in/form?token=abc123#top")).toBe("portal.example.in/form");
  });

  it("replaces numeric ids with {id}", () => {
    expect(cleanUrl("https://portal.example.in/student/12345/form")).toBe("portal.example.in/student/{id}/form");
  });

  it("replaces UUIDs and long tokens", () => {
    expect(cleanUrl("https://x.in/a/3f2a9c1e-5b7d-4e8a-9c21-7d4e5f6a8b90/b")).toBe("x.in/a/{id}/b");
    expect(cleanUrl("https://x.in/s/a8F3kQ9xZ2/view")).toBe("x.in/s/{id}/view");
  });

  it("keeps normal page names and file names", () => {
    expect(cleanUrl("https://results.example.in/indexD5J6.php")).toBe("results.example.in/indexD5J6.php");
    expect(cleanUrl("https://x.in/scholarship/apply")).toBe("x.in/scholarship/apply");
  });

  it("lower-cases the host", () => {
    expect(cleanUrl("https://Portal.Example.IN/Apply")).toBe("portal.example.in/Apply");
  });
});

describe("fnv1a", () => {
  it("is stable and 8 hex characters", () => {
    expect(fnv1a("hello")).toBe(fnv1a("hello"));
    expect(fnv1a("hello")).toMatch(/^[0-9a-f]{8}$/);
    expect(fnv1a("hello")).not.toBe(fnv1a("hello!"));
  });
});
