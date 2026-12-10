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

describe("model in the URL", () => {
  it("round-trips a contractor model", () => {
    const s: UiState = { ...base, location: "pl", model: "b2b" };
    expect(toSearch(s)).toContain("model=b2b");
    expect(parseSearch(toSearch(s)).model).toBe("b2b");
    expect(parseSearch("?location=ua&model=fop").model).toBe("fop");
  });

  it("leaves the URL unchanged for employee, so existing links stay identical", () => {
    expect(toSearch({ ...base, model: "employee" })).toBe(toSearch(base));
    expect(toSearch({ ...base, model: "employee" })).not.toContain("model=");
  });

  it("ignores an unknown model", () => {
    expect(parseSearch("?model=contractor").model).toBeUndefined();
    expect(parseSearch("?model=").model).toBeUndefined();
  });

  it("treats an explicit model=employee as employee", () => {
    expect(parseSearch("?model=employee").model).toBe("employee");
  });
});

