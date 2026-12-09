import { describe, expect, it } from "vitest";
import { parseSearch, toSearch, type UiState } from "../../src/ui/url";

const base: UiState = {
  screen: "role",
  role: "engineer",
  level: "L4",
  location: "us-ca",
  bandPoint: "p50",
};

describe("parseSearch", () => {
  it("maps the old country=usa link to us-ca", () => {
    expect(parseSearch("?role=engineer&level=L4&country=usa").location).toBe("us-ca");
  });

  it("maps the old country=canada link to ca-bc", () => {
    expect(parseSearch("?country=canada").location).toBe("ca-bc");
  });

  it("ignores unknown country", () => {
    expect(parseSearch("?country=mars").location).toBeUndefined();
  });

  it("round-trips role, level, location, bandPoint, screen", () => {
    const qs = toSearch(base);
    expect(parseSearch(qs)).toEqual(base);
  });
});
