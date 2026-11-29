import { describe, it, expect, beforeEach, vi } from "vitest";
import { installChromeStub, type ChromeStub } from "./testing/chrome-stub.ts";
import { hasUndo, peekUndoEntry, executeUndo } from "./undo.ts";
import { getArchive } from "./archive.ts";
import { runAction, runTile, ACTION_HANDLERS, mergeStatus, markdownLink, sortGroup, extractGroup, type ActionContext } from "./actions.ts";
import type { SearchResult } from "./search.ts";

// The palette's action behaviour used to live in a switch inside App.svelte and was reachable
// only by mounting the component. These exercise the handlers directly.

let stub: ChromeStub;
let filePickerOpened: number;

beforeEach(() => {
  stub = installChromeStub();
  stub.currentWindowId = 1;
  stub.windows = [{ id: 1 }, { id: 2 }];
  filePickerOpened = 0;
});

const asResult = (t: { id: number; url?: string; title?: string; groupTitle?: string }): SearchResult =>
  ({ tabId: t.id, url: t.url ?? "", title: t.title ?? "", groupTitle: t.groupTitle } as SearchResult);

/** Build a context; `matches` are the tabs the user's query resolved to. */
function ctx(over: Partial<ActionContext> = {}): ActionContext {
  const matchingTabs = over.matchingTabs ?? [];
  return {
    query: "",
    matchingTabs,
    tabIds: over.tabIds ?? matchingTabs.map((t) => t.tabId!),
    currentWindowId: 1,
    rankTabs: () => [],
    requestFilePicker: () => { filePickerOpened++; },
    ...over,
  };
}

function seedTabs() {
  stub.openTabs = [
    { id: 1, url: "https://a.com", title: "A", pinned: false, windowId: 1, groupId: -1, index: 0, active: true },
    { id: 2, url: "https://b.com", title: "B", pinned: false, windowId: 1, groupId: -1, index: 1 },
    { id: 3, url: "https://c.com", title: "C", pinned: false, windowId: 1, groupId: -1, index: 2 },
  ];
}

describe("runAction dispatch", () => {
  it("returns null for a prefix with no handler, so /aigroup stays with the caller", async () => {
    expect(await runAction("aigroup", ctx())).toBeNull();
    expect(await runAction("nonsense", ctx())).toBeNull();
  });

  // Regroup is a tile with no slash command behind it; typing it must not reach the tile.
  it("does not run a tile-only row as a command", async () => {
    expect(await runAction("regroup", ctx())).toBeNull();
  });

  it("does not resolve a prefix through Object.prototype", async () => {
    expect(await runAction("constructor", ctx())).toBeNull();
    expect(await runTile("toString", ctx())).toBeNull();
  });

  // The old names of the lock commands, still typed from muscle memory.
  it("runs /pin, /unpin, /pingroup and /unpingroup as the lock commands", async () => {
    stub.openTabs = [
      { id: 1, url: "https://a.com", title: "A", pinned: false, windowId: 1, groupId: 5, index: 0, active: true },
    ];
    stub.groups = [{ id: 5, title: "Work", windowId: 1 }];
    // Locks live in storage, so each run starts from the tab and its group both held.
    const run = async (prefix: string) => {
      await runAction("lock", ctx({ query: "^" }));
      await runAction("lockgroup", ctx({ query: "^" }));
      return runAction(prefix, ctx({ query: "^" }));
    };
    const pairs = [["pin", "lock"], ["unpin", "unlock"], ["pingroup", "lockgroup"], ["unpingroup", "unlockgroup"]];
    for (const [alias, target] of pairs) {
      expect(await run(alias), `/${alias}`).toEqual(await run(target));
    }
  });
});

describe("/mergeall", () => {
  it("moves pinned tabs too, where /merge leaves them, and records an undo entry", async () => {
    stub.openTabs = [
      { id: 1, url: "https://a.com", pinned: false, windowId: 1, groupId: -1, index: 0, active: true },
      { id: 2, url: "https://p.com", pinned: true, windowId: 2, groupId: -1, index: 0 },
      { id: 3, url: "https://b.com", pinned: false, windowId: 2, groupId: -1, index: 1 },
    ];

    expect(await runAction("merge", ctx())).toEqual({ message: "Merged 1 tab(s)", acted: true });
    expect(stub.openTabs.find((t) => t.id === 2)!.windowId).toBe(2);

    expect(await runAction("mergeall", ctx())).toEqual({ message: "Merged 1 tab(s)", acted: true });
    expect(stub.openTabs.every((t) => t.windowId === 1)).toBe(true);
    expect((await peekUndoEntry())?.type).toBe("group");
  });
});

// A tile runs its command's handler unless it has one of its own, so the grid and the palette
// cannot report different things for the same work.
describe("runTile", () => {
  const domains = () => {
    stub.windows = [{ id: 1 }];
    stub.openTabs = [
      { id: 1, url: "https://github.com/one", title: "G1", pinned: false, windowId: 1, groupId: -1, index: 0, active: true },
      { id: 2, url: "https://example.com/a", title: "E1", pinned: false, windowId: 1, groupId: -1, index: 1 },
      { id: 3, url: "https://github.com/two", title: "G2", pinned: false, windowId: 1, groupId: -1, index: 2 },
      { id: 4, url: "https://example.com/b", title: "E2", pinned: false, windowId: 1, groupId: -1, index: 3 },
    ];
  };

  it("runs the bare command for a tile without a handler of its own", async () => {
    domains();
    expect(await runTile("sort", ctx())).toEqual({ message: "Sorted tabs by domain", acted: true });
    expect((await peekUndoEntry())?.type).toBe("group");
  });

  it("groups every loose tab by domain for Group+, where /group groups only the matches", async () => {
    domains();
    expect(await runTile("group", ctx())).toEqual({ message: "Grouped", acted: true });
    expect(stub.openTabs.every((t) => t.groupId !== -1)).toBe(true);
    expect((await peekUndoEntry())?.type).toBe("group");

    // The command of the same name, bare, has no matches to act on.
    expect(await runAction("group", ctx())).toEqual({ acted: false });
  });

  it("ungroups every group for the Ungroup tile, where bare /ungroup takes only the active tab", async () => {
    domains();
    for (const t of stub.openTabs) t.groupId = t.url!.includes("github") ? 7 : 8;
    stub.groups = [{ id: 7, title: "github", windowId: 1 }, { id: 8, title: "example", windowId: 1 }];

    expect(await runTile("ungroup", ctx())).toEqual({ message: "Ungrouped all", acted: true });
    expect(stub.ungroupedIds.sort()).toEqual([1, 2, 3, 4]);
    expect(await hasUndo()).toBe(true);
  });

  it("regroups from scratch for the Regroup tile, and leaves an undo entry", async () => {
    domains();
    for (const t of stub.openTabs) t.groupId = 9;
    stub.groups = [{ id: 9, title: "Mixed", windowId: 1 }];

    expect(await runTile("regroup", ctx())).toEqual({ message: "Regrouped", acted: true });
    const groupOf = (id: number) => stub.openTabs.find((t) => t.id === id)!.groupId;
    expect(groupOf(1)).toBe(groupOf(3));
    expect(groupOf(2)).toBe(groupOf(4));
    expect(groupOf(1)).not.toBe(groupOf(2));
    expect((await peekUndoEntry())?.type).toBe("group");
  });

  it("runs an alias tile's target command", async () => {
    domains();
    expect(await runTile("pingroup", ctx())).toEqual(await runAction("lockgroup", ctx()));
  });
});

describe("/close", () => {
  beforeEach(seedTabs);

  it("snapshots then closes the matched tabs", async () => {
    const r = await runAction("close", ctx({ matchingTabs: [asResult({ id: 2, url: "https://b.com" })] }));
    expect(r).toEqual({ message: "Closed 1 tab(s)", acted: true });
    expect(stub.removedIds).toEqual([2]);
    expect((await peekUndoEntry())?.type).toBe("close");
  });

  it("does nothing, and reports nothing, when the query matched no tabs", async () => {
    const r = await runAction("close", ctx({ query: "zzz" }));
    expect(r).toEqual({ acted: false });
    expect(stub.removedIds).toEqual([]);
    expect(await hasUndo()).toBe(false);
  });
});

describe("/archive", () => {
  beforeEach(seedTabs);

  it("writes the archive before closing the tabs", async () => {
    const r = await runAction("archive", ctx({
      matchingTabs: [asResult({ id: 2, url: "https://b.com", title: "B", groupTitle: "Work" })],
    }));
    expect(r).toEqual({ message: "Archived 1 tab(s)", acted: true });
    const archive = await getArchive();
    expect(archive).toHaveLength(1);
    expect(archive[0]).toMatchObject({ url: "https://b.com", title: "B", groupName: "Work" });
    expect(stub.removedIds).toEqual([2]);
  });

  it("is a no-op with no matches", async () => {
    expect(await runAction("archive", ctx({ query: "zzz" }))).toEqual({ acted: false });
    expect(await getArchive()).toEqual([]);
  });

  // It closed every match while archiveTabs kept only the ones with a real URL, so
  // "Archived 1" could close two — and the second one was gone for good.
  it("closes only the tabs it actually archived", async () => {
    const r = await runAction("archive", ctx({
      matchingTabs: [
        asResult({ id: 2, url: "https://b.com", title: "B" }),
        asResult({ id: 3, url: "chrome://newtab/", title: "New Tab" }),
      ],
    }));
    expect(r).toEqual({ message: "Archived 1 tab(s)", acted: true });
    expect(stub.removedIds).toEqual([2]);
    expect(stub.openTabs.map((t) => t.id)).toEqual([1, 3]);
  });

  // The only destructive handler that took no snapshot: Ctrl+Z after /archive popped whatever
  // older entry happened to be on the stack.
  it("snapshots the close so undo can bring the tabs back", async () => {
    await runAction("archive", ctx({ matchingTabs: [asResult({ id: 2, url: "https://b.com", title: "B" })] }));
    const top = await peekUndoEntry();
    expect(top?.type).toBe("close");
    expect((top?.data as { url: string }[]).map((d) => d.url)).toEqual(["https://b.com"]);
  });

  it("reports, and closes nothing, when no match can be archived", async () => {
    const r = await runAction("archive", ctx({
      matchingTabs: [asResult({ id: 3, url: "chrome://newtab/", title: "New Tab" })],
    }));
    expect(r).toEqual({ message: "Nothing to archive", acted: false });
    expect(stub.removedIds).toEqual([]);
    expect(await getArchive()).toEqual([]);
  });
});

describe("/group and /ungroup", () => {
  beforeEach(seedTabs);

  it("names the new group after the query", async () => {
    const r = await runAction("group", ctx({
      query: "Research",
      matchingTabs: [asResult({ id: 1 }), asResult({ id: 2 })],
    }));
    expect(r?.message).toBe("Grouped 2 tab(s)");
    expect(stub.groupUpdates).toEqual([expect.objectContaining({ title: "Research" })]);
  });

  it("falls back to the label 'Grouped' for a bare /group", async () => {
    await runAction("group", ctx({ matchingTabs: [asResult({ id: 1 })] }));
    expect(stub.groupUpdates).toEqual([expect.objectContaining({ title: "Grouped" })]);
  });

  it("ungroups the matched tabs", async () => {
    stub.openTabs[0].groupId = 7;
    stub.openTabs[1].groupId = 7;
    const r = await runAction("ungroup", ctx({ matchingTabs: [asResult({ id: 1 }), asResult({ id: 2 })] }));
    expect(r?.message).toBe("Ungrouped 2 tab(s)");
    expect(stub.ungroupedIds.sort()).toEqual([1, 2]);
  });

  it("falls back to the active tab for a bare /ungroup", async () => {
    stub.openTabs[0].groupId = 7;
    const r = await runAction("ungroup", ctx());
    expect(r?.message).toBe("Ungrouped current tab");
    expect(stub.ungroupedIds).toEqual([1]);
  });

  // The fallback is for a *bare* command only. A query that matched nothing must not silently
  // redirect the action onto whatever tab happens to be focused.
  it("does not fall back to the active tab when a query matched nothing", async () => {
    stub.openTabs[0].groupId = 7;
    expect(await runAction("ungroup", ctx({ query: "zzz" }))).toEqual({ acted: false });
    expect(stub.ungroupedIds).toEqual([]);
  });

  it("does nothing for a bare /ungroup when the active tab has no group", async () => {
    expect(await runAction("ungroup", ctx())).toEqual({ acted: false });
    expect(stub.ungroupedIds).toEqual([]);
  });
});

describe("/sort", () => {
  it("accepts title, url, domain and recent", async () => {
    for (const by of ["title", "url", "domain", "recent"]) {
      expect((await runAction("sort", ctx({ query: by })))?.message).toBe(`Sorted tabs by ${by}`);
    }
  });

  it("reads the mode case-blind and ignores trailing spaces", async () => {
    expect((await runAction("sort", ctx({ query: "Recent " })))?.message).toBe("Sorted tabs by recent");
    expect((await runAction("sort", ctx({ query: "TITLE" })))?.message).toBe("Sorted tabs by title");
  });

  it("falls back to domain for anything else", async () => {
    expect((await runAction("sort", ctx({ query: "sideways" })))?.message).toBe("Sorted tabs by domain");
    expect((await runAction("sort", ctx()))?.message).toBe("Sorted tabs by domain");
  });
});

describe("/mute and /unmute", () => {
  beforeEach(seedTabs);

  it("mutes the matched tabs", async () => {
    const r = await runAction("mute", ctx({ matchingTabs: [asResult({ id: 2 }), asResult({ id: 3 })] }));
    expect(r?.message).toBe("Muted 2 tab(s)");
  });

  it("falls back to the active tab when the command is bare", async () => {
    expect((await runAction("unmute", ctx()))?.message).toBe("Unmuted active tab");
  });

  it("stays put when a query matched nothing", async () => {
    expect(await runAction("mute", ctx({ query: "zzz" }))).toEqual({ acted: false });
  });

  // The loop awaited each update in turn, so the first id that had gone stale threw and the
  // tabs after it in the list were never touched.
  it("mutes the rest of the batch when one tab is already gone", async () => {
    const realUpdate = chrome.tabs.update;
    (chrome.tabs as unknown as { update: (id: number, props: object) => Promise<unknown> }).update =
      async (id, props) => {
        if (id === 2) throw new Error("No tab with id: 2");
        return realUpdate(id, props);
      };

    const r = await runAction("mute", ctx({ matchingTabs: [asResult({ id: 2 }), asResult({ id: 3 })] }));
    expect(r?.message).toBe("Muted 2 tab(s)");
    expect(stub.openTabs.find((t) => t.id === 3)!.muted).toBe(true);
  });
});

describe("/vol", () => {
  beforeEach(seedTabs);

  it("rejects a non-numeric argument with usage help", async () => {
    expect(await runAction("vol", ctx({ query: "loud" }))).toEqual({
      message: "Usage: /vol 50 [search]",
      acted: true,
    });
  });

  it("clamps above 100", async () => {
    const r = await runAction("vol", ctx({ query: "500" }));
    expect(r?.message).toBe("Volume 100% on active tab");
  });

  it("reports partial success when some tabs are not scriptable", async () => {
    stub.failScriptingIds = new Set([3]);
    const targets = [asResult({ id: 2 }), asResult({ id: 3 })];
    const r = await runAction("vol", ctx({ query: "40 media", rankTabs: () => targets }));
    expect(r?.message).toContain("Volume 40% on 1/2 tab(s)");
    expect(r?.message).toContain("need page access");
  });

  it("reports plain success when every target took the change", async () => {
    const targets = [asResult({ id: 2 }), asResult({ id: 3 })];
    const r = await runAction("vol", ctx({ query: "40 media", rankTabs: () => targets }));
    expect(r?.message).toBe("Volume 40% on 2 tab(s)");
  });

  it("says so when the active tab cannot be scripted", async () => {
    stub.failScriptingIds = new Set([1]);
    expect((await runAction("vol", ctx({ query: "20" })))?.message)
      .toBe("Can't control volume on this page");
  });
});

describe("/discard, /reload and /freeze", () => {
  beforeEach(seedTabs);

  it("discards the matched tabs", async () => {
    const r = await runAction("discard", ctx({ matchingTabs: [asResult({ id: 2 })] }));
    expect(r?.message).toBe("Discarded 1 tab(s)");
    expect(stub.discardedIds).toEqual([2]);
  });

  it("reloads the matched tabs", async () => {
    const r = await runAction("reload", ctx({ matchingTabs: [asResult({ id: 2 }), asResult({ id: 3 })] }));
    expect(r?.message).toBe("Reloaded 2 tab(s)");
    expect(stub.reloadedIds.sort()).toEqual([2, 3]);
  });

  it("bare /freeze unloads every inactive, unpinned tab", async () => {
    const r = await runAction("freeze", ctx());
    expect(r?.message).toBe("Unloaded 2 inactive tab(s)");
    expect(stub.discardedIds.sort()).toEqual([2, 3]);
  });

  it("bare /freeze spares the active tab", async () => {
    await runAction("freeze", ctx());
    expect(stub.discardedIds).not.toContain(1);
  });

  it("bare /freeze reports when there is nothing to unload", async () => {
    stub.openTabs = [
      { id: 1, url: "https://a.com", pinned: false, windowId: 1, groupId: -1, index: 0, active: true },
    ];
    expect(await runAction("freeze", ctx())).toEqual({ message: "No tabs to unload", acted: true });
  });
});

describe("/split", () => {
  beforeEach(seedTabs);

  // Its description promises active-tab behaviour; it used to require a query and no-op without one.
  it("sends the active tab to a new window when invoked bare", async () => {
    const before = stub.windows.length;
    const r = await runAction("split", ctx());
    expect(r).toEqual({ message: "Split tab to new window", acted: true });
    expect(stub.windows.length).toBe(before + 1);
    expect(stub.openTabs.find((t) => t.id === 1)!.windowId).not.toBe(1);
  });

  it("sends the first match when a query resolved tabs", async () => {
    await runAction("split", ctx({ matchingTabs: [asResult({ id: 3 })] }));
    expect(stub.openTabs.find((t) => t.id === 3)!.windowId).not.toBe(1);
    expect(stub.openTabs.find((t) => t.id === 1)!.windowId).toBe(1);
  });

  it("still does nothing when a query matched no tabs", async () => {
    const before = stub.windows.length;
    expect(await runAction("split", ctx({ query: "zzz" }))).toEqual({ acted: false });
    expect(stub.windows.length).toBe(before);
  });
});

describe("/focus and /unfocus", () => {
  beforeEach(seedTabs);

  it("flags that saved-workspace state changed so the caller re-reads it", async () => {
    const r = await runAction("focus", ctx());
    expect(r?.workspaceChanged).toBe(true);
    expect(r?.message).toBe("Saved 3 tab(s), focus mode on");
  });

  it("reports an empty stack on /unfocus", async () => {
    expect(await runAction("unfocus", ctx())).toEqual({
      message: "No saved workspace",
      acted: true,
      workspaceChanged: true,
    });
  });
});

describe("/load", () => {
  it("asks the component to open the file picker and does not count as an action", async () => {
    expect(await runAction("load", ctx())).toEqual({ acted: false });
    expect(filePickerOpened).toBe(1);
  });
});

describe("/readlater", () => {
  it("adds the matched tabs to the Reading List", async () => {
    const addEntry = vi.fn(async () => {});
    (globalThis.chrome as any).readingList = { addEntry };
    const r = await runAction("readlater", ctx({ matchingTabs: [asResult({ id: 2, url: "https://b.com", title: "B" })] }));
    expect(r).toEqual({ message: "Added 1 to Reading List", acted: true });
    expect(addEntry).toHaveBeenCalledWith({ url: "https://b.com", title: "B", hasBeenRead: false });
  });
});

describe("/recent", () => {
  it("returns the recently-closed list without counting as an action", async () => {
    const entries = [{ title: "Gone", url: "https://gone.com" }];
    (globalThis.chrome as any).sessions = {
      getRecentlyClosed: async () => entries.map((e) => ({ tab: { ...e, sessionId: "s1" } })),
    };
    const r = await runAction("recent", ctx());
    expect(r?.acted).toBe(false);
    expect(r?.results).toHaveLength(1);
    expect(r?.message).toBeUndefined();
  });

  it("says so when there is nothing recently closed", async () => {
    (globalThis.chrome as any).sessions = { getRecentlyClosed: async () => [] };
    const r = await runAction("recent", ctx());
    expect(r?.message).toBe("No recently closed tabs");
    expect(r?.results).toEqual([]);
  });
});

describe("/restore", () => {
  it("restores the most recent session", async () => {
    const restore = vi.fn(async () => {});
    (globalThis.chrome as any).sessions = {
      getRecentlyClosed: async () => [{ tab: { sessionId: "abc" } }],
      restore,
    };
    expect((await runAction("restore", ctx()))?.message).toBe("Restored last closed");
    expect(restore).toHaveBeenCalledWith("abc");
  });

  it("reports an empty session list", async () => {
    (globalThis.chrome as any).sessions = { getRecentlyClosed: async () => [] };
    expect((await runAction("restore", ctx()))?.message).toBe("No recently closed tabs");
  });
});

describe("/sidepanel", () => {
  it("opens against the current window", async () => {
    const open = vi.fn(async () => {});
    (globalThis.chrome as any).sidePanel = { open };
    expect((await runAction("sidepanel", ctx({ currentWindowId: 42 })))?.message).toBe("Opened Side Panel");
    expect(open).toHaveBeenCalledWith({ windowId: 42 });
  });
});

describe("/branch and /branchup", () => {
  // The journey these exist for: a listing page, the articles opened from it, and a sub-link
  // opened from one of those articles.
  const hn = () => {
    stub.windows = [{ id: 1 }];
    stub.openTabs = [
      { id: 1, url: "https://news.ycombinator.com", title: "Hacker News", pinned: false, windowId: 1, groupId: -1, index: 0 },
      { id: 2, url: "https://a.com", pinned: false, windowId: 1, groupId: -1, index: 1 },
      { id: 3, url: "https://b.com", pinned: false, windowId: 1, groupId: -1, index: 2 },
      { id: 4, url: "https://b.com/deep", pinned: false, windowId: 1, groupId: -1, index: 3, active: true },
    ];
    stub.sessionData.tabParents = { 2: 1, 3: 1, 4: 3 };
  };
  const groupOf = (id: number) => stub.openTabs.find((t) => t.id === id)!.groupId;
  const membersWith = (id: number) =>
    stub.openTabs.filter((t) => t.groupId === groupOf(id)).map((t) => t.id).sort();

  it("/branch gathers the active tab's whole subtree", async () => {
    hn();
    stub.openTabs.find((t) => t.id === 4)!.active = false;
    stub.openTabs.find((t) => t.id === 3)!.active = true;
    const r = await ACTION_HANDLERS.branch(ctx());
    expect(r.acted).toBe(true);
    expect(membersWith(3)).toEqual([3, 4]);
  });

  it("/branchup starts one level up from the active tab", async () => {
    hn();
    await ACTION_HANDLERS.branchup(ctx());
    expect(membersWith(4)).toEqual([3, 4]);
  });

  // The command advertises that running it again climbs. It only does if it walks past the
  // ancestors the previous run pulled into the active tab's group.
  it("/branchup climbs a level each time it is run", async () => {
    hn();
    await ACTION_HANDLERS.branchup(ctx());
    expect(membersWith(4)).toEqual([3, 4]);

    await ACTION_HANDLERS.branchup(ctx());
    expect(membersWith(4)).toEqual([1, 2, 3, 4]);

    // Third run: the whole chain is now inside the group, so the walk consumes it and stops.
    // "No parent tab" would be false here — tab 1 is a parent, it is just already gathered.
    const r = await ACTION_HANDLERS.branchup(ctx());
    expect(r.acted).toBe(false);
    expect(r.message).toMatch(/already gathered/);
  });

  it("names a pinned root as the reason rather than blaming what it opened", async () => {
    hn();
    stub.openTabs = stub.openTabs.filter((t) => t.id !== 2 && t.id !== 4);
    stub.openTabs.find((t) => t.id === 1)!.pinned = true;
    stub.openTabs.find((t) => t.id === 3)!.active = true;
    stub.sessionData.tabParents = { 3: 1 };
    const r = await ACTION_HANDLERS.branchup(ctx());
    expect(r.acted).toBe(false);
    expect(r.message).toMatch(/pinned/);
  });

  it("still reports 'opened nothing' for an unpinned lone tab", async () => {
    hn();
    stub.openTabs = stub.openTabs.filter((t) => t.id === 4);
    stub.sessionData.tabParents = {};
    const r = await ACTION_HANDLERS.branch(ctx());
    expect(r.message).toMatch(/No tabs were opened/);
  });

  it("uses the trailing text as the group title", async () => {
    hn();
    // Stand on the listing page, not the leaf article, so there is a branch to name.
    stub.openTabs.find((t) => t.id === 4)!.active = false;
    stub.openTabs.find((t) => t.id === 1)!.active = true;
    await ACTION_HANDLERS.branch(ctx({ query: "Morning read" }));
    expect(stub.groupUpdates.at(-1)!.title).toBe("Morning read");
    expect(membersWith(1)).toEqual([1, 2, 3, 4]);
  });

  it("falls back to the root tab's title when no name is given", async () => {
    hn();
    stub.openTabs.find((t) => t.id === 4)!.active = false;
    stub.openTabs.find((t) => t.id === 1)!.active = true;
    await ACTION_HANDLERS.branch(ctx());
    expect(stub.groupUpdates.at(-1)!.title).toBe("Hacker News");
  });

  // Chrome drops tabs opened from a grouped tab into that group by itself, so the second run
  // is mostly about strays. Rebuilding the group for them would cost its collapse state, its
  // colour and any saved-group identity — and would make Ctrl+Z pop a no-op.
  describe("running /branch again", () => {
    const gathered = () => {
      hn();
      stub.openTabs.find((t) => t.id === 4)!.active = false;
      stub.openTabs.find((t) => t.id === 1)!.active = true;
      for (const t of stub.openTabs) if ([1, 2, 3].includes(t.id)) t.groupId = 50;
      stub.groups = [{ id: 50, title: "Morning read", color: "pink", windowId: 1 }];
    };

    it("adds the tabs opened since to the same group", async () => {
      gathered();
      const r = await ACTION_HANDLERS.branch(ctx());
      expect(r.acted).toBe(true);
      expect(r.message).toMatch(/^Added 1 tab\(s\) to "Morning read"/);
      expect(groupOf(4)).toBe(50);
      expect(stub.groups).toHaveLength(1);
    });

    it("says so and touches nothing when the branch is already whole", async () => {
      gathered();
      stub.openTabs.find((t) => t.id === 4)!.groupId = 50;
      const undoKeys = () => Object.keys(stub.sessionData).filter((k) => k.startsWith("tabOrdo_undo:"));
      const before = undoKeys();
      const r = await ACTION_HANDLERS.branch(ctx());
      expect(r.acted).toBe(false);
      expect(r.message).toMatch(/already gathered in "Morning read"/);
      expect(undoKeys()).toEqual(before);
      expect(stub.moves).toEqual([]);
    });

    it("renames the group when the only change asked for is a name", async () => {
      gathered();
      stub.openTabs.find((t) => t.id === 4)!.groupId = 50;
      const r = await ACTION_HANDLERS.branch(ctx({ query: "Evening read" }));
      expect(r.acted).toBe(true);
      expect(r.message).toMatch(/^Renamed branch group to "Evening read"/);
      expect(stub.groupUpdates).toEqual([{ id: 50, title: "Evening read" }]);
    });

    it("still builds a fresh group when the root sits in a group with strangers", async () => {
      gathered();
      // 9 is unrelated to the branch but auto-grouped alongside the listing page.
      stub.openTabs.push({ id: 9, url: "https://news.ycombinator.com/x", pinned: false, windowId: 1, groupId: 50, index: 4 });
      const r = await ACTION_HANDLERS.branch(ctx());
      expect(r.message).toMatch(/^Grouped 4 tab\(s\)/);
      expect(groupOf(1)).not.toBe(50);
      expect(groupOf(9)).toBe(50);
    });
  });

  // Chrome rejects tabs.group while a tab is being dragged. groupBranch groups before it moves
  // anything precisely so that rejection lands on an untouched strip.
  const twoWindowBranch = () => {
    stub.windows = [{ id: 1 }, { id: 2 }];
    stub.openTabs = [
      { id: 1, url: "https://news.ycombinator.com", title: "Hacker News", pinned: false, windowId: 1, groupId: -1, index: 0, active: true },
      { id: 2, url: "https://a.com", pinned: false, windowId: 1, groupId: -1, index: 1 },
      { id: 4, url: "https://a.com/deep", pinned: false, windowId: 2, groupId: -1, index: 0 },
    ];
    stub.sessionData.tabParents = { 2: 1, 4: 2 };
  };

  it("mutates nothing when the group call is rejected outright", async () => {
    twoWindowBranch();
    stub.failGroup = true;

    await expect(ACTION_HANDLERS.branch(ctx())).rejects.toThrow();

    // The stray was never moved: grouping comes first, so the rejection costs nothing.
    expect(stub.openTabs.find((t) => t.id === 4)!.windowId).toBe(2);
    expect(stub.openTabs.every((t) => t.groupId === -1)).toBe(true);
  });

  // The residual half-state: the group exists, and the stray moved but never joined it. The
  // snapshot is taken before any of it so Ctrl+Z can still put that tab back — dropping the
  // entry on failure would discard the only record of a real mutation.
  it("leaves an undo entry that can recover a stray stranded mid-operation", async () => {
    twoWindowBranch();
    const realGroup = chrome.tabs.group;
    let calls = 0;
    // Succeed for the seed group, fail when the stray tries to join it.
    (chrome.tabs as unknown as { group: unknown }).group = async (opts: never) =>
      ++calls > 1 ? Promise.reject(new Error("Tabs cannot be edited right now")) : realGroup(opts);

    await expect(ACTION_HANDLERS.branch(ctx())).rejects.toThrow();
    (chrome.tabs as unknown as { group: unknown }).group = realGroup;

    expect(stub.openTabs.find((t) => t.id === 4)!.windowId).toBe(1); // the move did land
    // UndoEntry.data is `unknown`; the "group" entries are GroupAssignment[], which isn't exported.
    const data = (await peekUndoEntry())?.data as { tabId: number; windowId?: number }[] | undefined;
    expect(data?.find((d) => d.tabId === 4)?.windowId).toBe(2); // and undo can reverse it
  });

  // Guards snapshotBeforeGroup's cost. It snapshots every tab in every window, which looks
  // wasteful for a 3-tab branch — but grouping makes members contiguous and so displaces
  // non-members, and executeUndo rebuilds the strip by reinserting snapshotted tabs at their
  // recorded index. Scope the snapshot to branch members and the tabs it shoved aside have no
  // recorded home, so undo silently returns a different order than it started with.
  it("undo after a branch restores the strip exactly, including non-members", async () => {
    stub.windows = [{ id: 1 }];
    stub.openTabs = [1, 2, 3, 4, 5].map((id) => ({
      id, url: `https://s${id}.com`, title: `T${id}`,
      pinned: false, windowId: 1, groupId: -1, index: id - 1, active: id === 1,
    }));
    stub.sessionData.tabParents = { 3: 1, 5: 1 }; // branch {1,3,5} straddles 2 and 4

    await ACTION_HANDLERS.branch(ctx());
    expect(membersWith(1)).toEqual([1, 3, 5]);

    await executeUndo();
    const strip = [...stub.openTabs].sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
    expect(strip.map((t) => t.id)).toEqual([1, 2, 3, 4, 5]);
    expect(strip.every((t) => t.groupId === -1)).toBe(true);
  });

  it("forms the group in the window the user is looking at, not the root's", async () => {
    stub.windows = [{ id: 1 }, { id: 2 }];
    stub.openTabs = [
      { id: 1, url: "https://news.ycombinator.com", title: "HN", pinned: false, windowId: 2, groupId: -1, index: 0 },
      { id: 2, url: "https://a.com", pinned: false, windowId: 2, groupId: -1, index: 1 },
      { id: 3, url: "https://b.com", pinned: false, windowId: 1, groupId: -1, index: 0, active: true },
    ];
    stub.sessionData.tabParents = { 2: 1, 3: 1 };

    const r = await ACTION_HANDLERS.branchup(ctx());
    expect(r.acted).toBe(true);
    // The active tab must not be dragged into a window the user was not looking at.
    expect(stub.openTabs.find((t) => t.id === 3)!.windowId).toBe(1);
    expect(stub.openTabs.filter((t) => t.groupId === groupOf(3)).map((t) => t.id).sort()).toEqual([1, 2, 3]);
  });

  // The ignore list protects the group, not the automation — ungroupAll already honours it,
  // and a branch that dissolves a protected group is /ungroup wearing a different verb.
  it("leaves an ignore-listed group intact and says it did", async () => {
    hn();
    stub.localData.rulesConfig = { ignoreGroupNames: [{ pattern: "Work", enabled: true }] };
    stub.openTabs.find((t) => t.id === 2)!.groupId = 50;
    stub.groups = [{ id: 50, title: "Work", windowId: 1 }];
    stub.openTabs.find((t) => t.id === 4)!.active = false;
    stub.openTabs.find((t) => t.id === 1)!.active = true;

    const r = await ACTION_HANDLERS.branch(ctx());
    expect(r.acted).toBe(true);
    expect(stub.openTabs.find((t) => t.id === 2)!.groupId).toBe(50); // still in "Work"
    expect(membersWith(1)).toEqual([1, 3, 4]);
    expect(r.message).toMatch(/1 left in protected group/);
  });

  // A pinned member is not a protected-group member, and telling the user to go look for a
  // group that does not exist in their profile is worse than saying nothing.
  it("names pinning as the reason for a pinned member, not a protected group", async () => {
    hn();
    stub.groups = [];
    stub.openTabs.find((t) => t.id === 2)!.pinned = true;
    stub.openTabs.find((t) => t.id === 4)!.active = false;
    stub.openTabs.find((t) => t.id === 1)!.active = true;

    const r = await ACTION_HANDLERS.branch(ctx());
    expect(r.message).toMatch(/1 pinned/);
    expect(r.message).not.toMatch(/protected group/);
  });

  it("does not count the left-out root a second time as a skipped member", async () => {
    hn();
    stub.groups = [];
    stub.openTabs = stub.openTabs.filter((t) => t.id !== 2 && t.id !== 9);
    stub.openTabs.find((t) => t.id === 1)!.pinned = true;
    stub.sessionData.tabParents = { 3: 1, 4: 1 };

    const r = await ACTION_HANDLERS.branchup(ctx());
    expect(r.message).toMatch(/root tab left out/);
    expect(r.message).not.toMatch(/pinned|protected/);
  });

  // The parent is sitting right there in the same group; claiming it was never opened from
  // another tab contradicts what the user can see, and there is no third state to recover to.
  it("says the branch is already gathered rather than denying the parent exists", async () => {
    hn();
    stub.groups = [{ id: 70, title: "Reading", windowId: 1 }];
    for (const id of [1, 3, 4]) stub.openTabs.find((t) => t.id === id)!.groupId = 70;

    const r = await ACTION_HANDLERS.branchup(ctx());
    expect(r.acted).toBe(false);
    expect(r.message).toMatch(/already gathered/);
    expect(r.message).not.toMatch(/wasn't opened from another/);
  });

  it("still denies a parent for a tab that genuinely has none", async () => {
    hn();
    stub.openTabs.find((t) => t.id === 4)!.active = false;
    stub.openTabs.find((t) => t.id === 1)!.active = true;

    const r = await ACTION_HANDLERS.branchup(ctx());
    expect(r.message).toMatch(/wasn't opened from another/);
  });

  it("leaves a shared group intact — Chrome refuses edits to one", async () => {
    hn();
    stub.openTabs.find((t) => t.id === 3)!.groupId = 60;
    stub.groups = [{ id: 60, title: "Shared", windowId: 1, shared: true } as never];
    stub.openTabs.find((t) => t.id === 4)!.active = false;
    stub.openTabs.find((t) => t.id === 1)!.active = true;

    const r = await ACTION_HANDLERS.branch(ctx());
    expect(stub.openTabs.find((t) => t.id === 3)!.groupId).toBe(60);
    expect(r.message).toMatch(/left in protected group/);
  });
});

// The group header's Sort and Extract called the tab functions straight from the component,
// with no snapshot, so Ctrl+Z after either popped whatever older entry was on the stack.
describe("group header Sort and Extract", () => {
  const readingGroup = () => {
    stub.windows = [{ id: 1 }];
    stub.openTabs = [
      { id: 1, url: "https://c.com", title: "C", pinned: false, windowId: 1, groupId: 5, index: 0 },
      { id: 2, url: "https://a.com", title: "A", pinned: false, windowId: 1, groupId: 5, index: 1 },
      { id: 3, url: "https://b.com", title: "B", pinned: false, windowId: 1, groupId: 5, index: 2 },
      { id: 4, url: "https://z.com", title: "Z", pinned: false, windowId: 1, groupId: -1, index: 3, active: true },
    ];
    stub.groups = [{ id: 5, title: "Reading", windowId: 1 }];
  };
  const strip = () => [...stub.openTabs].sort((a, b) => (a.index ?? 0) - (b.index ?? 0)).map((t) => t.id);

  it("undoes a group Sort rather than the entry beneath it", async () => {
    readingGroup();
    expect(await sortGroup(5, "Reading")).toBe('Sorted "Reading"');
    expect(strip()).toEqual([2, 3, 1, 4]);

    await executeUndo();
    expect(strip()).toEqual([1, 2, 3, 4]);
    expect(await hasUndo()).toBe(false);
  });

  it("undoes a group Extract, bringing the tabs back to their window", async () => {
    readingGroup();
    expect(await extractGroup(5)).toBe("Extracted 3 tab(s)");
    expect(stub.openTabs.filter((t) => t.windowId === 1).map((t) => t.id)).toEqual([4]);

    await executeUndo();
    expect(stub.openTabs.every((t) => t.windowId === 1)).toBe(true);
    expect(strip()).toEqual([1, 2, 3, 4]);
    expect(await hasUndo()).toBe(false);
  });
});

describe("mergeStatus", () => {
  it("distinguishes a clean merge from one that lost groups", () => {
    expect(mergeStatus({ moved: 0, groupsFailed: 0 })).toBe("Nothing to merge");
    expect(mergeStatus({ moved: 3, groupsFailed: 0 })).toBe("Merged 3 tab(s)");
    expect(mergeStatus({ moved: 3, groupsFailed: 2 }))
      .toBe("Merged 3 tab(s) — 2 group(s) could not be rebuilt");
  });
});


describe("/parent", () => {
  const hn = () => {
    stub.windows = [{ id: 1 }];
    stub.openTabs = [
      { id: 1, url: "https://news.ycombinator.com", title: "Hacker News", pinned: false, windowId: 1, groupId: -1, index: 0 },
      { id: 3, url: "https://b.com", pinned: false, windowId: 1, groupId: -1, index: 1 },
      { id: 4, url: "https://b.com/deep", pinned: false, windowId: 1, groupId: -1, index: 2, active: true },
    ];
    stub.sessionData.tabParents = { 3: 1, 4: 3 };
  };

  it("switches to the tab that opened the active one and closes the popup", async () => {
    hn();
    const r = await ACTION_HANDLERS.parent(ctx());
    expect(r.closePopup).toBe(true);
    expect(stub.tabUpdates.at(-1)).toEqual({ id: 3, active: true });
  });

  it("reaches a parent whose opener link Chrome has already forgotten", async () => {
    // Chrome reports no openerTabId anywhere; only the recorded map knows.
    hn();
    expect(stub.openTabs.every((t) => (t as { openerTabId?: number }).openerTabId === undefined)).toBe(true);
    await ACTION_HANDLERS.parent(ctx());
    expect(stub.tabUpdates.at(-1)!.id).toBe(3);
  });

  it("says when the tab was not opened from another", async () => {
    hn();
    stub.openTabs.find((t) => t.id === 4)!.active = false;
    stub.openTabs.find((t) => t.id === 1)!.active = true;
    const r = await ACTION_HANDLERS.parent(ctx());
    expect(r.acted).toBe(false);
    expect(r.closePopup).toBeUndefined();
    expect(r.message).toMatch(/No parent tab/);
    expect(stub.tabUpdates).toEqual([]);
  });
});

describe("browser commands", () => {
  beforeEach(seedTabs);

  it("opens a new tab, a new window and an incognito window, then leaves", async () => {
    expect(await runAction("newtab", ctx())).toEqual({ acted: false, closePopup: true });
    expect(stub.created).toEqual([{}]);
    expect(await runAction("newwindow", ctx())).toEqual({ acted: false, closePopup: true });
    expect(await runAction("incognito", ctx())).toEqual({ acted: false, closePopup: true });
    expect(stub.windowsCreated).toEqual([{}, { incognito: true }]);
  });

  it("duplicates the active tab next to it", async () => {
    expect(await runAction("duplicate", ctx())).toEqual({ message: "Duplicated tab", acted: true });
    expect(stub.openTabs.map((t) => t.url)).toEqual(["https://a.com", "https://a.com", "https://b.com", "https://c.com"]);
  });

  it("bookmarks the active tab", async () => {
    // acted, so the query clears: a second Enter must not bookmark the tab again.
    expect(await runAction("bookmark", ctx())).toEqual({ message: "Bookmarked in Other Bookmarks", acted: true });
    expect(stub.bookmarksCreated).toEqual([{ title: "A", url: "https://a.com" }]);
  });

  it("steps zoom along Chrome's stops and stops at the ends", async () => {
    expect((await runAction("zoomin", ctx()))!.message).toBe("Zoom 110%");
    expect((await runAction("zoomin", ctx()))!.message).toBe("Zoom 125%");
    expect((await runAction("zoomout", ctx()))!.message).toBe("Zoom 110%");
    expect(stub.zoom.get(1)).toBeCloseTo(1.1);
    expect(await runAction("zoomreset", ctx())).toEqual({ message: "Zoom reset", acted: false });
    expect(stub.zoom.get(1)).toBe(1);

    stub.zoom.set(1, 5);
    expect(await runAction("zoomin", ctx())).toEqual({ message: "Zoom is already at 500%", acted: false });
    stub.zoom.set(1, 0.25);
    expect(await runAction("zoomout", ctx())).toEqual({ message: "Zoom is already at 25%", acted: false });
    // A zoom the user set by hand between two stops moves to the next stop, not past it.
    stub.zoom.set(1, 0.95);
    expect((await runAction("zoomin", ctx()))!.message).toBe("Zoom 100%");
  });

  it("toggles full screen for the current window", async () => {
    expect((await runAction("fullscreen", ctx()))!.message).toBe("Full screen");
    expect((await runAction("fullscreen", ctx()))!.message).toBe("Left full screen");
    expect(stub.windowUpdates).toEqual([{ id: 1, state: "fullscreen" }, { id: 1, state: "normal" }]);
  });

  it("prints the active tab, and says so when Chrome refuses the page", async () => {
    expect(await runAction("print", ctx())).toEqual({ acted: false, closePopup: true });
    expect(stub.scriptedIds).toEqual([1]);
    // A web page Chrome refuses means the activeTab grant is missing (side panel, after a tab
    // switch): the icon click gives it back. Chrome's own pages never allow it.
    stub.failScriptingIds.add(1);
    expect(await runAction("print", ctx())).toEqual({ message: "Click the TabOrdo icon on this tab first, then print again", acted: false });
    stub.openTabs[0].url = "chrome://settings";
    expect(await runAction("print", ctx())).toEqual({ message: "Chrome does not let extensions print this page", acted: false });
  });

  // window.print() blocks its script until the dialog closes, and executeScript with it.
  it("injects a print call that runs after the script has returned", async () => {
    await runAction("print", ctx());
    const print = vi.fn();
    vi.stubGlobal("window", { print });
    vi.useFakeTimers();
    try {
      stub.scriptedFuncs[0]();
      expect(print).not.toHaveBeenCalled();
      vi.runAllTimers();
      expect(print).toHaveBeenCalledOnce();
    } finally {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });

  it("reports only the reloads Chrome did, and a failure when it did none", async () => {
    stub.failReloadIds.add(2);
    expect(await runAction("hardreload", ctx({ query: "b", tabIds: [2, 3] }))).toEqual({ message: "Reloaded 1 tab(s) without the cache", acted: true });
    stub.failReloadIds.add(3);
    expect(await runAction("hardreload", ctx({ query: "b", tabIds: [2, 3] }))).toEqual({ message: "Chrome could not reload those tabs", acted: false });
  });

  it("does not call another failure the end of the history", async () => {
    (chrome.tabs as unknown as { goBack: () => Promise<void> }).goBack = async () => { throw new Error("No tab with id: 1."); };
    await expect(runAction("back", ctx())).rejects.toThrow("No tab with id: 1.");
  });

  it("says so when Chrome cannot open the page in incognito", async () => {
    stub.failWindowCreate = true;
    expect(await runAction("private", ctx())).toEqual({ message: "Chrome cannot open this page in incognito", acted: false });
  });

  it("copies the active tab's URL", async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    try {
      expect(await runAction("copyurl", ctx())).toEqual({ message: "Copied URL", acted: false });
      expect(writeText).toHaveBeenCalledWith("https://a.com");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("downloads a screenshot of the visible page as a PNG", async () => {
    const a = { href: "", download: "", click: vi.fn() };
    vi.stubGlobal("document", { createElement: () => a });
    try {
      expect(await runAction("screenshot", ctx())).toEqual({ message: "Saved screenshot", acted: false });
      expect(a.href).toBe(stub.capture);
      expect(a.download).toMatch(/^screenshot-\d{4}-\d{2}-\d{2}-\d{2}-\d{2}-\d{2}\.png$/);
      expect(a.click).toHaveBeenCalledOnce();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("goes back and forward, and says so at either end of the history", async () => {
    expect(await runAction("back", ctx())).toEqual({ message: "Went back", acted: false });
    expect(await runAction("forward", ctx())).toEqual({ message: "Went forward", acted: false });
    expect(stub.navigations).toEqual([{ id: 1, dir: "back" }, { id: 1, dir: "forward" }]);
    stub.failNavigateIds.add(1);
    expect(await runAction("back", ctx())).toEqual({ message: "No page to go back to", acted: false });
    expect(await runAction("forward", ctx())).toEqual({ message: "No page to go forward to", acted: false });
  });

  it("hard-reloads the matches, or the active tab when nothing was typed", async () => {
    expect((await runAction("hardreload", ctx()))!.message).toBe("Reloaded 1 tab(s) without the cache");
    expect(stub.hardReloadedIds).toEqual([1]);
    expect((await runAction("hardreload", ctx({ query: "b", tabIds: [2, 3] })))!.message).toBe("Reloaded 2 tab(s) without the cache");
    expect(stub.hardReloadedIds).toEqual([1, 2, 3]);
    // A query with no match is not a request to reload the active tab.
    expect(await runAction("hardreload", ctx({ query: "zzz" }))).toEqual({ acted: false });
    expect(stub.hardReloadedIds).toEqual([1, 2, 3]);
  });

  it("copies the title, a Markdown link, and the URLs of the window or of the matches", async () => {
    const writeText = vi.fn(async (_: string) => {});
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    try {
      expect(await runAction("copytitle", ctx())).toEqual({ message: "Copied title", acted: false });
      expect(writeText).toHaveBeenLastCalledWith("A");
      expect(await runAction("copymd", ctx())).toEqual({ message: "Copied Markdown link", acted: false });
      expect(writeText).toHaveBeenLastCalledWith("[A](https://a.com)");
      expect(await runAction("copyall", ctx())).toEqual({ message: "Copied 3 URL(s)", acted: false });
      expect(writeText).toHaveBeenLastCalledWith("https://a.com\nhttps://b.com\nhttps://c.com");
      const matchingTabs = [asResult({ id: 2, url: "https://b.com" })];
      expect(await runAction("copyall", ctx({ query: "b", matchingTabs }))).toEqual({ message: "Copied 1 URL(s)", acted: false });
      expect(writeText).toHaveBeenLastCalledWith("https://b.com");
      writeText.mockClear();
      expect(await runAction("copyall", ctx({ query: "zzz" }))).toEqual({ message: "No URLs to copy", acted: false });
      expect(writeText).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("escapes what would end a Markdown link early", () => {
    expect(markdownLink("a [b] c", "https://x.com/y_(z)")).toBe("[a \\[b\\] c](https://x.com/y_%28z%29)");
    expect(markdownLink("", "https://x.com")).toBe("[https://x.com](https://x.com)");
  });

  it("bookmarks every tab in the window into one dated folder, in strip order", async () => {
    const res = await runAction("bookmarkall", ctx());
    expect(res!.message).toMatch(/^Bookmarked 3 tab\(s\) in "Tabs \d{4}-\d{2}-\d{2}"$/);
    const [folder, ...marks] = stub.bookmarksCreated;
    expect(folder.url).toBeUndefined();
    expect(marks).toEqual([
      { parentId: "1", title: "A", url: "https://a.com" },
      { parentId: "1", title: "B", url: "https://b.com" },
      { parentId: "1", title: "C", url: "https://c.com" },
    ]);
  });

  it("counts only the bookmarks Chrome accepted, and clears the query", async () => {
    stub.failBookmarkUrls.add("https://b.com");
    const res = await runAction("bookmarkall", ctx());
    expect(res!.message).toMatch(/^Bookmarked 2 of 3 tab\(s\) in "Tabs /);
    expect(res!.acted).toBe(true);
    expect(stub.bookmarksCreated.map((b) => b.url)).toEqual([undefined, "https://a.com", "https://c.com"]);
  });

  it("leaves no empty folder when Chrome refuses every bookmark", async () => {
    for (const u of ["https://a.com", "https://b.com", "https://c.com"]) stub.failBookmarkUrls.add(u);
    expect(await runAction("bookmarkall", ctx())).toEqual({ message: "Chrome could not bookmark these tabs", acted: false });
    expect(stub.bookmarksCreated).toEqual([]);
  });

  it("says so when Chrome refuses the screenshot", async () => {
    stub.captureError = "Either the '<all_urls>' or 'activeTab' permission is required.";
    expect(await runAction("screenshot", ctx())).toEqual({ message: "Click the TabOrdo icon on this tab first, then capture again", acted: false });
    stub.openTabs[0].url = "chrome://settings";
    expect(await runAction("screenshot", ctx())).toEqual({ message: "Chrome does not let extensions capture this page", acted: false });
    // Chrome allows two captures a second; that is not a refusal of the page.
    stub.captureError = "This request exceeds the MAX_CAPTURE_VISIBLE_TAB_CALLS_PER_SECOND quota.";
    expect(await runAction("screenshot", ctx())).toEqual({ message: "Too fast: wait a second, then capture again", acted: false });
  });

  it("opens the active tab in an incognito window", async () => {
    expect(await runAction("private", ctx())).toEqual({ acted: false, closePopup: true });
    expect(stub.windowsCreated).toEqual([{ url: "https://a.com", incognito: true }]);
  });

  it("minimizes, and toggles maximize", async () => {
    expect(await runAction("minimize", ctx())).toEqual({ acted: false, closePopup: true });
    expect((await runAction("maximize", ctx()))!.message).toBe("Maximized");
    expect((await runAction("maximize", ctx()))!.message).toBe("Restored window size");
    expect(stub.windowUpdates.map((u) => u.state)).toEqual(["minimized", "maximized", "normal"]);
  });

  it("closes the current window with its tabs, and only that window", async () => {
    stub.openTabs.push({ id: 9, url: "https://z.com", title: "Z", pinned: false, windowId: 2, groupId: -1, index: 0 });
    expect(await runAction("closewindow", ctx())).toEqual({ acted: false, closePopup: true });
    expect(stub.windowsRemoved).toEqual([1]);
    expect(stub.openTabs.map((t) => t.id)).toEqual([9]);
  });

  it("opens Chrome's permission page for the active tab's site, and only for a web page", async () => {
    expect(await runAction("sitesettings", ctx())).toEqual({ acted: false, closePopup: true });
    expect(stub.created.at(-1)).toEqual({ url: "chrome://settings/content/siteDetails?site=https%3A%2F%2Fa.com" });
    stub.openTabs[0].url = "chrome://extensions";
    expect(await runAction("sitesettings", ctx())).toEqual({ message: "No site settings for this page", acted: false });
  });

  it("opens Chrome's own pages", async () => {
    const pages: Record<string, string> = {
      history: "chrome://history", downloads: "chrome://downloads", bookmarks: "chrome://bookmarks",
      settings: "chrome://settings", extensions: "chrome://extensions",
      passwords: "chrome://password-manager/passwords", cleardata: "chrome://settings/clearBrowserData",
      shortcuts: "chrome://extensions/shortcuts", othertabs: "chrome://history/syncedTabs", flags: "chrome://flags",
      version: "chrome://version", about: "chrome://settings/help", searchengines: "chrome://settings/searchEngines",
      autofill: "chrome://settings/autofill", privacy: "chrome://settings/privacy",
    };
    for (const [id, url] of Object.entries(pages)) {
      expect(await runAction(id, ctx()), id).toEqual({ acted: false, closePopup: true });
      expect(stub.created.at(-1), id).toEqual({ url });
    }
  });
});
