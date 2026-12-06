import { describe, expect, it } from "vitest";

describe("workspace smoke", () => {
  it("runs tests", () => {
    expect(1 + 1).toBe(2);
  });

  it("can import v2 data.js from the repo root", async () => {
    const mod = await import("../../data.js");
    expect(mod.compensationData.releaseNotes[0]?.version).toBe("2.11.0");
  });
});
