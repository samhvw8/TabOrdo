# Update Log

## 2026-11-29
* **Update**: v0.13.0 released. Its first publish run failed with "Privacy policy link is not reachable" while GitHub returned 503 on `blob` pages; the rerun submitted the build — [release](/processes/release.md).
* **Fix**: `/print` and `/screenshot` say how to get the `activeTab` grant back when a web page is refused, and `/screenshot` names the capture quota. The mixed list accepts one rare description word. The stub records injected functions and can fail `windows.create`, `tabs.reload` and a capture with a chosen message — [command palette](/features/command-palette.md), [chrome stub](/testing/chrome-stub.md).
* **Fix**: Review pass on the command rows before release. A command row is the default selection only when no tab, bookmark or history row matched; the mixed list matches one word against command ids only and starts at 3 characters; the query is split on punctuation; `/bookmark` and `/bookmarkall` clear the query; `/screenshot` reports a refused capture; a clicked command row returns focus to the input — [command palette](/features/command-palette.md), [chrome stub](/testing/chrome-stub.md).
* **Update**: 20 more Browser commands (back, forward, hard reload, copy title / Markdown link / all URLs, bookmark all, open in incognito, minimize, maximize, close window, site settings, 8 more `chrome://` pages), each path checked in Chrome for Testing 157. The stub gained `tabs.goBack`/`goForward`, `windows.remove` and a `bypassCache` recorder — [command palette](/features/command-palette.md), [chrome stub](/testing/chrome-stub.md).
* **Update**: Commands are result rows now. A plain query lists up to 4 matching commands under its tabs (`mixedCommandRows`), and `>` searches commands only by description (`searchCommands`). Rows marked `instant` run on pick; the rest fill the input as `/id `. New `Browser` cluster with 19 commands for Chrome menu items (new tab/window/incognito, duplicate, bookmark, zoom, full screen, print, screenshot, copy URL, and `chrome://` pages), with no new permission. The stub gained `tabs.duplicate`, zoom, `captureVisibleTab`, `bookmarks.create` and `windows.get` — [command palette](/features/command-palette.md), [chrome stub](/testing/chrome-stub.md).

## 2026-11-22
* **Fix**: `normalizeUrl` in `lib/tabs/dedup.ts` now strips trailing slashes on non-root paths (`/path/` → `/path`) and strips `#...` hash fragments so trailing-slash and hash variants dedupe under the existing survivor policy — [dedup](/features/dedup.md).

## 2026-11-19
* **Fix**: `pinTab` re-locking an existing tab lock at a new slot is now a move: only the locks between the old and new slot slide one step, so the old slot closes. Two locks used to tie on slot 0, and the lower tab id dropped to the bottom of the group. `pinTab` strips the title badge, and the Locks panel reopens a closed lock at its stored slot, not the row's cached one. Reviewed by agy Gemini 4 Hydrogen and Neon — [position locks](/features/position-locks.md).
* **Update**: `/lock` and the Lock Tab tile pin a tab outside any group in Chrome; on a Chrome-pinned tab the tile shows "Unpin" and `/unlock` unpins it. New `lib/tabs/lock.test.ts` covers both — [position locks](/features/position-locks.md).

## 2026-11-18
* **Update**: New `recent` sort mode (`/sort recent`, newest `lastAccessed` first). Alt-click on the Sort tile and Alt+Enter on bare `/sort` run it. Alt+Enter on a bare command adds its alt argument only when the alt keeps the same command (`altArgument`); swaps such as Close Left/Right stay on the tile. `/lock` and `/lockgroup` take the Lock tiles' `^` through their alias rows (`typedActionQuery`); `/sort` reads its argument trimmed and case-blind; the seeded sort fixtures cover every mode, recent included; `.claude/worktrees/` is gitignored — [sort priority](/features/sort-priority.md), [command palette](/features/command-palette.md).

## 2026-10-19
* **Update**: New `/mergeall` command (`mergeAllWindowsWithPinned`): pulls every tab, pinned included, from this profile's other normal windows — [command palette](/features/command-palette.md). The stub now models window `type`/`incognito` and the two `tabs.move` rejections — [chrome stub](/testing/chrome-stub.md).
* **Fix**: `/merge` now skips incognito, popup and app windows through the same `mergeSources` filter; one tab there used to reject the whole move — [command palette](/features/command-palette.md).

## 2026-10-17
* **Update**: Defer `entrypoints/popup/main.ts` `start()` via `MessageChannel` after `load` (avoiding both synchronous `<link rel="stylesheet">` injection inside `load` and hidden-frame `DOMTimer` throttling on `setTimeout`), prefetch first-paint Chrome IPCs (`tabs`, `tabGroups`, `windows.getCurrent`, `storage.local`, `storage.session`) at script start, move `.confirm-countdown` into `app.css` so `App.svelte` has no blocking CSS preload dependency, cache haystack entries per `(title, url, groupTitle)`, collapse literal tiers into one pass with `Uint8Array` `seen` pruning before `uFuzzy.info` and `indexOf` subsequence jumps, compile `matchDomainToRule` / `buildSortRanker` domain patterns into a lookup table, and bump version to 0.9.2 — [overview](/architecture/overview.md), [search](/features/search.md), [grouping rules](/features/grouping-rules.md), [TabOrdo](/tabordo.md).

## 2026-10-16
* **Update**: The More panel has a fuzzy filter (`searchTiles`) with keyboard run and pin, and a visible pin button per row — [command palette](/features/command-palette.md).

## 2026-10-13
* **Update**: CI installs with pnpm (pinned in `mise.toml`), and `pnpm-workspace.yaml` denies the two dependency build scripts so the install can finish — [release](/processes/release.md).
* **Update**: The popup shows a loading screen at `load` and mounts the app after it, so favicons can no longer hold the popup hidden; each open is timed and a slow one shows its breakdown — [overview](/architecture/overview.md).

## 2026-09-28
* **Update**: TabOrdo moved from npm to pnpm (`pnpm-lock.yaml`, `packageManager: pnpm@12.6.0`), so a version bump no longer touches a lockfile — [release](/processes/release.md). `build.yml` and `publish.yml` still run `npm ci` and will fail until they switch to pnpm.

## 2026-09-22
* **Creation**: The Chrome 138 floor as a standing decision, with what it removed and what it costs — [minimum Chrome 138](/decisions/minimum-chrome-138.md).
* **Update**: Promo tiles for the store listing (Google's rules, the 2026-09-22 design, the render recipe); v0.7.3's failed and v0.8.0's successful store submissions; the Chrome 138 requirement on the product page; current popup chunk sizes — [store listing](/processes/chrome-web-store-listing.md), [release](/processes/release.md), [TabOrdo](/tabordo.md), [overview](/architecture/overview.md).
* **Update**: Performance pass measured in Chrome for Testing. Auto-sort is scheduled per window, once per burst of loads; the rules and lock-list read caches are gone and those lists are read from storage, once per lock-sync event; the activity log writes through one queue — [background automation](/features/background-automation.md), [grouping rules](/features/grouping-rules.md), [position locks](/features/position-locks.md), [overview](/architecture/overview.md), [Chrome stub](/testing/chrome-stub.md).
* **Update**: The palette keeps its selected row visible without a forced layout, and views opened with nothing typed list 100 rows at most — [command palette](/features/command-palette.md).
* **Update**: Review pass. `/aigroup` sends its instructions through `initialPrompts` with a response schema and caps the tab list to the model's context — [AI grouping](/features/ai-grouping.md).
* **Update**: Group locks are laid by one placement rule, fixing the two recorded placement bugs; the replayed lock pass and its recorded end state are gone — [position locks](/features/position-locks.md), [sort priority](/features/sort-priority.md).
* **Update**: The background worker is wiring only; its listener bodies are lib modules with tests. Locks are re-matched to tabs after a restart, icon-menu Group/Sort take an undo snapshot, and one discard rule serves every path — [background automation](/features/background-automation.md), [position locks](/features/position-locks.md), [Chrome stub](/testing/chrome-stub.md), [overview](/architecture/overview.md).
* **Update**: Session-storage migrations, pre-138 feature checks and the undo metadata mirror are removed; rules settings go through `getConfig`/`updateConfig` — [undo stack](/architecture/undo-stack.md), [bulk lock](/architecture/bulk-lock.md), [grouping rules](/features/grouping-rules.md), [overview](/architecture/overview.md).
* **Update**: One action table drives the palette, the tiles and the More panel, and every tile runs its command's handler; prefix views live in `lib/views.ts` — [command palette](/features/command-palette.md), [overview](/architecture/overview.md), [undo stack](/architecture/undo-stack.md).
* **Update**: The dupes badge and `@d` share `/dedup`'s grouping rule — [dedup](/features/dedup.md).
* **Update**: Search keeps only `regexSearch` beside the ranked search; the view cache and last-query memo stay, with the measurements that justify them — [search](/features/search.md).
* **Update**: The dashboard volume slider is removed and the archive page uses the design tokens — [no host permissions](/decisions/no-host-permissions.md), [archive](/features/archive.md).
* **Update**: CI takes Node from `mise.toml`, and the release page states the two open setup items that `TODO.md` held — [release](/processes/release.md).

## 2026-09-17
* **Update**: Caught up the pages the batch work did not reach: realm caches and undo metadata keys in the overview, the undo index entry, why `/unfocus` and `/load` stay sequential, and Group's collapse and single-fetch behaviour — [overview](/architecture/overview.md), [focus workspaces](/features/focus-workspaces.md), [grouping rules](/features/grouping-rules.md).
* **Update**: Performance pass. Auto-sort skips an already sorted window and places locked groups directly; lock lists are cached; lineage records are batched — [background automation](/features/background-automation.md), [sort priority](/features/sort-priority.md), [position locks](/features/position-locks.md), [branch lineage](/features/branch-lineage.md), [Chrome stub](/testing/chrome-stub.md).
* **Update**: Undo entries are stored under one key each, and group undo leaves intact groups alone — [undo stack](/architecture/undo-stack.md), [overview](/architecture/overview.md).
* **Update**: Search skips fuzzy matching for one-letter and accented needles, builds haystacks after first paint, and prefix views stop querying Chrome per keystroke — [search](/features/search.md), [command palette](/features/command-palette.md).
* **Update**: Domain groups are named without the public suffix, and auto-group no longer makes a group of one tab when joining a group fails — [background automation](/features/background-automation.md), [grouping rules](/features/grouping-rules.md).
* **Creation**: The Chrome Web Store dashboard steps that blocked three releases, with privacy practices answers and the screenshot recipe — [store listing](/processes/chrome-web-store-listing.md).
* **Update**: Replaced the release page's point-in-time state with what to do when the store publish fails — [release](/processes/release.md).
* **Creation**: Product orientation page, the entry point for new readers — [TabOrdo](/tabordo.md).
* **Creation**: Architecture, including the single close path that commit 54b3787 introduced — [overview](/architecture/overview.md), [tab closing](/architecture/tab-closing.md), [undo stack](/architecture/undo-stack.md), [bulk lock](/architecture/bulk-lock.md).
* **Creation**: Commands and views — [command palette](/features/command-palette.md), [search](/features/search.md), [dedup](/features/dedup.md), [branch lineage](/features/branch-lineage.md), [focus workspaces](/features/focus-workspaces.md), [archive](/features/archive.md).
* **Creation**: Automation and ordering — [background automation](/features/background-automation.md), [grouping rules](/features/grouping-rules.md), [position locks](/features/position-locks.md), [sort priority](/features/sort-priority.md), [AI grouping](/features/ai-grouping.md).
* **Creation**: How the tests model Chrome, how releases ship, and why there are no host permissions — [Chrome stub](/testing/chrome-stub.md), [release](/processes/release.md), [no host permissions](/decisions/no-host-permissions.md).
* **Initialization**: Scaffolded with `okf_init.py` and built from the code at 9740b5d, CHANGELOG.md and the commit history; the scaffold's placeholder page was replaced by the product page.
