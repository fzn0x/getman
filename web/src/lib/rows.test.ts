import { describe, expect, it } from "vitest";
import { parseRow, parseRows, pastedRows, rowsText } from "./rows";

describe("parseRow", () => {
  it("splits at a colon or an equals sign, whichever comes first", () => {
    expect(parseRow("Accept: application/json")).toEqual({
      name: "Accept",
      value: "application/json",
      enabled: true,
    });
    expect(parseRow("page=2")).toEqual({ name: "page", value: "2", enabled: true });
    expect(parseRow("Cookie: a=b")).toEqual({ name: "Cookie", value: "a=b", enabled: true });
    expect(parseRow("next=https://x.test/a")).toEqual({
      name: "next",
      value: "https://x.test/a",
      enabled: true,
    });
  });

  it("splits at a tab first", () => {
    expect(parseRow("q\ta:b=c")).toEqual({ name: "q", value: "a:b=c", enabled: true });
  });

  it("reads a line starting with # as a row switched off", () => {
    expect(parseRow("# debug: 1")).toEqual({ name: "debug", value: "1", enabled: false });
  });

  it("takes a line without a separator as a name", () => {
    expect(parseRow("  flag ")).toEqual({ name: "flag", value: "", enabled: true });
  });
});

describe("parseRows and rowsText", () => {
  it("skip blank lines and read Windows line ends", () => {
    expect(parseRows("a: 1\r\n\r\nb=2\n")).toEqual([
      { name: "a", value: "1", enabled: true },
      { name: "b", value: "2", enabled: true },
    ]);
  });

  it("round-trip rows through Bulk edit", () => {
    const rows = [
      { name: "a", value: "1", enabled: true },
      { name: "b", value: "x: y", enabled: false },
    ];
    expect(rowsText(rows)).toBe("a: 1\n# b: x: y");
    expect(parseRows(rowsText(rows))).toEqual(rows);
  });
});

describe("pastedRows", () => {
  it("makes one row per line", () => {
    expect(pastedRows("user: ana\npage: 2\n")).toEqual([
      { name: "user", value: "ana", enabled: true },
      { name: "page", value: "2", enabled: true },
    ]);
  });

  it("splits one line with a name and a value", () => {
    expect(pastedRows("Authorization: Bearer {{token}}")).toEqual([
      { name: "Authorization", value: "Bearer {{token}}", enabled: true },
    ]);
    expect(pastedRows("name\tvalue\n")).toEqual([{ name: "name", value: "value", enabled: true }]);
  });

  it("leaves a plain name or a URL to paste as it is", () => {
    expect(pastedRows("X-Request-Id")).toBeNull();
    expect(pastedRows("first name")).toBeNull();
    expect(pastedRows("https://api.test/users?a=1")).toBeNull();
    expect(pastedRows("")).toBeNull();
  });
});
