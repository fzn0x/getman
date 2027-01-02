import { beforeEach, describe, expect, it } from "vitest";
import { closeTab, closeTabs, dialogs, isDirty, openEnvironments, tabs } from "./store.svelte";

describe("closing the Environments tab", () => {
  beforeEach(() => {
    tabs.list = [];
    dialogs.current = null;
    openEnvironments();
  });

  const edit = () => {
    const tab = tabs.list[0]!;
    if (tab.kind === "environments") tab.unsaved = true;
  };

  it("closes at once without edits", () => {
    expect(isDirty(tabs.list[0]!)).toBe(false);
    closeTab("environments");
    expect(tabs.list).toHaveLength(0);
    expect(dialogs.current).toBeNull();
  });

  it("asks first while it has edits that are not saved", () => {
    edit();
    closeTab("environments");
    expect(tabs.list).toHaveLength(1);
    expect(dialogs.current).toMatchObject({ kind: "confirm", title: "Close Environments?" });

    dialogs.current = null;
    closeTabs(["environments"]);
    expect(tabs.list).toHaveLength(1);
    expect(dialogs.current).toMatchObject({ kind: "confirm" });
  });
});
