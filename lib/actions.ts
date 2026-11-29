// Action handlers, one per slash command and per tile that does something of its own. Slash
// commands and dashboard tiles both run them, so a tile cannot drift from its command.
//
// A handler is an ordinary async function over ActionContext, unit-testable against the chrome
// stub. The records are keyed, and typed, by the ids in commands.ts's action table: a row with
// no handler, or a handler with no row, fails `npm run check` instead of shipping a command
// that is listed and silently does nothing.
//
// What stays in the component: the bulk lock, the busy flag, status-message timing, and
// /aigroup (which is deliberately run outside the lock — see App.svelte).

import {
  closeTabs, sortTabsInWindow, SORT_MODES, mergeAllWindows, mergeAllWindowsWithPinned, removeDuplicates, muteTab, setTabVolume,
  splitTabToWindow, discardTabs, closeTabsToLeft, closeTabsToRight, closeTabsSameSite,
  closeOldTabs, shuffleTabs, uniteDomain, isolateDomain, splitWindow, splitByDomain,
  stackWindows, collapseAllGroups, moveCurrentTab, moveGroup, pinCurrentTab, unpinCurrentTab,
  pinCurrentGroup, unpinCurrentGroup, collectBranch, groupBranch, branchUpRoot, parentOf,
  switchToTab, sortTabsInGroup, extractGroupToWindow, groupTabsByDomain, ungroupAll,
  type MoveGroupsResult,
} from "./tabs/index.ts";
import { archiveTabs, isArchivable } from "./archive.ts";
import { discardInactiveTabs } from "./discard.ts";
import { snapshotBeforeGroup } from "./undo.ts";
import { groupAllByDomain, sortWindowByDomain } from "./arrange.ts";
import { ACTION_BY_ID, commandRow, type HandledCommand, type OwnTile } from "./commands.ts";
import { focusMode, unfocusMode, exportTabsToFile } from "./workspace.ts";
import { addTabsToReadingList } from "./readinglist.ts";
import { getRecentlyClosed, restoreSession } from "./sessions.ts";
import { rankedSearch, buildSearchHaystack, type SearchResult } from "./search.ts";

export const FEEDBACK_URL = "https://github.com/samhvw8/TabOrdo/issues";

export interface ActionContext {
  /** Text after the command prefix. Empty string when the user typed the bare command. */
  query: string;
  /** Tabs matched by `query`, already filtered to ones with a live tabId. */
  matchingTabs: SearchResult[];
  tabIds: number[];
  currentWindowId: number;
  /** Re-rank the full tab set against a secondary query — /vol's trailing filter needs it. */
  rankTabs: (query: string) => SearchResult[];
  /** Open the hidden file input. The element lives in the component. */
  requestFilePicker: () => void;
}

export interface ActionResult {
  /** Status to show. Undefined leaves whatever message was already on screen. */
  message?: string;
  /** True when tabs changed: the caller clears the query, refreshes undo, and reloads. */
  acted: boolean;
  /** The handler changed saved-workspace state; the caller re-reads hasSavedWorkspace(). */
  workspaceChanged?: boolean;
  /** A result list to display instead of the live tab search (/recent). */
  results?: SearchResult[];
  /** The handler switched tabs; the popup should close the way picking a result does. */
  closePopup?: boolean;
}

export type ActionHandler = (ctx: ActionContext) => Promise<ActionResult>;

const NOTHING: ActionResult = { acted: false };

/** Group-count failures are the difference between "merged" and "merged, but lost your groups". */
export function mergeStatus(r: MoveGroupsResult): string {
  if (r.moved === 0) return "Nothing to merge";
  const base = `Merged ${r.moved} tab(s)`;
  return r.groupsFailed > 0 ? `${base} — ${r.groupsFailed} group(s) could not be rebuilt` : base;
}

/** Chrome's own zoom stops, so /zoomin lands where Ctrl+Plus would. */
const ZOOM_STEPS = [0.25, 1 / 3, 0.5, 2 / 3, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4, 5];
const percent = (factor: number) => `${Math.round(factor * 100)}%`;

/** `acted` stays false: no tab changed, and the query stays so Enter steps the zoom again. */
async function stepZoom(dir: 1 | -1): Promise<ActionResult> {
  const tab = await activeTab();
  if (!tab?.id) return NOTHING;
  const current = await chrome.tabs.getZoom(tab.id);
  const next = dir > 0
    ? ZOOM_STEPS.find((z) => z > current + 0.001)
    : [...ZOOM_STEPS].reverse().find((z) => z < current - 0.001);
  if (next === undefined) return { message: `Zoom is already at ${percent(current)}`, acted: false };
  await chrome.tabs.setZoom(tab.id, next);
  return { message: `Zoom ${percent(next)}`, acted: false };
}

/** Open one of Chrome's own pages and leave, the way picking a result does. */
async function openPage(url: string): Promise<ActionResult> {
  await chrome.tabs.create({ url });
  return { acted: false, closePopup: true };
}

/** `acted` stays false so the query stays and Enter steps through history again. */
async function navigate(dir: "back" | "forward"): Promise<ActionResult> {
  const tab = await activeTab();
  if (!tab?.id) return NOTHING;
  try {
    await (dir === "back" ? chrome.tabs.goBack(tab.id) : chrome.tabs.goForward(tab.id));
  } catch (e) {
    // Chrome rejects with "Cannot find a next page in history." at either end. Any other
    // failure (the tab went away, the strip is busy) is not that, and must say what it is.
    if (!(e instanceof Error) || !/history/i.test(e.message)) throw e;
    return { message: `No page to go ${dir} to`, acted: false };
  }
  return { message: dir === "back" ? "Went back" : "Went forward", acted: false };
}

async function copyText(text: string, message: string): Promise<ActionResult> {
  await navigator.clipboard.writeText(text);
  return { message, acted: false };
}

/** Brackets in the title and parentheses in the URL would end the link early. */
export function markdownLink(title: string, url: string): string {
  const label = (title || url).replace(/[\\[\]]/g, "\\$&");
  return `[${label}](${url.replace(/\(/g, "%28").replace(/\)/g, "%29")})`;
}

/**
 * Why Chrome refused to script or capture a page. With no host permissions, both need the
 * activeTab grant, which Chrome gives the tab the extension was invoked on and takes back when
 * it navigates. The side panel outlives its grant: after a tab switch a web page is refused,
 * and the icon click grants it again. Chrome's own pages are refused always.
 */
function pageRefusal(tab: chrome.tabs.Tab | undefined, what: "print" | "capture"): string {
  return /^https?:/.test(tab?.url ?? "")
    ? `Click the TabOrdo icon on this tab first, then ${what} again`
    : `Chrome does not let extensions ${what} this page`;
}

async function activeTab(): Promise<chrome.tabs.Tab | undefined> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

/** Shared shape: act on matches, else fall back to the active tab, else do nothing. */
async function onMatchesOrActive(
  ctx: ActionContext,
  onMatches: (tabIds: number[]) => Promise<string>,
  onActive: (tab: chrome.tabs.Tab) => Promise<string>
): Promise<ActionResult> {
  if (ctx.tabIds.length > 0) return { message: await onMatches(ctx.tabIds), acted: true };
  // A query that matched nothing must NOT silently fall through to the active tab — the user
  // aimed at something specific and hitting a different tab would be worse than a no-op.
  if (ctx.query) return NOTHING;
  const tab = await activeTab();
  if (!tab?.id) return NOTHING;
  return { message: await onActive(tab), acted: true };
}

/**
 * /branch and /branchup are one gather run from two different roots — the active tab, or the
 * tab that opened it. Same body, so the "nothing to gather" wording stays in one place.
 *
 * The snapshot is taken only once the branch is known to be worth grouping: a no-op that still
 * pushed an undo entry would make Ctrl+Z pop something the user never did.
 */
async function gatherBranch(ctx: ActionContext, from: "self" | "parent"): Promise<ActionResult> {
  const tab = await activeTab();
  if (!tab?.id) return NOTHING;

  let rootId = tab.id;
  if (from === "parent") {
    const target = await branchUpRoot(tab.id);
    if (target.rootId === undefined) {
      return {
        // Having climbed means there *was* a parent and it is already in this group — saying
        // the tab wasn't opened from another would contradict what the user can see.
        message: target.climbed
          ? "Nothing left above — this branch is already gathered"
          : "No parent tab — this one wasn't opened from another",
        acted: false,
      };
    }
    rootId = target.rootId;
  }

  // The group forms in the window the user is looking at. For /branchup the root can be an
  // ancestor sitting in another window, and anchoring there would build the group off-screen.
  const branch = await collectBranch(rootId, tab.windowId);
  // A lone tab is not a branch, and a one-tab group is something autoUngroup would dissolve
  // out from under the user anyway.
  if (!branch || branch.tabs.length < 2) {
    // The root being left out is a different failure from "it opened nothing", and the user
    // can act on it. Chrome will not group a pinned tab, and a protected group stays whole.
    if (branch && !branch.rootIncluded) {
      return {
        message: branch.root.pinned
          ? "Root tab is pinned — Chrome can't group it"
          : "Root tab is in a protected group",
        acted: false,
      };
    }
    return {
      message:
        from === "parent"
          ? "Parent tab opened nothing else"
          : "No tabs were opened from this one",
      acted: false,
    };
  }

  // A branch that already sits whole in its own group has nothing to gather. Without a name to
  // apply, say so and leave the strip — and the undo stack — untouched.
  const wanted = ctx.query.trim();
  if (branch.existingGroup && branch.tabs.every((t) => t.groupId === branch.existingGroup!.id)) {
    if (!wanted || wanted === branch.existingGroup.title) {
      return {
        message: `Branch is already gathered in "${branch.existingGroup.title}" (${branch.tabs.length} tabs)`,
        acted: false,
      };
    }
  }

  await snapshotBeforeGroup();
  const { grouped, moved, title, added, reused } = await groupBranch(branch, ctx.query);
  // Everything the command quietly declined to do gets said out loud — a member left behind in
  // a protected group is exactly the kind of omission that reads as a bug when it is silent.
  const notes: string[] = [];
  if (moved > 0) notes.push(`${moved} pulled from other window(s)`);
  if (!branch.rootIncluded) notes.push("root tab left out");
  if (branch.skippedPinned > 0) notes.push(`${branch.skippedPinned} pinned`);
  if (branch.skippedProtected > 0) notes.push(`${branch.skippedProtected} left in protected group(s)`);
  const suffix = notes.length > 0 ? ` — ${notes.join(", ")}` : "";
  const verb = !reused
    ? `Grouped ${grouped} tab(s) into "${title}"`
    : added > 0
      ? `Added ${added} tab(s) to "${title}" (${grouped} total)`
      : `Renamed branch group to "${title}"`;
  return { message: `${verb}${suffix}`, acted: true };
}

export const ACTION_HANDLERS: Record<HandledCommand, ActionHandler> = {
  close: async (ctx) => {
    if (ctx.tabIds.length === 0) return NOTHING;
    const n = await closeTabs(ctx.tabIds);
    return { message: `Closed ${n} tab(s)`, acted: true };
  },

  closeleft: async () => {
    const n = await closeTabsToLeft();
    return { message: n > 0 ? `Closed ${n} tab(s) to left` : "None to close", acted: true };
  },

  closeright: async () => {
    const n = await closeTabsToRight();
    return { message: n > 0 ? `Closed ${n} tab(s) to right` : "None to close", acted: true };
  },

  closeold: async () => {
    const n = await closeOldTabs();
    return { message: n > 0 ? `Closed ${n} old tab(s)` : "No old tabs found", acted: true };
  },

  closesite: async () => {
    const n = await closeTabsSameSite();
    return { message: n > 0 ? `Closed ${n} same-site tab(s)` : "No other tabs from this site", acted: true };
  },

  archive: async (ctx) => {
    if (ctx.tabIds.length === 0) return NOTHING;
    // Close exactly what was archived. This closed every match while archiveTabs skipped
    // urlless and newtab entries, so "Archived 8" could close 10. The undo snapshot is
    // closeTabs's own — this was once the one destructive handler without one.
    const eligible = ctx.matchingTabs.filter((t) => t.tabId !== undefined && isArchivable(t));
    if (eligible.length === 0) return { message: "Nothing to archive", acted: false };
    const tabData = eligible.map((t) => ({ url: t.url, title: t.title, groupName: t.groupTitle }));
    const archived = await archiveTabs(tabData);
    await closeTabs(eligible.map((t) => t.tabId!));
    return { message: `Archived ${archived} tab(s)`, acted: true };
  },

  group: async (ctx) => {
    if (ctx.tabIds.length === 0) return NOTHING;
    await snapshotBeforeGroup();
    const gid = await chrome.tabs.group({ tabIds: ctx.tabIds });
    await chrome.tabGroups.update(gid, { title: ctx.query || "Grouped" });
    return { message: `Grouped ${ctx.tabIds.length} tab(s)`, acted: true };
  },

  ungroup: async (ctx) => {
    if (ctx.tabIds.length > 0) {
      await snapshotBeforeGroup();
      await chrome.tabs.ungroup(ctx.tabIds);
      return { message: `Ungrouped ${ctx.tabIds.length} tab(s)`, acted: true };
    }
    if (ctx.query) return NOTHING;
    const tab = await activeTab();
    if (!tab?.id || tab.groupId === -1) return NOTHING;
    await snapshotBeforeGroup();
    await chrome.tabs.ungroup(tab.id);
    return { message: "Ungrouped current tab", acted: true };
  },

  merge: async () => {
    await snapshotBeforeGroup();
    return { message: mergeStatus(await mergeAllWindows()), acted: true };
  },

  mergeall: async () => {
    await snapshotBeforeGroup();
    return { message: mergeStatus(await mergeAllWindowsWithPinned()), acted: true };
  },

  sort: async (ctx) => {
    const arg = ctx.query.trim().toLowerCase();
    const sortBy = SORT_MODES.find((by) => by === arg) ?? "domain";
    // By domain is also what the Sort tile and the action-icon menu run: one shared function.
    if (sortBy === "domain") {
      await sortWindowByDomain(ctx.currentWindowId);
    } else {
      await snapshotBeforeGroup();
      await sortTabsInWindow(ctx.currentWindowId, sortBy);
    }
    return { message: `Sorted tabs by ${sortBy}`, acted: true };
  },

  dedup: async () => {
    const count = await removeDuplicates();
    return { message: count > 0 ? `Removed ${count} duplicate(s)` : "No duplicates found", acted: true };
  },

  // allSettled, like /reload above: the ids come from a list the popup built moments ago, and
  // one that has since gone stale must not abort the rest of the batch.
  mute: (ctx) => onMatchesOrActive(
    ctx,
    async (ids) => {
      await Promise.allSettled(ids.map((id) => muteTab(id, true)));
      return `Muted ${ids.length} tab(s)`;
    },
    async (tab) => { await muteTab(tab.id!, true); return "Muted active tab"; }
  ),

  unmute: (ctx) => onMatchesOrActive(
    ctx,
    async (ids) => {
      await Promise.allSettled(ids.map((id) => muteTab(id, false)));
      return `Unmuted ${ids.length} tab(s)`;
    },
    async (tab) => { await muteTab(tab.id!, false); return "Unmuted active tab"; }
  ),

  // Described as "send the active tab to a new window", but it used to require a query and
  // silently did nothing without one — the exact command the description invites you to type.
  split: (ctx) => onMatchesOrActive(
    ctx,
    async (ids) => { await splitTabToWindow(ids[0]); return "Split tab to new window"; },
    async (tab) => { await splitTabToWindow(tab.id!); return "Split tab to new window"; }
  ),

  extract: async () => {
    const tab = await activeTab();
    if (tab?.groupId && tab.groupId !== -1) {
      await chrome.windows.create({ tabId: tab.id! });
      return { message: "Extracted tab to new window", acted: true };
    }
    return { message: "Active tab is not in a group", acted: true };
  },

  // The trailing text is the group title, not a tab filter: the branch decides its own members.
  branch: (ctx) => gatherBranch(ctx, "self"),
  branchup: (ctx) => gatherBranch(ctx, "parent"),

  // The navigation half of lineage: back to the listing page this article came from. Chrome
  // does this itself when you close a tab — but only while its own opener link survives, and
  // it forgets those on any typed navigation. TabOrdo's map does not.
  parent: async () => {
    const tab = await activeTab();
    if (!tab?.id) return NOTHING;
    const parentId = await parentOf(tab.id);
    if (parentId === undefined) {
      return { message: "No parent tab — this one wasn't opened from another", acted: false };
    }
    await switchToTab(parentId);
    return { acted: false, closePopup: true };
  },

  shuffle: async () => {
    await snapshotBeforeGroup();
    await shuffleTabs();
    return { message: "Shuffled tabs", acted: true };
  },

  unite: async () => {
    const n = await uniteDomain();
    return { message: n > 0 ? `United ${n} tab(s) from other windows` : "No matching tabs in other windows", acted: true };
  },

  isolate: async () => {
    const n = await isolateDomain();
    return { message: n > 0 ? `Isolated ${n} tab(s) to new window` : "Not enough tabs to isolate", acted: true };
  },

  splitv: async () => {
    await snapshotBeforeGroup();
    await splitWindow("vertical");
    return { message: "Split vertically", acted: true };
  },

  splith: async () => {
    await snapshotBeforeGroup();
    await splitWindow("horizontal");
    return { message: "Split horizontally", acted: true };
  },

  splitdomain: async () => {
    await snapshotBeforeGroup();
    const n = await splitByDomain();
    return { message: n > 0 ? `Split into ${n + 1} window(s)` : "Only one domain", acted: true };
  },

  stack: async () => {
    await stackWindows();
    return { message: "Stacked windows", acted: true };
  },

  focus: async () => {
    const n = await focusMode();
    return {
      message: n > 0 ? `Saved ${n} tab(s), focus mode on` : "No tabs to save",
      acted: true,
      workspaceChanged: true,
    };
  },

  unfocus: async () => {
    const n = await unfocusMode();
    return {
      message: n > 0 ? `Restored ${n} tab(s)` : "No saved workspace",
      acted: true,
      workspaceChanged: true,
    };
  },

  save: async () => {
    exportTabsToFile();
    return { message: "Exporting tabs...", acted: true };
  },

  load: async (ctx) => {
    ctx.requestFilePicker();
    return { acted: false };
  },

  feedback: async () => {
    await chrome.tabs.create({ url: FEEDBACK_URL });
    return { message: "Opening feedback page", acted: true };
  },

  discard: async (ctx) => {
    if (ctx.tabIds.length === 0) return NOTHING;
    await discardTabs(ctx.tabIds);
    return { message: `Discarded ${ctx.tabIds.length} tab(s)`, acted: true };
  },

  reload: async (ctx) => {
    if (ctx.tabIds.length === 0) return NOTHING;
    await Promise.allSettled(ctx.tabIds.map((id) => chrome.tabs.reload(id)));
    return { message: `Reloaded ${ctx.tabIds.length} tab(s)`, acted: true };
  },

  vol: async (ctx) => {
    const volMatch = ctx.query.match(/^(\d+)\s*(.*)/);
    if (!volMatch) return { message: "Usage: /vol 50 [search]", acted: true };
    const level = Math.max(0, Math.min(100, parseInt(volMatch[1])));
    const filter = volMatch[2].trim();

    if (filter) {
      const targets = ctx.rankTabs(filter).filter((t) => t.tabId);
      let ok = 0;
      for (const t of targets) if (await setTabVolume(t.tabId!, level / 100)) ok++;
      // Without host permissions only the active tab is scriptable — say so rather than
      // reporting success for tabs that were never touched.
      return {
        message: ok === targets.length
          ? `Volume ${level}% on ${ok} tab(s)`
          : `Volume ${level}% on ${ok}/${targets.length} tab(s) — the rest need page access (only the active tab is reachable)`,
        acted: true,
      };
    }

    const tab = await activeTab();
    if (!tab?.id) return { acted: true };
    const ok = await setTabVolume(tab.id, level / 100);
    return { message: ok ? `Volume ${level}% on active tab` : "Can't control volume on this page", acted: true };
  },

  collapse: async () => {
    const n = await collapseAllGroups();
    return { message: n > 0 ? `Collapsed ${n} group(s)` : "No groups to collapse", acted: true };
  },

  move: async (ctx) => ({ message: await moveCurrentTab(ctx.query), acted: true }),
  movegroup: async (ctx) => ({ message: await moveGroup(ctx.query), acted: true }),

  lock: async (ctx) => ({ message: await pinCurrentTab(ctx.query), acted: true }),
  unlock: async () => ({ message: await unpinCurrentTab(), acted: true }),
  lockgroup: async (ctx) => ({ message: await pinCurrentGroup(ctx.query), acted: true }),
  unlockgroup: async () => ({ message: await unpinCurrentGroup(), acted: true }),

  readlater: async (ctx) => {
    if (ctx.tabIds.length > 0) {
      const tabData = ctx.matchingTabs.map((t) => ({ url: t.url, title: t.title }));
      const added = await addTabsToReadingList(tabData);
      return { message: added > 0 ? `Added ${added} to Reading List` : "No valid tabs to add", acted: true };
    }
    if (ctx.query) return { acted: true };
    const tab = await activeTab();
    if (tab?.url && tab.title) {
      await addTabsToReadingList([{ url: tab.url, title: tab.title }]);
      return { message: "Added to Reading List", acted: true };
    }
    return { acted: true };
  },

  recent: async (ctx) => {
    const recentClosed = await getRecentlyClosed();
    const results = ctx.query
      ? rankedSearch(buildSearchHaystack(recentClosed), ctx.query).map((i) => recentClosed[i])
      : recentClosed;
    return {
      results,
      message: recentClosed.length === 0 ? "No recently closed tabs" : undefined,
      acted: false,
    };
  },

  sidepanel: async (ctx) => {
    await chrome.sidePanel.open({ windowId: ctx.currentWindowId });
    return { message: "Opened Side Panel", acted: true };
  },

  restore: async () => {
    const sessions = await chrome.sessions.getRecentlyClosed({ maxResults: 1 });
    if (sessions.length === 0) return { message: "No recently closed tabs", acted: true };
    const sid = sessions[0].tab?.sessionId || sessions[0].window?.sessionId;
    if (!sid) return { message: "Nothing to restore", acted: true };
    await restoreSession(sid);
    return { message: "Restored last closed", acted: true };
  },

  newtab: async () => {
    await chrome.tabs.create({});
    return { acted: false, closePopup: true };
  },

  newwindow: async () => {
    await chrome.windows.create({});
    return { acted: false, closePopup: true };
  },

  incognito: async () => {
    await chrome.windows.create({ incognito: true });
    return { acted: false, closePopup: true };
  },

  duplicate: async () => {
    const tab = await activeTab();
    if (!tab?.id) return NOTHING;
    await chrome.tabs.duplicate(tab.id);
    return { message: "Duplicated tab", acted: true };
  },

  bookmark: async () => {
    const tab = await activeTab();
    if (!tab?.url) return { message: "No page to bookmark", acted: false };
    await chrome.bookmarks.create({ title: tab.title || tab.url, url: tab.url });
    // acted, so the query clears: a second Enter must not bookmark the tab again.
    return { message: "Bookmarked in Other Bookmarks", acted: true };
  },

  zoomin: () => stepZoom(1),
  zoomout: () => stepZoom(-1),

  zoomreset: async () => {
    const tab = await activeTab();
    if (!tab?.id) return NOTHING;
    // Zero is Chrome's "the tab's default zoom".
    await chrome.tabs.setZoom(tab.id, 0);
    return { message: "Zoom reset", acted: false };
  },

  fullscreen: async (ctx) => {
    const win = await chrome.windows.get(ctx.currentWindowId);
    const leaving = win.state === "fullscreen";
    await chrome.windows.update(ctx.currentWindowId, { state: leaving ? "normal" : "fullscreen" });
    return { message: leaving ? "Left full screen" : "Full screen", acted: false };
  },

  print: async () => {
    const tab = await activeTab();
    if (!tab?.id) return NOTHING;
    try {
      // window.print() blocks its script until the dialog closes. Deferred, so executeScript
      // settles at once and this handler does not hold the bulk lock while the dialog is open.
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: () => { setTimeout(() => window.print(), 0); } });
    } catch {
      return { message: pageRefusal(tab, "print"), acted: false };
    }
    return { acted: false, closePopup: true };
  },

  screenshot: async (ctx) => {
    let dataUrl: string;
    try {
      dataUrl = await chrome.tabs.captureVisibleTab(ctx.currentWindowId, { format: "png" });
    } catch (e) {
      // Chrome allows two captures a second; that is not a refusal of the page.
      if (e instanceof Error && e.message.includes("MAX_CAPTURE_VISIBLE_TAB_CALLS_PER_SECOND")) {
        return { message: "Too fast: wait a second, then capture again", acted: false };
      }
      return { message: pageRefusal(await activeTab(), "capture"), acted: false };
    }
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = `screenshot-${new Date().toISOString().slice(0, 19).replace(/[T:]/g, "-")}.png`;
    a.click();
    return { message: "Saved screenshot", acted: false };
  },

  copyurl: async () => {
    const tab = await activeTab();
    if (!tab?.url) return { message: "No URL to copy", acted: false };
    await navigator.clipboard.writeText(tab.url);
    return { message: "Copied URL", acted: false };
  },

  history: () => openPage("chrome://history"),
  downloads: () => openPage("chrome://downloads"),
  bookmarks: () => openPage("chrome://bookmarks"),
  settings: () => openPage("chrome://settings"),
  extensions: () => openPage("chrome://extensions"),
  passwords: () => openPage("chrome://password-manager/passwords"),
  cleardata: () => openPage("chrome://settings/clearBrowserData"),

  back: () => navigate("back"),
  forward: () => navigate("forward"),

  hardreload: async (ctx) => {
    let ids = ctx.tabIds;
    // A query that matched nothing must not fall through to the active tab.
    if (ids.length === 0 && !ctx.query) {
      const tab = await activeTab();
      ids = tab?.id ? [tab.id] : [];
    }
    if (ids.length === 0) return NOTHING;
    const done = await Promise.allSettled(ids.map((id) => chrome.tabs.reload(id, { bypassCache: true })));
    const ok = done.filter((r) => r.status === "fulfilled").length;
    if (ok === 0) return { message: "Chrome could not reload those tabs", acted: false };
    return { message: `Reloaded ${ok} tab(s) without the cache`, acted: true };
  },

  copytitle: async () => {
    const tab = await activeTab();
    if (!tab?.title) return { message: "No title to copy", acted: false };
    return copyText(tab.title, "Copied title");
  },

  copymd: async () => {
    const tab = await activeTab();
    if (!tab?.url) return { message: "No URL to copy", acted: false };
    return copyText(markdownLink(tab.title ?? "", tab.url), "Copied Markdown link");
  },

  copyall: async (ctx) => {
    const tabs: { url?: string }[] = ctx.tabIds.length > 0
      ? ctx.matchingTabs
      : ctx.query ? [] : await chrome.tabs.query({ windowId: ctx.currentWindowId });
    const urls = tabs.map((t) => t.url).filter((u): u is string => !!u);
    if (urls.length === 0) return { message: "No URLs to copy", acted: false };
    return copyText(urls.join("\n"), `Copied ${urls.length} URL(s)`);
  },

  bookmarkall: async (ctx) => {
    const tabs = (await chrome.tabs.query({ windowId: ctx.currentWindowId })).filter((t) => t.url);
    if (tabs.length === 0) return { message: "No tabs to bookmark", acted: false };
    const d = new Date();
    const title = `Tabs ${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const folder = await chrome.bookmarks.create({ title });
    // One at a time: the folder keeps the tab strip's order. A URL Chrome refuses is skipped and
    // counted, so one bad tab does not leave the rest out.
    let saved = 0;
    for (const t of tabs) {
      try {
        await chrome.bookmarks.create({ parentId: folder.id, title: t.title || t.url, url: t.url });
        saved++;
      } catch { /* counted below */ }
    }
    if (saved === 0) {
      await chrome.bookmarks.remove(folder.id);
      return { message: "Chrome could not bookmark these tabs", acted: false };
    }
    const count = saved === tabs.length ? `${saved}` : `${saved} of ${tabs.length}`;
    // acted, so the query clears: a second Enter must not make a second folder.
    return { message: `Bookmarked ${count} tab(s) in "${title}"`, acted: true };
  },

  private: async () => {
    const tab = await activeTab();
    if (!tab?.url) return { message: "No page to open", acted: false };
    try {
      await chrome.windows.create({ url: tab.url, incognito: true });
    } catch {
      return { message: "Chrome cannot open this page in incognito", acted: false };
    }
    return { acted: false, closePopup: true };
  },

  minimize: async (ctx) => {
    await chrome.windows.update(ctx.currentWindowId, { state: "minimized" });
    return { acted: false, closePopup: true };
  },

  maximize: async (ctx) => {
    const win = await chrome.windows.get(ctx.currentWindowId);
    const leaving = win.state === "maximized";
    await chrome.windows.update(ctx.currentWindowId, { state: leaving ? "normal" : "maximized" });
    return { message: leaving ? "Restored window size" : "Maximized", acted: false };
  },

  closewindow: async (ctx) => {
    await chrome.windows.remove(ctx.currentWindowId);
    return { acted: false, closePopup: true };
  },

  sitesettings: async () => {
    const tab = await activeTab();
    if (!tab?.url || !/^https?:/.test(tab.url)) return { message: "No site settings for this page", acted: false };
    return openPage(`chrome://settings/content/siteDetails?site=${encodeURIComponent(new URL(tab.url).origin)}`);
  },

  shortcuts: () => openPage("chrome://extensions/shortcuts"),
  othertabs: () => openPage("chrome://history/syncedTabs"),
  flags: () => openPage("chrome://flags"),
  version: () => openPage("chrome://version"),
  about: () => openPage("chrome://settings/help"),
  searchengines: () => openPage("chrome://settings/searchEngines"),
  autofill: () => openPage("chrome://settings/autofill"),
  privacy: () => openPage("chrome://settings/privacy"),

  freeze: async (ctx) => {
    if (ctx.tabIds.length > 0) {
      await discardTabs(ctx.tabIds);
      return { message: `Unloaded ${ctx.tabIds.length} tab(s)`, acted: true };
    }
    if (ctx.query) return NOTHING;
    const unloaded = await discardInactiveTabs();
    if (unloaded === 0) return { message: "No tabs to unload", acted: true };
    return { message: `Unloaded ${unloaded} inactive tab(s)`, acted: true };
  },
};

/**
 * Tiles that run something other than their bare command. Their ids are the tile ids users
 * have stored, which is why Group+ is "group" while /group groups whatever the query matched.
 */
export const TILE_HANDLERS: Record<OwnTile, ActionHandler> = {
  group: async () => {
    await groupAllByDomain();
    return { message: "Grouped", acted: true };
  },

  ungroup: async () => {
    await snapshotBeforeGroup();
    await ungroupAll();
    return { message: "Ungrouped all", acted: true };
  },

  regroup: async () => {
    await snapshotBeforeGroup();
    await groupTabsByDomain("rebuild");
    return { message: "Regrouped", acted: true };
  },
};

// Maps, not the objects: an object lookup would hit Object.prototype, so /constructor would
// resolve to a function and run it.
const HANDLERS: ReadonlyMap<string, ActionHandler> = new Map(Object.entries(ACTION_HANDLERS));
const OWN_TILES: ReadonlyMap<string, ActionHandler> = new Map(Object.entries(TILE_HANDLERS));

/**
 * The dashboard's group-header Sort and Extract. A group id picks the tabs rather than a query,
 * so these sit outside ACTION_HANDLERS, but they rearrange the strip like the handlers do and
 * snapshot first for the same reason: without an entry, Ctrl+Z pops whatever came before.
 */
export async function sortGroup(groupId: number, title: string): Promise<string> {
  await snapshotBeforeGroup();
  await sortTabsInGroup(groupId);
  return `Sorted "${title}"`;
}

export async function extractGroup(groupId: number): Promise<string> {
  await snapshotBeforeGroup();
  return `Extracted ${await extractGroupToWindow(groupId)} tab(s)`;
}

/**
 * Run a slash command, aliases resolved. Null for a prefix with no handler: not a command, a
 * tile-only row, or /aigroup, which the caller runs itself.
 */
export async function runAction(prefix: string, ctx: ActionContext): Promise<ActionResult | null> {
  const row = ACTION_BY_ID.get(prefix);
  const handler = row && HANDLERS.get(commandRow(row).id);
  return handler ? handler(ctx) : null;
}

/** Run a dashboard tile: its own handler where it has one, else its bare command. */
export async function runTile(id: string, ctx: ActionContext): Promise<ActionResult | null> {
  const own = OWN_TILES.get(id);
  return own ? own(ctx) : runAction(id, ctx);
}
