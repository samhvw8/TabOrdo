# Changelog

## 0.13.0 — 2026-11-29

### Features

- **Commands in the search list** — a plain query now lists matching commands under the tabs it found. Tabs always come first, so Enter still switches to a tab when one matched
- **`>` command mode** — start with `>` to search commands only, by what they do: `> clear browsing`, `> dup`. A command that is safe to run at once runs on Enter; any other fills the input as `/command ` so you see its targets first
- **Chrome menu commands** — `/newtab`, `/newwindow`, `/incognito`, `/duplicate`, `/bookmark`, `/zoomin`, `/zoomout`, `/zoomreset`, `/fullscreen`, `/print`, `/screenshot`, `/copyurl`, and `/history`, `/downloads`, `/bookmarks`, `/settings`, `/extensions`, `/passwords`, `/cleardata` for Chrome's own pages. No new permissions
- **More Chrome commands** — `/back`, `/forward`, `/hardreload`, `/copytitle`, `/copymd` (Markdown link), `/copyall` (URLs of the window or of matching tabs), `/bookmarkall`, `/private` (this tab in incognito), `/minimize`, `/maximize`, `/closewindow`, `/sitesettings`, and `/shortcuts`, `/othertabs`, `/flags`, `/version`, `/about`, `/searchengines`, `/autofill`, `/privacy` for more Chrome pages

## 0.12.2 — 2026-11-25

### Bug Fixes

- **Search caret lines up with `/` and `@` queries** — the colored command text drew on its own box without the input's border and in a heavier weight, so the text drifted from the caret. It now uses the same box and font as the input

## 0.12.1 — 2026-11-22

### Bug Fixes

- **`/dedup` matches URLs that differ only by a trailing slash or `#...` hash** — tabs like `facebook.com/user` and `facebook.com/user/`, or `docs.com/guide` and `docs.com/guide#section`, are now treated as duplicates by `/dedup`, `@d`, and the dupe badge. The existing survivor rule (pinned first, then most recently used) decides which copy stays, and non-tracking query parameters still keep pages separate

## 0.12.0 — 2026-11-19

### Improvements

- **Lock Tab pins a tab outside a group in Chrome** — a tab that is not in a group cannot hold a position, so Lock Tab and `/lock` used to answer "Tab is not in a group". They now pin it in Chrome. On a pinned tab the tile turns into Unpin, and `/unlock` unpins it

### Bug Fixes

- **Locking a tab to the top again no longer sends it to the bottom** — lock one tab to the top, lock a second one to the top, then lock the first one to the top again, and it used to drop to the end of the group. Moving a lock now shifts only the locks between its old and new place, so the others keep their slots
- **A re-locked tab's title no longer shows the 📌 badge twice in the Locks panel** — re-locking stored the badge into the saved title
- **Reopening a closed lock from the Locks panel keeps the lock's current slot** — a panel left open used the slot it saw when it loaded

## 0.11.0 — 2026-11-18

### Improvements

- **Sort by most recently used** — `/sort recent` puts the tabs you used last first, inside each group and among the ungrouped tabs. Hold `Alt` (`Option` on macOS) and the Sort All tile turns into Sort Recent, or press `Alt+Enter` on `/sort`
- **`Alt+Enter` on a typed command adds its alt argument** — `/lock` and `/lockgroup` (and `/pin`, `/pingroup`) lock at the first position, as Alt-clicking the Lock tiles does. Commands whose Alt-click runs the opposite action, such as Close Left and Close Right, keep that on the tile, where it asks to confirm
- **`/sort` reads its argument case-blind** — `/sort Title` or `/sort recent ` with a trailing space no longer falls back to a domain sort

## 0.10.0 — 2026-10-19

### Improvements

- **`/mergeall` gathers every window into this one, pinned tabs included** — `/merge` leaves pinned tabs behind, so a window with a pinned tab stays open. `/mergeall` moves those too and keeps them pinned, so the other windows empty and close. Tab groups come along as they do with `/merge`

### Bug Fixes

- **`/merge` no longer fails when an incognito or popup window is open** — with TabOrdo allowed in incognito, one tab in an incognito, popup or app window made Chrome refuse the whole move, and nothing merged. Both merge commands now take tabs only from normal windows in the same profile as the current window, and leave the others alone

## 0.9.2 — 2026-10-17

### Bug Fixes

- **The toolbar icon no longer gets stuck pressed when opening the palette** — starting the stylesheet and app loads inside the popup page's `load` event could keep Chrome waiting for the page to finish loading while running it at background priority, leaving the toolbar icon depressed with no popup shown. The popup now finishes its `load` event first and then mounts in the next unthrottled turn

### Performance

- **Faster popup open** — the popup now starts reading tabs, groups, window state and settings as soon as its entry script runs instead of waiting until the interface has mounted, removes a small component stylesheet that forced the app script to wait on a CSS load event, and waits until after the first frame paints before warming the search index and background panels
- **Faster tab search and domain rule matching** — search index entries are cached per tab so reopening or switching tabs reuses unchanged titles and URLs, literal and fuzzy search passes share a single pass without rescanning matched tabs, and domain grouping and sort rules compile into a lookup table instead of testing every pattern on every tab

## 0.9.1 — 2026-10-17

### Bug Fixes

- **The More panel fills the popup again** — in 0.9.0 the search box and the action list sat side by side, which squeezed the actions into a narrow column on the right. The search box is back on top, with the list at full width below it

## 0.9.0 — 2026-10-16

### Improvements

- **Search the More panel** — a search box at the top of More finds an action as you type. It matches words in the name or description, letters in order (`dedp` finds Dedup) and one typo (`grpup` finds Group), with the best match first. Use ↑/↓ to choose, Enter to run, Shift+Enter to pin it to the dashboard, and Esc to clear
- **Pin actions to the dashboard from More** — each row now has a pin button that is always shown, filled while the action is on your dashboard. The old ★ only appeared on hover

## 0.8.1 — 2026-10-13

### Improvements

- **The palette opens faster while a page is loading** — Chrome keeps the popup hidden until its page has loaded, and until then may run it at low priority, for example while you reload a tab Chrome had unloaded. The popup now loads only a few kilobytes before it shows, and the rest behind a short "Loading TabOrdo…" screen; one measured open went from 2.5 s to under 0.4 s. Keys you type during that screen still reach the search box. An open that still takes 400 ms or more shows where the time went, above the footer

## 0.8.0 — 2026-09-22

### Improvements

- **Shorter domain group names** — a domain group is now called by the site's name without its ending: `github` instead of `github.com`, `bbc` instead of `bbc.co.uk`. The ending took up most of a group's label and said nothing the favicons inside it didn't. One site's country domains now share a group, so `google.com` and `google.de` both go into `google`. Groups you already have keep their old titles and still take new tabs. Run Regroup if you want them renamed; locked positions are kept per group title, so locks in a renamed group stop applying. Hosts with no such name, like `localhost` or an IP address, keep the full host
- **Requires Chrome 138 or later** — the version from June 2025 that brought on-device AI to extensions. Messages about older Chrome versions are gone, and "Save to Reading List" is always in the toolbar icon menu
- **Auto-discard also unloads tabs Chrome has paused** — a paused tab still holds its memory, and auto-discard used to skip it. One rule now decides for auto-discard, "Discard inactive tabs" and `/freeze`: never the active tab, a pinned tab, a tab playing sound, or one already unloaded
- **The volume slider is gone from dashboard tab cards** — without access to every page it only worked on the tab you had just opened TabOrdo on, and silently did nothing on the rest. Mute stays, and `/vol` still sets the volume and says which tabs it could not reach
- **Dashboard tiles say what they did** — a tile now runs the same action as its slash command and shows the same message, so Sort says "Sorted tabs by domain" rather than "Sorted", and Dedup says "Removed 2 duplicates" rather than "2 removed". The More panel follows the palette's sections and uses the tile names, so it says Lock Tab where it still said Pin Tab
- **The archive page matches the rest of TabOrdo** — it uses the same colours and font as the popup and the side panel
- **Extracting a group to a new window keeps it collapsed** if it was
- **The Help panel lists commands the way the palette does**, with the same rows and category labels

### Performance

- **Auto-sort no longer rearranges a window that is already in order** — every tab that finished loading re-laid the whole window, about 25 browser calls each time and over 120 in a window of 1000 tabs, even when nothing was out of place. An already sorted window now costs a couple of calls, and a single stray tab costs a few more. With locked groups, a sort used to shuffle them into alphabetical order and then move them back; they are now put straight into their slots, so the strip no longer churns while you watch
- **Opening many links at once is cheaper** — TabOrdo records where they came from in one write instead of one per link, and a new tab joining an existing domain group no longer fetches every tab in the window
- **Undo no longer copies its whole history on every action** — each undo step is stored on its own, so closing a single tab with a full undo history writes a few hundred bytes instead of rewriting over a megabyte, and opening the popup only checks which steps exist rather than reading the whole history. Undoing a sort or shuffle now moves tabs back in a handful of calls instead of one per tab, and groups the action never touched keep their id and collapsed state instead of being rebuilt
- **Faster typing in the search box** — one-letter and accented queries skip the fuzzy matcher, which was doing the most work for no extra results; with accents, it also stops listing every tab that merely contains an "h" for `hư`. The search index is built after the popup appears rather than before, and `@` views keep theirs between keystrokes. `/w` and `/g` filter the tabs the popup already has instead of asking Chrome on every key, `/rl` and `/rc` load their list once per visit, and `/b` and `/h` wait until you pause typing before searching (Enter still opens the first match straight away). The Rules, Pins and Settings panels load when first opened, which trims about 11% of the popup's startup script
- **Group, Regroup, /collapse, /freeze and /readlater send less** — groups already collapsed or expanded as they should be are left alone, grouping no longer fetches every tab twice, and discarding or saving many tabs sends the requests together instead of one after another
- **Auto-sort stops shuffling tabs while they load** — every page that finished loading started a full sort of its window, and when several finished together those sorts ran at the same time and undid each other's moves. Opening 200 tabs made Chrome move tabs 1,262 times and regroup them 1,214 times; it now takes about 20 moves and 200 regroups. A window is sorted once, a quarter of a second after its last page finishes loading, and a page that loaded before auto-group put it in its group now gets sorted into place too
- **Typing in the palette is smoother with many tabs** — the highlighted row no longer makes the popup lay itself out again on every keystroke, and a view opened with nothing typed, such as a bare `@`, lists its first 100 tabs and a "Showing 100 of 817, type to narrow" line instead of every tab at once. At 1,000 tabs the slowest keystroke went from 89 ms to 43 ms, and on a slower computer from 369 ms to 138 ms
- **Half the download** — TabOrdo is about 720 KB instead of 1.5 MB. The code is now minified, and the list of web domains it uses to name groups drops the half that holds hosting services like `github.io`, which TabOrdo never consulted. The background script, which Chrome reloads every time it wakes it, is less than half its old size

### Bug Fixes

- **Auto-group no longer makes a group with only one tab** — when a new tab should have joined an existing domain group that had disappeared a moment earlier, for example because auto-ungroup had just dissolved it, the tab was put in a new group on its own. It now only creates a group when another tab of the same site is there to share it. A pinned tab or a tab on your ignore list also no longer counts as that second tab
- **AI grouping gets its instructions** — Chrome silently dropped the instructions TabOrdo gave Gemini Nano, so the model never learned what answer to give, which is behind many of the "AI found no groups" results. It now gets them, along with a fixed shape for its answer. An answer that fails or cannot be read now shows an error instead of "no groups", and with more tabs than the on-device model can take in, it groups as many as fit and says how many it left alone
- **The side panel fills its space** — it was drawn as the popup's 450 by 600 box, cutting off its right edge in a narrow panel and leaving empty space in a wide or tall one
- **Sorting one group keeps it in place** — it used to carry the whole group to the end of the window
- **Group locks land where you put them** — a group locked to a position on its right now lands there instead of one group further, and a group of several tabs no longer comes apart on the way. Groups locked to the same position keep a steady order instead of swapping on every sort, and sorting a window that is already in order moves nothing. This applies to sorting, auto-sort, Group, Regroup, `/lockgroup` and `/movegroup`. A group locked to the last position now sits after the other groups and before the ungrouped tabs
- **Locks find their tabs again after a browser restart** — until you opened the Locks panel, a locked tab that went to another page left its lock behind and showed no 📌. Locks are now matched to the restored tabs at startup and as they load, preferring the copy inside the locked group
- **More actions can be undone** — "Group tabs by domain" and "Sort tabs by domain" from the toolbar icon menu, and Sort and Extract on a group's header, now save an undo step. Ctrl+Z after them used to undo whatever came before
- **The dupes badge agrees with /dedup** — the "N dupes" badge and `@d` now ignore tracking parameters like `utm_source` and skip `chrome://` pages, as `/dedup` does, so the badge no longer counts copies `/dedup` will not close
- **The palette forgets closed tabs** — after an action such as `/close foo`, the "Back to" hint and Enter could point at a tab that was just closed. Opening a result that fails now shows the error and drops the dead row instead of doing nothing, and a second Enter after `/aigroup` no longer puts the command back in the search box
- **The Rules editor's auto-group switch stays current** — it now follows changes made on the dashboard, or in the popup while the side panel is open, and the other way round
- **Locking a tab while another is being followed no longer gets lost** — a lock toggled on one tab while TabOrdo was updating another could be dropped
- **The automation activity list keeps every entry** — when several tabs were grouped at once, their entries overwrote each other and only the last one was kept
- **Status messages stay up for their full time** in the Rules editor and on the archive page — a new message was cleared early by the previous one's timer

## 0.7.3 — 2026-09-17

### Bug Fixes

- **Undo after a partly failed close no longer creates duplicates** — a bulk close records what it is about to close before it closes anything, so the record survives the popup being torn down mid-action. When Chrome then refused one of those tabs — a tab being dragged, for instance — Ctrl+Z reopened every tab in the record, the refused one included, and you ended up with two copies of a tab you had tried to lose. Undo now restores only the tabs that are actually gone. This affected `/closeleft`, `/closeright`, `/closesite`, `/closeold` and `/dedup` alike: 0.7.2 described `/dedup` as having been brought in line with how the other commands closed, but those commands handed Chrome their whole list in one call, which stops at the first tab it cannot close and leaves the rest open, with the error message inviting exactly the undo that then doubled them
- **Every close in TabOrdo now goes through one path** — one function snapshots for undo, closes tab by tab so a stale entry cannot stop the ones after it, and reports the result; a test fails the build if a second way to close a tab appears. That is what makes the fixes above hold for every command instead of the one that was last reported, and it caught one that had already slipped: the dashboard's **Archive** button for selected tabs took no undo snapshot at all, so Ctrl+Z after it restored whatever unrelated action was on the stack. Both selection buttons now run the same handlers as `/close` and `/archive`
- **A tab Chrome would not close is reported again** — 0.7.2 counted only the tabs it managed to close and said "No duplicates found" when Chrome had refused all of them, hiding the one message you could act on. A tab that had already gone by itself still counts as done, since that is what you asked for; a tab that is still there after the close is now an error, shown after the rest of the batch has been closed
- **Status counts are what happened** — `/close` and the dashboard's Close button reported the number of tabs they set out to close rather than the number that are no longer open

## 0.7.2 — 2026-08-23

### Bug Fixes

- **`/dedup` no longer gives up entirely when one duplicate has already closed** — the command handed its whole kill-list to Chrome in a single call, and Chrome rejects such a call outright on the first tab id it cannot resolve, removing nothing at all. One duplicate closing in the moment between the scan and the removal — you closing it yourself, a page that closes its own tab — was enough to leave every other duplicate open, so `/dedup` appeared to do nothing whatsoever. Duplicates are now closed one at a time, the way the rest of TabOrdo's closing already worked, so the ones that are still there go. The count in the status line is now what was actually closed rather than what the scan intended to close, so the popup can no longer claim tabs it failed to remove

## 0.7.1 — 2026-08-22

### Bug Fixes

- **`/dedup` keeps exactly one copy, even when several are pinned** — a pin decides which copy survives; it is not an exemption. Two pinned copies of the same page used to both stay, which made the pinned strip and your locked groups the one place `/dedup` could not clean. Pinned copies — Chrome's own pin or a `/pin` — still outrank unpinned ones however recently the others were touched; among equals the most recently used copy stays, and the rest close.

## 0.7.0 — 2026-08-21

### New Features

- **Gather a reading branch — `/branch` and `/branchup`** — open a listing page, middle-click your way through it, then keep clicking from the articles themselves, and you end up with thirty tabs whose only relationship is that one opened another. `/branch` puts the active tab and everything opened from it, at any depth, into a group of its own; members already in some other group are taken out of it, and members that drifted to another window are pulled back first. `/branchup` runs the same gather one level up, so from an article you get the listing page, its other articles, and everything those opened. Run it again and it climbs: it walks past the ancestors the previous run already pulled into your group rather than rebuilding the group you have. Trailing text names the group (`/branch Morning read`); with none, the group takes the root tab's title, or its hostname when that title is too long for a group strip. The group always forms in the window you are looking at, never the root's — for `/branchup` the root can be an ancestor in another window, and building it there would drag your active tab off-screen. Shared groups and groups your ignore list protects by name are left whole. The status line accounts for everything the command declined to do, and keeps the reasons apart: members left in a protected group, members Chrome would not group because they are pinned, and a root that could not join at all. When there is nothing left above to gather, `/branchup` says so rather than claiming the tab was never opened from another — its parent may be sitting right beside it in the group already. Both are available as dashboard tiles too, and they alt-click to each other, so one starred tile reaches both. Note the branch is a snapshot, not a container: with auto-sort on, Chrome tabs opened from a branch member afterwards are grouped by domain as usual, and the group's internal order is re-sorted

  Chrome's own `openerTabId` is thin: it vanishes the moment the opener closes, never survives a restart, and Chrome's tab strip forgets *every* opener the moment any tab navigates by something other than a link click — typing a URL anywhere wipes the lot. TabOrdo records the link when the tab is created and keeps its own map in session storage, which buys the case that actually breaks a reading session — an *intermediate* tab closing. Close an article and its sub-links re-parent to the listing page above them, so gathering from that page still catches them. Closing a *root* is the one case the map cannot rescue: with no grandparent to inherit, its children become roots and stop being each other's siblings

- **Run `/branch` again and it adds, rather than rebuilds** — Chrome drops a tab opened from a grouped tab into that group by itself, so a second run is mostly about strays: tabs that drifted to another window, or were pulled into some other group. When the root's group holds nothing but branch members, the run folds the newcomers into it and reports `Added 3 tab(s)`; the group keeps its title, colour, collapse state and whatever identity Chrome's saved groups gave it, and a trailing name renames it in place. A branch that is already whole says so and leaves both the strip and the undo stack alone. A group with a stranger in it — the listing page auto-grouped with an unrelated tab from the same site — is not this branch, and the command still builds a group of its own
- **`@b` — see the branch before gathering it** — the active tab's branch as an outline: the root, then everything opened from it, indented one level per hop, in tree order. It is the view of exactly what `/branch` would gather, and the place to look when it grabbed (or missed) a tab you did not expect. Being a result list, it also takes the list's own actions, so a rabbit hole can be closed from it without grouping it first
- **`/parent` — back to the tab that opened this one** — the navigation half of lineage. Chrome does this itself when you close a tab, but only while its own opener link survives, which it rarely does; this reads TabOrdo's map, so it works after the middle of the chain has closed and across windows

### Bug Fixes

- **`/dedup` no longer closes a tab you pinned to a position** — Chrome's own pin has always survived dedup, but a `/pin` never did: survivors within a duplicate set were picked by last-accessed time, so the copy you had deliberately fixed to a slot in its group lost to any copy you had touched more recently, and the pin entry was left pointing at a tab that no longer existed. Position pins now count as a keep alongside Chrome's, resolved the way the rest of the pin code resolves them — tab id first, then URL within the pin's own group. One entry protects one tab, so a second copy of the same page sitting inside that group is still a duplicate and still closes

- **Fix `/branch` gathering a tab you opened with Ctrl+T** — Chrome hands a new-tab page the tab you were looking at as its opener, and keeps that link through the first URL typed into it, as a quick-lookup heuristic. TabOrdo recorded it as lineage, so standing on a listing page, pressing Ctrl+T and typing an unrelated address made that tab a member of the listing page's branch. New-tab pages are now recorded as explicit roots, and that also stops Chrome's live value from re-introducing the link when the two are merged

### Performance

- **Stop reading the whole session store on every page load** — the bulk-operation lock is spread across one key per owner, and finding them meant asking Chrome for the entire session area, which deserialises and copies every value in it. The undo stack lives there too, up to twenty snapshots each covering every unpinned tab, so a profile with a few hundred tabs was copying all of that twice per page load: the check runs on both the auto-group and auto-sort paths. It now asks Chrome for the key *names* and reads only the lock keys, so nothing else in the area is touched. Builds older than Chrome 130 keep the previous read
- **The dashboard mounts only the rows you can see** — every tab in every window used to get its own card on each popup open, and Chrome tears the popup down on every focus loss, so that cost was paid on every single open: at a thousand tabs that was 11,700 DOM nodes and most of a tenth of a second before anything appeared, for a sheet that shows twelve rows. Tab lists now render in chunks that mount only when they are within a screen of the viewport and stand in as a same-height box otherwise, swapping in as you scroll. A popup with a thousand tabs now opens in the time one with three hundred used to — 87 ms to 15 ms measured in Chrome, and 37 ms to 12 ms at three hundred — and favicons are only fetched for the cards that are actually on screen. One visible change: a volume slider you opened on a card closes if you scroll it a long way off and come back.
- **Typing in the palette costs a fifth of what it did** — two causes, both invisible in the source. The search arrays were reactive state, which in Svelte 5 puts a trap on every element read, and the ranking reads them thousands of times per keystroke inside loops and sort comparators; nothing on screen depended on them, so that reactivity was pure overhead. And every keystroke re-lower-cased every entry and re-split it into words, although the list only changes when tabs do. The arrays are plain now and the lower-cased, word-split forms are kept between keystrokes: 2.4 ms to 0.5 ms per keystroke at three hundred tabs, 8.5 ms to 1.7 ms at a thousand.
- **Archive search no longer stalls on a large archive** — grouping entries by day rebuilt "today" and "yesterday" and formatted a localised date label for every single entry on every keystroke, then threw the label away and computed it again per day. At two thousand archived tabs that was 63 ms a keystroke, nearly all of it in the date formatter. One date key per entry now, one label per day: 7 ms.
- **Closing a window no longer writes once per tab** — tab lineage is updated as tabs close, and a fifty-tab window meant fifty separate writes to reach one final state, each waking every open TabOrdo surface. The whole burst now settles in a single read and a single write

## 0.6.0 — 2026-08-04

### Renamed

- **Position pins are now "locks"** (`/lock`, `/unlock`, `/lockgroup`, `/unlockgroup`) — "pin" collided head-on with Chrome's own tab pinning, so `/pin` did something other than what people typing it expected. `/pin`, `/unpin`, `/pingroup` and `/unpingroup` keep working as unadvertised aliases; the Pins panel is now "Locks", and `/p` is described as "Chrome-pinned tabs only" to settle which pin it means
- **`@s` is "Unloaded", `@f` is "Paused by Chrome"** — the two views were labelled "Suspended" and "Frozen", which nothing distinguishes. `@s` lists tabs dropped from memory that reload when you return to them (what `/discard` produces); `@f` lists tabs Chrome's own memory saver paused, which TabOrdo never sets
- **`/freeze` is no longer listed as its own command** — it called the same code as `/discard` and reported "Froze", implying a capability that was never implemented. It still works, as a hidden alias

### New Features

- **Sort priority per domain** — the Locks panel can now customise what a domain sort produces, in two independent ways. A domain marked `first` leads the strip ahead of every unlisted domain, in the order you drag them; path patterns under a domain order that domain's own tabs, first matching pattern wins. Neither is a lock: nothing is held at a fixed slot, and a locked tab still takes precedence. Path patterns are segment-aware and anchored at both ends: `*` is one segment and never crosses a slash, `**` is any number of them, so `/truyen/*` is exactly one level down, `/truyen/**` is the whole subtree, and `/truyen/*/*/a/*` says precisely how deep `a` sits. The leading slash is optional, and everything other than a wildcard is literal — `?` included, so a query string pastes in as-is. A domain entry covers its subdomains, and rules higher in the list win. Each row reports how many open tabs it matches, so a pattern that matches nothing says so instead of silently never firing
- **Abbreviation search** — `yt` now finds YouTube and `gh` finds GitHub. Matching added an in-order character tier, ranked by the tightest window containing the query, so a real match still outranks a scattered coincidence
- **Rule tester** — the Rules editor can now test a URL against your rules and reports which one claims it and via which pattern. It also names rules that match but sit later in the list, which can never fire: rule order decides the winner, and nothing in the editor showed that before
- **Automation activity on the dashboard** — the most recent background group/ungroup now appears directly beneath the toggles that caused it, so "why did my tab move" has an answer next to the switch rather than only in Settings
- **Chrome API integrations** — Reading List (`/readlater`, `/rl`), Side Panel (`/sidepanel`), recently-closed sessions (`/rc`, `/recent`, `/restore`), on-device AI grouping via Gemini Nano (`/aigroup`), and action-menu context menu entries
- **Coexistence guards** — group-settle window, self-write tracking, and shared/saved-group detection so TabOrdo stops fighting other tab extensions
- **Automation activity log** — Settings now shows the last 20 automatic group/ungroup actions, for diagnosing conflicts with other extensions

### Bug Fixes

- **Fix a wildcard rule pattern being able to hang the extension** — glob patterns compiled to a regex whose repeated `.*` segments backtrack superlinearly on a near miss: a 21-character pattern took 8.3 seconds against a 40-character input, and the cap allowed patterns five times that long. Ignore rules and domain rules run on every tab event, and sort rules run on the auto-sort path, so one such pattern froze the service worker on every page load. Wildcards are now matched without compiling a regex at all, which cannot backtrack: the worst pattern the cap allows now returns instantly
- **Fix a rule pattern starting with `?` throwing** — `?` reached the regex unescaped, where it is a quantifier rather than a character, so a leading one raised an uncaught "Nothing to repeat" straight out of a tab-event listener and `a?` matched the empty string. `?` is now literal in every wildcard pattern, which is what someone pasting a query string means by it
- **Fix the palette firing actions mid-IME-composition** — Enter while picking a pinyin candidate ran the selected command instead of accepting the candidate
- **Fix the volume slider's state bleeding onto the wrong tab** — tab lists were unkeyed, so re-rendering reused a row's component for a different tab
- **Fix Load from File silently doing nothing in the popup** — the file picker steals focus, which Chrome treats as a reason to close the popup, taking the pending read with it. It now says to use the side panel instead
- **Fix arrow navigation stopping on divider rows**, and the selection index being left past the end after `Ctrl+Delete`
- **Fix `/aigroup` staying unavailable until a browser restart** — a service worker killed mid-model-call left an in-flight record nothing would ever clear. Runs now carry a start time and expire
- **Fix auto-ungroup and auto-sort being skipped for an ignored URL** — the ignore check wrapped all three automations rather than the grouping it was meant to guard
- **Fix a listener registration failure taking down the rest** — all 17 top-level registrations are now individually guarded
- **Fix deduplication treating distinct pages as duplicates** — it keyed on the path alone, so two URLs differing only by query string or fragment collapsed into one. It now uses the full URL, stripping only `utm_*`, `fbclid` and `gclid`, and never closes a Chrome-pinned tab
- **Fix undo after a close losing the tab's place** — restored tabs came back at the end, ungrouped. Undo now restores the strip index and rejoins a matching live group
- **Fix `/archive` closing more than it archived**, and not recording an undo snapshot at all
- **Fix manual grouping ignoring the ignore lists** — group, regroup and ungroup all bypassed both lists, including pulling tabs out of protected groups
- **Fix a failed undo snapshot letting the destructive action proceed anyway** — snapshots are now serialized, and a failure aborts the action rather than leaving it unundoable
- **Fix position locks losing their badge after a browser restart** — tab ids do not survive a restart, so a lock that found its tab again by URL never re-applied the 📌, and the badge could be stored into the lock's own saved title
- **Fix two AI runs starting at once and moving the same tabs** — the AI progress field doubles as the mutex deciding whether a run is already in flight, and the popup wrote to it: dismissing a finished run's panel, or a side panel that had been open since before the run started, blanked the mutex and let a second concurrent run begin. The popup no longer writes that key at all; the background owns it outright
- **Fix stale state in a side panel left open** — every cross-realm value was read once when the surface mounted and never again, so a side panel could sit there offering to start an AI run that was already running, showing settings toggled elsewhere, or an undo button that no longer matched the stack. All three now update live. This also retires the AI progress poller and its "has the background written yet?" timeout heuristic
- **Fix undo after removing duplicates never reopening the tabs** — deduplication closed tabs but recorded a *group* snapshot, which it never changes, so undo restored grouping and left every closed duplicate gone. The snapshot now lives inside the deduplication itself, which also covers the action-menu entry that recorded nothing at all
- **Fix the action-menu entries fighting the automations** — Group by domain, Remove duplicates and Sort ran without the suppression every other bulk path takes, so the auto-group/sort/ungroup listeners reacted to the very changes those entries were making
- **Fix bulk operations being left unsuppressed by a concurrent one** — the lock granted a single owner, so a second operation starting while one was in flight got no lease of its own, and the first to finish then released for both. It now grants concurrent leases and each holder releases only its own. Suppression also lingers a second past release, because Chrome delivers the tab events an operation causes *after* the call that caused them returns — a gap that previously left every popup-driven bulk action's aftermath unsuppressed
- **Fix `/aigroup` running with no lock at all** — the lease rewrite gave the background run its own owner, but typing the command still started it from inside the popup's bulk lock. The background's acquire lost to a lease that was still held, and the popup's release then cleared the lock outright, so the entire run went unprotected — the exact failure the owner token was added to prevent. The command now hands off before taking the lock, like the button paths already did
- **Fix AI grouping refusing to start, or resetting mid-run** — the popup's progress poller stamped "checking" into the shared state before the background read it. The background refuses to start when the status already looks like a run in flight, so a run could be rejected while the popup showed a spinner that never advanced; reopening the popup during a run reset a live "prompting" back to "checking", where it stuck for the whole model call. The poller is now read-only and the background's reply is surfaced instead of discarded
- **Fix a failed undo silently doing nothing** — an error thrown while restoring left no message and no recovery, with the entry already popped off the stack. Undo now reports what went wrong, and a single group Chrome refuses to rebuild no longer abandons the rest of the restore
- **Fix undo dissolving groups it never touched** — restoring a group snapshot ungrouped every grouped tab in every window, so tabs you had grouped yourself after the snapshot were silently flattened. Undo is now scoped to the tabs the snapshot covers
- **Fix undo failing outright on same-named groups in different windows** — snapshot groups were keyed by title and colour alone, so two windows with a "Work" group folded into one bucket and the resulting cross-window regroup was rejected by Chrome, taking the whole undo with it
- **Fix the popup and side panel overwriting each other's undo history** — each kept its own in-memory copy of the shared stack and wrote it back wholesale, so an action in one surface dropped whatever the other had recorded since it opened
- **Fix undo snapshots being lost on hand-off** — snapshots were persisted fire-and-forget. Chrome closes the popup on any focus loss, so a snapshot taken just before starting AI grouping could vanish before it was written
- **Fix the dashboard shortcut stealing search focus from the next open** — `Ctrl+Shift+D` set a one-shot flag before opening the popup, and the flag survived a failed open to be consumed by the following ordinary `Cmd+E`
- **Fix the archive badge reading zero for older archives** — the sidebar count came from a denormalized key that archives written before it existed simply don't have
- **Fix loading a tab list dropping an oversized first URL** — a single URL past the size cap produced an empty list, which opened a blank window and then reported that no URLs were found
- **Fix Unlock reporting "Tab was not pinned"** — the button decided what to show by tab id but removed the entry by URL, so a lock whose URL had since changed could not be released from the control offering to release it
- **Fix pin auto-follow re-running once per synced tab** — Chrome delivers the events our own updates generate after the guard has cleared, so each synced tab woke the service worker and re-queried every tab in the profile. They now carry a self-write marker, like the grouping automations
- **Fix triage views leaving a status message on screen** — "Reading List is empty" and friends had no clear timer and stayed pinned under the search bar until an unrelated action overwrote them
- **Fix held `Ctrl+Delete` interleaving closes** — the result-list close path checked the busy flag but never set it
- **Fix undo after AI grouping stranding tabs in the wrong window** — `/aigroup` consolidates tabs across windows before grouping them, but the undo snapshot recorded only group membership, so undoing restored the groups and left every moved tab wherever the AI had put it. Snapshots now record the window and position too, and undo moves tabs back before regrouping
- **Fix `Cmd+E` then `Enter` doing nothing** — the empty-query result list was never populated on open, so the intended "jump back to the previous tab" gesture silently did nothing at all. The dashboard now also shows which tab `Enter` will jump to
- **Fix fuzzy matches never appearing on common searches** — all five ranking tiers shared one result budget, so prefix and substring matches filled every slot and the fuzzy results were computed and then discarded. Approximate matches now have reserved space
- **Fix the Side Panel rendering at a fixed popup size** — the panel is resizable but mounted a hard-coded 450×600 layout, so it clipped when narrow and left dead space when wide. It now fills the panel, and no longer grabs keyboard focus from the page when opened
- **Fix the getting-started hint showing only to people who don't need it** — it appeared at five tabs or fewer, which is nobody who just installed a tab manager; it now appears once you have enough tabs for the advice to mean something
- **Fix AI grouping's Retry button skipping the undo snapshot** — retrying after a failure left the run unundoable, unlike every other way of starting it
- **Fix Merge dissolving groups from other windows** — Chrome ungroups a tab when it crosses windows, so merging flattened every group outside the current window into loose tabs; groups are now rebuilt after the move, folding into a same-titled group already present instead of creating a duplicate. Note that folding is one-way: two separate groups sharing a title and colour become one, and undo cannot split them again
- **Fix Unite, Isolate, Split V/H and Split by Domain dissolving groups** — the same cross-window defect as Merge; all four now preserve groups, including the first tab, which Chrome detaches when it opens the new window
- **Stop leaking archived URLs** — the archive page preferred each entry's stored favicon URL, so opening it fired a request to every archived site's own server for tabs closed weeks ago (and fell back to `google.com/s2/favicons`); icons now come from Chrome's local favicon cache only, and the URL is no longer stored (adds the `favicon` permission)
- **Fix a quick action cancelling AI grouping's safeguards** — the bulk-operation lock had no owner, so any popup action finishing, or merely reopening the popup, released the lock the background held for the whole AI run, letting auto-group and auto-sort fight it mid-run
- **Fix `@a`, `@d`, `@m` and `@r` with an attached query** — the `@shared` fix made prefix matching greedy, so `@afoo` became an unknown command and silently returned garbage instead of audible tabs matching "foo"
- **Fix long ignore rules never matching** — the 100-character pattern cap applied to plain text rules as well as regexes, so a long URL rule was accepted, listed, and silently never fired
- **Fix Merge reporting success when it failed** — a group that could not be rebuilt left its tabs loose while the status bar still said "Merged"; it now reports how many groups failed
- **Fix AI grouping on `{"groups": [...]}`** — a common Gemini Nano response shape was reported as "no groups found"
- **Fix settings toggles reverting each other** — with the popup and side panel both open, one could overwrite the other's toggle; the config write path no longer reads from cache
- **Fix a failed settings write being cached** — a rejected write left an unsaved config in memory that nothing would invalidate, and the next write persisted it
- **Fix "Pin" auto-follow never running** — the listener returned early on pin-only events, so the toggle had no effect at all
- **Fix `@shared`** — the command parser only captured one character after `@`, silently routing `@shared` to the suspended-tabs view
- **Fix AI grouping across windows** — suggestions spanning multiple windows were rejected by Chrome and failed the whole run; tabs are now consolidated into the window holding most of them first
- **Fix AI grouping on fenced JSON** — a ` ```json ` wrapper around the model's answer was reported as "no groups found"
- **Fix position pins landing wrong** — pin placement compared against tab indices captured before earlier moves shifted them
- **Fix `/vol` reporting false success** — volume changes on tabs other than the active one silently failed; the status bar now reports how many actually applied
- **Fix "Recently Closed" opening empty** from the More Actions menu
- **Fix `/movegroup 1`** placing the group after leading ungrouped tabs instead of matching `/movegroup ^`
- **Fix the feedback link** pointing at the wrong repository
- **Restore closed tabs to their original window** on undo, when that window still exists

### Improvements

- **Destructive buttons ask twice** — Merge, Dedup, Close Left/Right/Old/Same-Site and Focus now need a second click, since one stray click on a dashboard tile could close a lot of tabs. Typing the equivalent slash command still runs immediately: typing it is already deliberate
- **Window commands say what they actually do** — the nine of them read almost identically before. Descriptions now separate pulling tabs here (`/merge`, `/unite`) from sending them out (`/split`, `/extract`, `/isolate`, `/splitdomain`) from merely arranging windows on screen without moving any tabs (`/splitv`, `/splith`, `/stack`)
- **The command list is grouped** — forty-odd actions now cluster under Organize, Windows, Order, Close, Memory, Session and Audio headings in both the `/` list and the command guide, instead of one flat run
- **Navigation separates panels from everything else** — Help now lives in the sidebar rather than a lone button beside the search box, and Archive is marked as opening a new tab, so the rail no longer mixes in-place panels with things that navigate away
- **Config caching** — the service worker no longer makes several storage round-trips per tab event, and rapid settings toggles no longer race each other
- **CI runs the test suite** and the typecheck is green again; the publish workflow now runs both before submitting, instead of trusting a separate workflow it never waited for
- **The popup opens substantially faster** — three separate costs were being paid on every single open, and Chrome tears the popup down on every focus loss, so "every open" means every time:
  - The sidebar's archive badge read the archive **count** and the archive **array** in one `chrome.storage.get`. Storage deserializes every key you name, so reading a number cost parsing up to 5,000 archived tabs — and got slower the more you archived. It now reads the count alone.
  - `tldts`, the public-suffix list used to turn a URL into a registrable domain, is ~300 KB — **half the popup bundle** — and was parsed on open. Nothing on the first-paint path needs it: the tab list renders plain hostnames. It is now loaded on demand by the domain actions that actually need it, cutting the popup's critical bundle from 641 KB to 326 KB.
  - Startup made a dozen storage and tab round-trips one after another, each waiting on a result the next did not need. The reads the first frame depends on now run together, and the secondary ones (archive count, action log, AI progress, workspace) no longer hold up the tab list.
- **`lib/tabs.ts` split into `lib/tabs/`** — 971 lines and 41 exports covering nine unrelated concerns (querying, sorting, grouping, deduping, window moves, closing, audio, ordering, position locks) became one module each behind a barrel, so import sites are unchanged. It was the file every change touched and none could be held in your head
- **Dashboard tile catalogue moved to `lib/dashboard.ts`** — the pool, the More panel list, the alt-click table and the defaults were four hand-maintained lists inside App.svelte that nothing checked against each other, which is how `/collapse` shipped missing from three of them. They are now importable data with a test asserting they agree, and with the command registry
- **Test suite grown from 237 to 371** — new coverage for tab querying, sorting (including position locks resolved by tabId), grouping, `/move` and `/movegroup` placement, and the dashboard wiring. Every new suite was mutation-tested rather than trusted for being green
- **Fix `/split` doing nothing when typed bare** — it is described as "send the active tab to a new window", but it required a search query and silently did nothing without one, which is exactly what the description invites you to type. It now falls back to the active tab, like `/extract` already did
- **Six more actions can be put on the dashboard** — `/split`, `/extract`, `/mute`, `/freeze`, `/restore` and `/lockgroup` take no arguments (or have a sensible bare default), but none of them appeared in the More panel, so they could not be starred. All six are now there
- **Alt-click a dashboard tile for its opposite** — holding Alt relabels the tile and runs the paired mode: Mute↔Unmute, Close Left↔Right, Split V↔H, Save↔Load, Unite↔Isolate, and Lock Group at its current position↔first. The Lock Tab tile already worked this way; the rest now match it, so a pair costs one dashboard slot instead of two
- **Fix `/collapse` missing from the action list** — collapsing every group was only reachable by typing the command. It was absent from the More panel, so it could not be starred onto the dashboard, and absent from the overflow menu. It now appears in both, under Organize
- **Fix status messages clearing early** — dashboard actions armed their own dismiss timers instead of using the shared one, so a dash action followed by an undo wiped the undo's confirmation before it could be read. Every status message now shares a single timer
- **`/shuffle` is one operation, not one per tab** — it moved tabs individually, so a 150-tab window meant 150 sequential Chrome calls
- **Palette actions moved out of the popup component** into `lib/actions.ts`, one handler per command. They were a 300-line switch reachable only by mounting the UI, so none of their behaviour was tested; the suite now covers them directly, along with the close/unite/isolate/shuffle operations in `lib/tabs.ts` that had no tests at all (237 → 296 tests)
- **Pin auto-follow moved to its own listener**, so toggling a pin no longer runs the grouping automations' prologue first
- **Cross-window tab moves share one implementation**, so a fix to group preservation reaches every command at once
- Removed a leftover raw-storage debug dump from the Pins panel
- Pattern length is capped in ignore rules, matching the palette's regex search

## 0.5.0 — 2026-07-17

### New Features

- **MRU empty state** — Cmd+E with no query now lists tabs by most-recently-used instead of positional order, with the previous tab first (Cmd+E → Enter acts as alt-tab)
- **Recency-ranked search** — exact/prefix/regex matches are now ordered by recency instead of tab index, and a single ranked search (prefix → substring → fuzzy) replaces the old user-selected search modes
- **Switch to existing tab** — new "Switch" toggle: navigating to an already-open URL in a fresh tab focuses the existing tab instead of creating a duplicate (intentional "Duplicate Tab" copies are left alone)
- **Pinyin and CJK search** — tabs with Chinese titles are now searchable by typing pinyin (`zhihu`, `zh`) on a Latin keyboard, and typing Chinese directly now works in every search mode
- **`/re` regex command** — regex search is now a slash command instead of a cycled mode

### Bug Fixes

- **Fix focus mode data loss** — saving a second workspace while one was already saved silently destroyed the first (after its tabs were already closed); workspaces are now a stack, saved before tabs close and restored in LIFO order
- **Fix archive restore data loss** — an archived tab that failed to reopen was deleted from the archive anyway; failed restores now stay in the archive
- **Fix fuzzy search returning nothing for Chinese queries** — uFuzzy's term matching doesn't handle CJK text; CJK needles now use substring matching in every mode
- **Fix auto-ungroup fighting other extensions** — untitled single-tab groups (e.g. created by automation tools like Claude-in-Chrome MCP) were instantly dissolved, causing a delete/recreate loop that broke the other extension; auto-ungroup now skips untitled groups entirely

### Improvements

- **Removed the search-mode picker** — fuzzy/exact/prefix/regex pills and ⇧Tab cycling are gone; search now ranks results automatically
- **Test coverage for undo and archive** — characterization tests lock the behavior of the undo stack, `executeUndo`, and the archive module ahead of future work

## 0.4.3 — 2026-07-17

### New Features

- **Pin/Unpin toggle** — Pin Tab button now detects if the active tab is already pinned and shows "Unpin" with a pin-off icon; clicking toggles between pin and unpin
- **Alt modifier for Pin Top** — hold Alt (or Ctrl) to pin the active tab at the first position in its group; shows "Pin Top" label and icon while held
- **Dynamic pin state in sidebar** — the More Actions panel also reflects the current pin/unpin state and responds to the Alt modifier

### Improvements

- **PinsPanel title/URL sync** — opening the Pins panel now syncs each pin's title, URL, and tabId from the currently open tabs, keeping the list accurate even after tab navigations

## 0.4.2 — 2026-07-17

### Bug Fixes

- **Fix dashboard actions lost on reload** — Svelte 5's `$state` proxy was serialized as an object by `chrome.storage.local`, corrupting the array; now spread to plain array before saving and validated with `Array.isArray()` on load
- **Fix sidebar clicks for More and Archive tabs** — clicking sidebar buttons while search input was focused caused a layout shift (search mode pills removed from DOM on blur), making clicks miss their target; pills row now uses CSS `invisible` instead of conditional rendering
- **Fix archive sidebar action** — replaced fragile `$effect` (read+write same `$state`) with direct `onarchive` callback
- **Resilient Chrome API calls** — wrapped `chrome.storage.session` calls in `try/catch`

### Improvements

- **SEO-friendly extension name** — renamed to "TabOrdo - Tab Manager & Organizer" for better discoverability

## 0.3.1 — 2026-07-05

### New Features

- **Customizable dashboard actions** — choose which action buttons appear on the main dashboard grid via the More Actions panel (★ toggle)
- **All actions in More panel** — primary actions (Sort, Group+, Dedup, Merge, Pin) now listed alongside overflow actions for unified discovery and customization
- **Empty dashboard state** — helpful prompt when all actions are removed, linking to the More panel

### Improvements

- **Simplified icon rendering** — replaced 35-line icon if/else chain in More panel with shared icon pool
- **Data-driven action grid** — dashboard buttons now render from a stored action list instead of hardcoded markup

## 0.2.1 — 2026-05-30

### New Features

- **Group-name search matching** — search and commands now match tab group titles (e.g. `/archive Work` archives all tabs in the "Work" group)
- **Archive button in dashboard** — quick access to the archive page from the action grid
- **Redesigned archive page** — polished full-page layout with sticky header, collapsible date groups, search with group name support, stats bar, and improved empty state

## 0.2.0 — 2026-05-26

### New Features

- **Collapse, move, and movegroup commands** — bulk tab organization via command palette
- **/ungroup command** — remove tabs from groups
- **@u triage view** — quick-access triage from command palette
- **Tab mute and volume control** — mute/unmute and adjust per-tab volume
- **Tab triage commands** — categorize and sort tabs by urgency
- **Auto-group by domain** — automatically group tabs sharing a domain
- **Extract single tab from group** — pull one tab out without ungrouping the rest
- **Archive system** — close and archive tabs for later retrieval
- **Unified search** — search across tabs, bookmarks, and history in one place
- **Undo system** — undo bulk operations with snapshot restore
- **Multi-window dashboard** — manage tabs across all browser windows
- **URL pattern rules** — define rules for automatic tab grouping
- **+Tab button** — quick new tab creation from the popup

### Bug Fixes

- Fix auto-group race condition with extension-created tabs
- Fix auto-group stealing tabs from existing groups
- Fix race conditions and missing undo snapshots across bulk operations
- Clear stuck bulkOpInProgress flag on popup mount
- Preserve triage category labels when searching with `@ <query>`
- Fix volume parsing for correct base conversion
- Fix rules persistence
- Fix command palette scroll behavior

### Improvements

- New extension icon and production build config
- Privacy policy for Chrome Web Store
- Removed `host_permissions` to avoid delayed CWS review
- Improved search performance and code quality
- Better responsiveness across the UI

## 0.1.0 — 2025-05-20

- Initial release on Chrome Web Store
- Command palette with keyboard-first tab management
- Tab grouping, sorting, deduplication
- Bookmark and history search
