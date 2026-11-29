// In-memory chrome API stub for vitest. Install in beforeEach; each install starts clean.

export interface StubTab {
  id: number;
  url?: string;
  title?: string;
  pinned: boolean;
  windowId: number;
  groupId: number;
  index?: number;
  active?: boolean;
  lastAccessed?: number;
  muted?: boolean;
  highlighted?: boolean;
  audible?: boolean;
  discarded?: boolean;
  /** Paused by Chrome (132+): still in memory, unlike a discarded tab. */
  frozen?: boolean;
  /** Chrome only reports this while the opener is still open — see lib/tabs/tree.ts. */
  openerTabId?: number;
}

export interface StubGroup {
  id: number;
  title?: string;
  color?: string;
  collapsed?: boolean;
  windowId?: number;
}

export interface StubWindow {
  id: number;
  type?: "normal" | "popup" | "app" | "devtools";
  incognito?: boolean;
  state?: string;
}

export interface ChromeStub {
  localData: Record<string, unknown>;
  sessionData: Record<string, unknown>;
  openTabs: StubTab[];
  groups: StubGroup[];
  /** `type` defaults to "normal" and `incognito` to false, as most tests need. */
  windows: StubWindow[];
  currentWindowId: number;
  created: { url?: string; pinned?: boolean; active?: boolean; windowId?: number }[];
  removedIds: number[];
  ungroupedIds: number[];
  discardedIds: number[];
  reloadedIds: number[];
  /** Tabs setTabVolume successfully injected into. */
  scriptedIds: number[];
  moves: { ids: number[]; windowId?: number; index?: number }[];
  groupMoves: { groupId: number; index: number }[];
  groupUpdates: { id: number; title?: string; color?: string; collapsed?: boolean }[];
  tabUpdates: { id: number; pinned?: boolean; url?: string; highlighted?: boolean; muted?: boolean; active?: boolean }[];
  failCreateUrls: Set<string>;
  /** Zoom factor per tab id; a tab not in here is at 1. */
  zoom: Map<number, number>;
  bookmarksCreated: { parentId?: string; title?: string; url?: string }[];
  /** Every windows.create, with what it was asked for. */
  windowsCreated: { tabId?: number; incognito?: boolean; url?: string }[];
  windowsRemoved: number[];
  /** URLs bookmarks.create rejects. */
  failBookmarkUrls: Set<string>;
  /** When set, tabs.captureVisibleTab rejects with this message (no activeTab grant, quota). */
  captureError: string | null;
  /** windows.create rejects. */
  failWindowCreate: boolean;
  /** Tabs tabs.reload rejects for. */
  failReloadIds: Set<number>;
  /** The `func` of every accepted scripting.executeScript, so a test can run what was injected. */
  scriptedFuncs: (() => unknown)[];
  /** tabs.reload calls that asked to bypass the cache. */
  hardReloadedIds: number[];
  /** Every tabs.goBack / tabs.goForward that Chrome accepted. */
  navigations: { id: number; dir: "back" | "forward" }[];
  /** Tabs with no history in either direction: goBack and goForward reject, as in Chrome. */
  failNavigateIds: Set<number>;
  windowUpdates: { id: number; state?: string }[];
  /** What tabs.captureVisibleTab hands back. */
  capture: string;
  /** Every storage.get, in order, with the keys it asked for. */
  storageReads: { area: string; keys: string[] }[];
  changeListeners: ((changes: Record<string, unknown>, area: string) => void)[];
  /** tabs.onUpdated listeners. tabs.update calls them for a pin change, as Chrome does. */
  tabUpdatedListeners: ((tabId: number, changeInfo: chrome.tabs.TabChangeInfo, tab: StubTab) => void)[];
  /** Make every storage.set reject, to exercise failed-write paths. */
  failWrites: boolean;
  /** Make chrome.tabs.group reject, to exercise group-restore failure. */
  failGroup: boolean;
  /** Tabs scripting.executeScript rejects for — no host permissions in the real extension. */
  failScriptingIds: Set<number>;
  /** Open tabs chrome.tabs.remove refuses to close, the way Chrome does for a tab mid-drag
   *  ("Tabs cannot be edited right now"). An id that is not open rejects by itself, as in
   *  Chrome ("No tab with id: N") — put the tab in openTabs, or don't, to choose. */
  failRemoveIds: Set<number>;
}

/**
 * Re-lay the tab strip after a move: pull `moving` out of wherever they were, reinsert them
 * into `targetWindowId` at `index` (-1 or undefined = end), then renumber every touched
 * window so `tab.index` stays 0..n-1 per window the way Chrome guarantees.
 */
function reflow(stub: ChromeStub, targetWindowId: number, moving: StubTab[], index?: number): void {
  const movingIds = new Set(moving.map((t) => t.id));
  const byWindow = new Map<number, StubTab[]>();
  for (const t of stub.openTabs) {
    if (movingIds.has(t.id)) continue;
    if (!byWindow.has(t.windowId)) byWindow.set(t.windowId, []);
    byWindow.get(t.windowId)!.push(t);
  }
  for (const list of byWindow.values()) list.sort((a, b) => (a.index ?? 0) - (b.index ?? 0));

  const target = byWindow.get(targetWindowId) ?? [];
  const at = index === undefined || index < 0 ? target.length : Math.min(index, target.length);
  target.splice(at, 0, ...moving);
  byWindow.set(targetWindowId, target);

  for (const list of byWindow.values()) list.forEach((t, i) => { t.index = i; });
  stub.openTabs = [...byWindow.values()].flat();
}

/** Tabs in a group sit contiguously in Chrome; grouping pulls stragglers together. */
function makeContiguous(stub: ChromeStub, groupId: number): void {
  const members = stub.openTabs.filter((t) => t.groupId === groupId);
  if (members.length < 2) return;
  const windowId = members[0].windowId;
  const anchor = Math.min(...members.map((t) => t.index ?? 0));
  reflow(stub, windowId, members.sort((a, b) => (a.index ?? 0) - (b.index ?? 0)), anchor);
}

export function installChromeStub(): ChromeStub {
  const stub: ChromeStub = {
    localData: {},
    sessionData: {},
    openTabs: [],
    groups: [],
    windows: [{ id: 1 }],
    currentWindowId: 1,
    created: [],
    removedIds: [],
    ungroupedIds: [],
    discardedIds: [],
    reloadedIds: [],
    scriptedIds: [],
    moves: [],
    groupMoves: [],
    groupUpdates: [],
    tabUpdates: [],
    failCreateUrls: new Set(),
    zoom: new Map(),
    bookmarksCreated: [],
    windowsCreated: [],
    windowsRemoved: [],
    failBookmarkUrls: new Set(),
    captureError: null,
    failWindowCreate: false,
    failReloadIds: new Set(),
    scriptedFuncs: [],
    hardReloadedIds: [],
    navigations: [],
    failNavigateIds: new Set(),
    windowUpdates: [],
    capture: "data:image/png;base64,AAAA",
    storageReads: [],
    changeListeners: [],
    tabUpdatedListeners: [],
    failWrites: false,
    failGroup: false,
    failScriptingIds: new Set(),
    failRemoveIds: new Set(),
  };

  let nextTabId = 1000;
  let nextGroupId = 100;
  let nextWindowId = 900;

  const storageArea = (data: Record<string, unknown>, areaName: string) => ({
    get: async (keys: string | string[] | null) => {
      // null = the whole area, exactly like real chrome.storage. Recorded as "*".
      if (keys === null) {
        stub.storageReads.push({ area: areaName, keys: ["*"] });
        return { ...data };
      }
      const arr = Array.isArray(keys) ? keys : [keys];
      // Recorded so tests can assert *which* keys a read pulls in. chrome.storage
      // deserializes every key you name, so naming a big one you don't need is a real cost.
      stub.storageReads.push({ area: areaName, keys: [...arr] });
      const out: Record<string, unknown> = {};
      for (const k of arr) if (k in data) out[k] = data[k];
      return out;
    },
    // Chrome 130+. Names only — no value is deserialised, which is the whole point of the
    // callers that reach for it. Recorded as "<keys>" so tests can tell it from a get.
    getKeys: async () => {
      stub.storageReads.push({ area: areaName, keys: ["<keys>"] });
      return Object.keys(data);
    },
    set: async (items: Record<string, unknown>) => {
      if (stub.failWrites) throw new Error("stub: storage write failed");
      const changes: Record<string, { oldValue?: unknown; newValue?: unknown }> = {};
      for (const [k, v] of Object.entries(items)) {
        changes[k] = { oldValue: data[k], newValue: v };
      }
      Object.assign(data, structuredClone(items));
      // Real Chrome delivers onChanged to other contexts asynchronously; deliver on a
      // microtask rather than inline so tests can observe the pre-delivery window.
      for (const fn of stub.changeListeners) {
        void Promise.resolve().then(() => fn(structuredClone(changes), areaName));
      }
    },
    remove: async (keys: string | string[]) => {
      const arr = Array.isArray(keys) ? keys : [keys];
      const changes: Record<string, { oldValue?: unknown }> = {};
      for (const k of arr) {
        changes[k] = { oldValue: data[k] };
        delete data[k];
      }
      for (const fn of stub.changeListeners) {
        void Promise.resolve().then(() => fn(structuredClone(changes), areaName));
      }
    },
  });

  globalThis.chrome = {
    storage: {
      local: storageArea(stub.localData, "local"),
      session: storageArea(stub.sessionData, "session"),
      onChanged: {
        addListener: (fn: (changes: Record<string, unknown>, area: string) => void) => {
          stub.changeListeners.push(fn);
        },
      },
    },
    tabs: {
      // Rejects an id it does not know, with the wording tabs.remove uses. Returning undefined
      // instead would let a caller that forgot the catch pass here and throw in the browser.
      get: async (id: number) => {
        const t = stub.openTabs.find((x) => x.id === id);
        if (!t) throw new Error(`No tab with id: ${id}.`);
        return t;
      },
      onUpdated: {
        addListener: (fn: ChromeStub["tabUpdatedListeners"][number]) => {
          stub.tabUpdatedListeners.push(fn);
        },
      },
      query: async (
        q: {
          windowId?: number; groupId?: number; currentWindow?: boolean; lastFocusedWindow?: boolean;
          active?: boolean; pinned?: boolean;
        } = {}
      ) =>
        stub.openTabs.filter((t) => {
          if (q.windowId !== undefined && t.windowId !== q.windowId) return false;
          if (q.groupId !== undefined && t.groupId !== q.groupId) return false;
          // The stub has a single focused window, so lastFocusedWindow — which production uses
          // to find the active tab — narrows to exactly what currentWindow does. Ignoring it
          // matched every tab, so those queries silently picked the first tab in the strip.
          if ((q.currentWindow || q.lastFocusedWindow) && t.windowId !== stub.currentWindowId) return false;
          // Without these two the `{active: true}` queries all matched every tab, so the
          // "active tab" every close/unite/isolate command pivots on was silently just the
          // first tab in the strip — and any test built on that would assert nothing.
          if (q.active !== undefined && (t.active ?? false) !== q.active) return false;
          if (q.pinned !== undefined && t.pinned !== q.pinned) return false;
          return true;
        }),
      // Chrome drops a tab's group when it crosses into another window, AND it reindexes
      // both windows. Modelling only the group drop made every ordering assertion vacuous:
      // reversing or deleting the sort in carryGroups still passed all 9 merge tests.
      move: async (ids: number | number[], props: { windowId?: number; index?: number }) => {
        const arr = Array.isArray(ids) ? ids : [ids];
        stub.moves.push({ ids: arr, windowId: props.windowId, index: props.index });
        // Chrome moves the tabs in the order given, not in their current strip order.
        const moving = arr
          .map((id) => stub.openTabs.find((t) => t.id === id))
          .filter((t): t is StubTab => !!t);
        if (moving.length === 0) return [];

        const targetWindowId = props.windowId ?? moving[0].windowId;
        // As Chromium's tabs_util MoveTabToWindow: the target must be a normal window, and the
        // tab may not cross between a regular and an incognito window — those are two profiles.
        const winOf = (id: number) => stub.windows.find((w) => w.id === id);
        const target = winOf(targetWindowId);
        if (target && (target.type ?? "normal") !== "normal") {
          throw new Error("Tabs can only be moved to and from normal windows.");
        }
        if (moving.some((t) => !!winOf(t.windowId)?.incognito !== !!target?.incognito)) {
          throw new Error("Tabs can only be moved between windows in the same profile.");
        }
        for (const t of moving) {
          if (t.windowId !== targetWindowId) {
            t.windowId = targetWindowId;
            t.groupId = -1;
          }
        }
        reflow(stub, targetWindowId, moving, props.index);
        return moving;
      },
      duplicate: async (id: number) => {
        const src = stub.openTabs.find((x) => x.id === id);
        if (!src) throw new Error(`No tab with id: ${id}.`);
        const copy: StubTab = { ...src, id: nextTabId++, active: false };
        reflow(stub, src.windowId, [copy], (src.index ?? 0) + 1);
        return copy;
      },
      // The message is Chrome 157's, for both directions.
      goBack: async (id: number) => {
        if (stub.failNavigateIds.has(id)) throw new Error("Cannot find a next page in history.");
        stub.navigations.push({ id, dir: "back" });
      },
      goForward: async (id: number) => {
        if (stub.failNavigateIds.has(id)) throw new Error("Cannot find a next page in history.");
        stub.navigations.push({ id, dir: "forward" });
      },
      getZoom: async (id: number) => stub.zoom.get(id) ?? 1,
      // Zero resets to the default, as in Chrome.
      setZoom: async (id: number, factor: number) => { stub.zoom.set(id, factor === 0 ? 1 : factor); },
      captureVisibleTab: async () => {
        if (stub.captureError) throw new Error(stub.captureError);
        return stub.capture;
      },
      create: async (props: { url?: string; pinned?: boolean; active?: boolean }) => {
        if (props.url && stub.failCreateUrls.has(props.url)) {
          throw new Error(`stub: create failed for ${props.url}`);
        }
        stub.created.push(props);
        const tab: StubTab = {
          id: nextTabId++,
          url: props.url,
          pinned: props.pinned ?? false,
          windowId: 1,
          groupId: -1,
          active: props.active,
        };
        stub.openTabs.push(tab);
        return tab;
      },
      remove: async (ids: number | number[]) => {
        // As Chromium's TabsRemoveFunction: ids are removed in order and the call rejects at
        // the first one it cannot — the earlier ones ARE gone. (An earlier stub rejected the
        // whole array and removed nothing, and a release was shaped around that fiction.)
        for (const id of Array.isArray(ids) ? ids : [ids]) {
          if (stub.failRemoveIds.has(id)) {
            throw new Error("Tabs cannot be edited right now (user may be dragging a tab).");
          }
          if (!stub.openTabs.some((t) => t.id === id)) throw new Error(`No tab with id: ${id}.`);
          stub.removedIds.push(id);
          stub.openTabs = stub.openTabs.filter((t) => t.id !== id);
        }
      },
      // Everything but muted/active used to be dropped on the floor, so the pin-follow and
      // navigate paths could not be observed at all: {pinned} and {url} left no trace.
      update: async (
        id: number,
        props: { pinned?: boolean; url?: string; highlighted?: boolean; muted?: boolean; active?: boolean }
      ) => {
        stub.tabUpdates.push({ id, ...props });
        const t = stub.openTabs.find((x) => x.id === id);
        if (!t) return undefined;
        // Chrome reports a pin change through onUpdated once the call has resolved, and only when
        // the state actually changed. Pin follow reacts to exactly these echoes of its own writes.
        if (props.pinned !== undefined && props.pinned !== t.pinned) {
          for (const fn of stub.tabUpdatedListeners) {
            void Promise.resolve().then(() => fn(id, { pinned: props.pinned }, t));
          }
        }
        if (props.pinned !== undefined) t.pinned = props.pinned;
        if (props.url !== undefined) t.url = props.url;
        if (props.highlighted !== undefined) t.highlighted = props.highlighted;
        if (props.muted !== undefined) t.muted = props.muted;
        if (props.active !== undefined) t.active = props.active;
        return t;
      },
      discard: async (id: number) => {
        stub.discardedIds.push(id);
      },
      reload: async (id: number, opts?: { bypassCache?: boolean }) => {
        if (stub.failReloadIds.has(id)) throw new Error(`No tab with id: ${id}.`);
        stub.reloadedIds.push(id);
        if (opts?.bypassCache) stub.hardReloadedIds.push(id);
      },
      ungroup: async (ids: number | number[]) => {
        const arr = Array.isArray(ids) ? ids : [ids];
        stub.ungroupedIds.push(...arr);
        for (const t of stub.openTabs) if (arr.includes(t.id)) t.groupId = -1;
      },
      group: async (opts: { tabIds: number[]; groupId?: number; createProperties?: { windowId?: number } }) => {
        if (stub.failGroup) throw new Error("stub: Tabs cannot be edited right now");
        const members = stub.openTabs.filter((t) => opts.tabIds.includes(t.id));
        // Chrome refuses tab ids that span windows; callers are expected to consolidate first.
        // Accepting them here let cross-window grouping pass in tests and fail in the browser.
        const targetWindowId = opts.createProperties?.windowId ?? members[0]?.windowId;
        if (members.some((t) => t.windowId !== targetWindowId)) {
          throw new Error("Tabs can only be grouped in the same window.");
        }
        const gid = opts.groupId ?? nextGroupId++;
        for (const t of members) t.groupId = gid;
        if (opts.groupId === undefined) {
          stub.groups.push({ id: gid, windowId: targetWindowId });
        }
        makeContiguous(stub, gid);
        return gid;
      },
    },
    scripting: {
      executeScript: async (opts: { target: { tabId: number }; func?: () => unknown }) => {
        if (stub.failScriptingIds.has(opts.target.tabId)) {
          throw new Error("stub: cannot access contents of the page");
        }
        stub.scriptedIds.push(opts.target.tabId);
        if (opts.func) stub.scriptedFuncs.push(opts.func);
        return [];
      },
    },
    bookmarks: {
      create: async (props: { parentId?: string; title?: string; url?: string }) => {
        if (props.url && stub.failBookmarkUrls.has(props.url)) throw new Error("Invalid URL.");
        stub.bookmarksCreated.push(props);
        return { id: String(stub.bookmarksCreated.length), ...props };
      },
      // Ids are 1-based positions in bookmarksCreated; removing one drops its record.
      remove: async (id: string) => {
        stub.bookmarksCreated.splice(Number(id) - 1, 1);
      },
    },
    tabGroups: {
      query: async (q: { windowId?: number } = {}) =>
        stub.groups.filter((g) => q.windowId === undefined || g.windowId === q.windowId),
      // Same window only. As Chromium's TabGroupsMoveFunction::MoveGroup: `index` is where the
      // group's first tab ends up once the group is lifted out, whichever way it moves, and the
      // group keeps its id — unlike moving its tabs one by one with tabs.move, which ungroups a
      // tab that lands away from the rest of its group (TabStripModel::GetGroupToAssign).
      move: async (groupId: number, props: { index: number }) => {
        stub.groupMoves.push({ groupId, index: props.index });
        const members = stub.openTabs
          .filter((t) => t.groupId === groupId)
          .sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
        if (members.length === 0) throw new Error(`No group with id: ${groupId}.`);
        reflow(stub, members[0].windowId, members, props.index);
        return stub.groups.find((g) => g.id === groupId);
      },
      update: async (id: number, props: { title?: string; color?: string; collapsed?: boolean }) => {
        stub.groupUpdates.push({ id, ...props });
        const g = stub.groups.find((x) => x.id === id);
        if (g) Object.assign(g, props);
        return g;
      },
    },
    windows: {
      getCurrent: async () =>
        stub.windows.find((w) => w.id === stub.currentWindowId) ?? { id: stub.currentWindowId },
      getAll: async (q: { windowTypes?: string[] } = {}) =>
        stub.windows.filter((w) => !q.windowTypes || q.windowTypes.includes(w.type ?? "normal")),
      // Detaching a tab into a fresh window drops its group, exactly like a cross-window
      // move — which is why the new-window movers need their own capture step.
      get: async (id: number) => {
        const w = stub.windows.find((x) => x.id === id);
        if (!w) throw new Error(`No window with id: ${id}.`);
        return w;
      },
      create: async (props: { tabId?: number; incognito?: boolean; url?: string } = {}) => {
        if (stub.failWindowCreate) throw new Error("Incognito mode is disabled.");
        stub.windowsCreated.push(props);
        const id = nextWindowId++;
        stub.windows.push({ id });
        if (props.tabId !== undefined) {
          const t = stub.openTabs.find((x) => x.id === props.tabId);
          if (t) {
            t.windowId = id;
            t.groupId = -1;
            reflow(stub, id, [t], -1);
          }
        }
        return { id };
      },
      // Closing a window closes its tabs.
      remove: async (id: number) => {
        if (!stub.windows.some((w) => w.id === id)) throw new Error(`No window with id: ${id}.`);
        stub.windowsRemoved.push(id);
        stub.windows = stub.windows.filter((w) => w.id !== id);
        stub.openTabs = stub.openTabs.filter((t) => t.windowId !== id);
      },
      update: async (id: number, props: { state?: string }) => {
        stub.windowUpdates.push({ id, ...props });
        const w = stub.windows.find((x) => x.id === id);
        if (w && props.state) w.state = props.state;
        return { id, ...props };
      },
    },
  } as unknown as typeof chrome;

  return stub;
}
