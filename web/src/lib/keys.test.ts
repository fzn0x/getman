import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { altDigit, CLOSE_TAB, closeKey, matches, SHORTCUTS } from "./keys";

type Init = {
  key?: string;
  code?: string;
  keyCode?: number;
  altKey?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
};

function press(init: Init): KeyboardEvent {
  return {
    key: "",
    code: "",
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    ...init,
  } as KeyboardEvent;
}

describe("alt shortcuts by physical key", () => {
  it("matches brackets when Option types a symbol", () => {
    const next = press({ altKey: true, key: "\u201c", code: "BracketLeft" });
    expect(matches(next, "alt+[")).toBe(true);
    expect(matches(next, "alt+]")).toBe(false);
    expect(matches(press({ altKey: true, key: "\u2018", code: "BracketRight" }), "alt+]")).toBe(
      true,
    );
  });

  it("still matches the character, and needs Alt", () => {
    expect(matches(press({ altKey: true, key: "[", code: "KeyX" }), "alt+[")).toBe(true);
    expect(matches(press({ key: "\u201c", code: "BracketLeft" }), "alt+[")).toBe(false);
  });

  it("keeps letter shortcuts working", () => {
    expect(matches(press({ altKey: true, key: "n", code: "KeyN" }), "alt+n")).toBe(true);
    expect(matches(press({ altKey: true, key: "\u02dc", code: "KeyN" }), "alt+n")).toBe(true);
  });

  it("reads the digit from the code when Option types a symbol", () => {
    expect(altDigit(press({ altKey: true, key: "\u00a1", code: "Digit1" }))).toBe(1);
    expect(altDigit(press({ altKey: true, key: "9", code: "Digit9" }))).toBe(9);
    expect(altDigit(press({ altKey: true, key: "3" }))).toBe(3);
  });

  it("ignores digits without Alt, with Ctrl or Cmd, and Digit0", () => {
    expect(altDigit(press({ key: "1", code: "Digit1" }))).toBeNull();
    expect(altDigit(press({ altKey: true, ctrlKey: true, code: "Digit1", key: "1" }))).toBeNull();
    expect(altDigit(press({ altKey: true, metaKey: true, code: "Digit1", key: "1" }))).toBeNull();
    expect(altDigit(press({ altKey: true, key: "0", code: "Digit0" }))).toBeNull();
  });
});

describe.each([
  ["Windows and Linux", "Win32"],
  ["a Mac", "MacIntel"],
])("letters on other layouts, on %s", (_, platform) => {
  let match: typeof matches;
  // Ctrl, or Cmd on a Mac.
  const mod = (key: string, code: string, rest: Init = {}) =>
    press({
      ...(platform === "MacIntel" ? { metaKey: true } : { ctrlKey: true }),
      key,
      code,
      ...rest,
    });
  const alt = (key: string, code: string, keyCode?: number) =>
    press({ altKey: true, key, code, keyCode });

  beforeAll(async () => {
    vi.resetModules();
    vi.stubGlobal("navigator", { platform });
    match = (await import("./keys")).matches;
  });
  afterAll(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("takes the letter typed over where the key sits", () => {
    // AZERTY has Z where QWERTY has W, and W where it has Z.
    expect(match(mod("z", "KeyW"), "mod+w")).toBe(false);
    expect(match(mod("z", "KeyW"), "mod+z")).toBe(true);
    expect(match(mod("w", "KeyZ"), "mod+w")).toBe(true);
    expect(match(mod("w", "KeyZ"), "mod+z")).toBe(false);
    // QWERTZ swaps Y and Z, so redo is not undo.
    expect(match(mod("y", "KeyZ"), "mod+z")).toBe(false);
    // Dvorak has a comma where QWERTY has W, and French B\u00c9PO an \u00e9.
    expect(match(mod(",", "KeyW", { keyCode: 188 }), "mod+w")).toBe(false);
    expect(match(mod(",", "KeyW"), "mod+w")).toBe(false);
    expect(match(mod("\u00e9", "KeyW"), "mod+w")).toBe(false);
    expect(match(alt("z", "KeyW"), "alt+w")).toBe(false);
  });

  it("goes by the key where the layout has no Latin letters", () => {
    // Cyrillic, with and without a keyCode.
    expect(match(mod("\u0446", "KeyW", { keyCode: 87 }), "mod+w")).toBe(true);
    expect(match(mod("\u0446", "KeyW"), "mod+w")).toBe(true);
    expect(match(alt("\u0446", "KeyW"), "alt+w")).toBe(true);
    // Hebrew has an apostrophe on W; Arabic a tilde on Shift+Z, Thai a bracket.
    expect(match(mod("'", "KeyW", { keyCode: 87 }), "mod+w")).toBe(true);
    // Azerbaijani has no W; Windows gives its \u00dc the key code of one.
    expect(match(mod("\u00fc", "KeyW", { keyCode: 87 }), "mod+w")).toBe(true);
    for (const key of ["~", "("]) {
      const redo = mod(key, "KeyZ", { shiftKey: true, keyCode: 90 });
      expect(match(redo, "mod+shift+z")).toBe(true);
    }
  });

  it("goes by the system's letter where Option types a symbol or an accent", () => {
    // Option+L is @ on a German Mac, and Option+N waits for a letter.
    expect(match(alt("@", "KeyL", 76), "alt+l")).toBe(true);
    expect(match(alt("Dead", "KeyN"), "alt+n")).toBe(true);
    // Option+W and Option+Z on an AZERTY Mac.
    expect(match(alt("\u2039", "KeyZ", 87), "alt+w")).toBe(true);
    expect(match(alt("\u00e5", "KeyW", 90), "alt+w")).toBe(false);
  });

  it("keeps brackets by their place where a letter sits there", () => {
    // Turkish F has Q on the key that QWERTY has as [.
    expect(match(alt("q", "BracketLeft", 81), "alt+[")).toBe(true);
  });
});

describe("what Ctrl+W does", () => {
  const press = { repeat: false, tab: true, dialog: false };

  it("closes one tab for each press", () => {
    expect(closeKey(press)).toEqual({ take: true, close: true });
    expect(closeKey({ ...press, repeat: true })).toEqual({ take: true, close: false });
  });

  it("closes nothing behind a dialog", () => {
    expect(closeKey({ ...press, dialog: true })).toEqual({ take: true, close: false });
    expect(closeKey({ ...press, tab: false, dialog: true })).toEqual({ take: true, close: false });
  });

  it("is left to the window once no tab is open, unless held down", () => {
    expect(closeKey({ ...press, tab: false })).toEqual({ take: false, close: false });
    expect(closeKey({ repeat: true, tab: false, dialog: false }).take).toBe(true);
  });
});

describe("the key shown for closing a tab", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("is Alt+W in a browser, which keeps Ctrl+W", () => {
    expect(CLOSE_TAB).toBe("alt+w");
    expect(SHORTCUTS).toContainEqual({ combo: "alt+w", action: "Close the tab" });
  });

  it("is Ctrl+W in the desktop app", async () => {
    vi.resetModules();
    vi.stubGlobal("__TAURI_INTERNALS__", {});
    const keys = await import("./keys");
    expect(keys.CLOSE_TAB).toBe("mod+w");
    expect(keys.SHORTCUTS).toContainEqual({ combo: "mod+w", action: "Close the tab" });
  });
});
