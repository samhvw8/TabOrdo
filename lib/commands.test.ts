import { describe, it, expect } from "vitest";
import { matchCommands, searchCommands, commandModeQuery, ALL_COMMANDS, ACTION_COMMANDS, INSTANT_COMMANDS, TRIAGE_COMMANDS, ACTIONS, ACTION_BY_ID } from "./commands.ts";

describe("matchCommands", () => {
  it("returns every visible command for bare /, omitting hidden aliases", () => {
    const cmds = matchCommands("/");
    expect(cmds.length).toBe(ALL_COMMANDS.filter((c) => !c.hidden).length);
    expect(cmds.some((c) => c.hidden)).toBe(false);
  });

  it("still resolves a hidden alias when it is typed out", () => {
    expect(matchCommands("/freeze").some((c) => c.prefix === "freeze")).toBe(true);
  });

  it("finds /readlater command", () => {
    const cmds = matchCommands("/readlater");
    expect(cmds.some((c) => c.prefix === "readlater")).toBe(true);
  });

  it("finds /recent command", () => {
    const cmds = matchCommands("/recent");
    expect(cmds.some((c) => c.prefix === "recent")).toBe(true);
  });

  it("finds /aigroup command", () => {
    const cmds = matchCommands("/aigroup");
    expect(cmds.some((c) => c.prefix === "aigroup")).toBe(true);
  });

  it("returns triage commands for bare @", () => {
    const cmds = matchCommands("@");
    expect(cmds.length).toBe(TRIAGE_COMMANDS.length);
  });

  it("finds @f frozen triage command", () => {
    const cmds = matchCommands("@f");
    expect(cmds.some((c) => c.prefix === "@f")).toBe(true);
  });

  it("fuzzy matches partial input", () => {
    const cmds = matchCommands("/read");
    expect(cmds.some((c) => c.prefix === "readlater")).toBe(true);
  });

  it("returns empty for non-command input", () => {
    const cmds = matchCommands("hello");
    expect(cmds).toHaveLength(0);
  });
});

describe("action table", () => {
  // The id is both what you type and the tile id users have stored; a second row with the same
  // one would shadow the first everywhere it is looked up.
  it("gives every row its own id", () => {
    expect(ACTION_BY_ID.size).toBe(ACTIONS.length);
  });
});

describe("searchCommands", () => {
  const ids = (q: string, opts?: Parameters<typeof searchCommands>[1]) => searchCommands(q, opts).map((c) => c.prefix);

  it("finds a command by words of its description, not only its id", () => {
    expect(ids("incog")).toEqual(["incognito", "private"]);
    expect(ids("clear browsing")).toEqual(["cleardata"]);
    // "dup" starts /duplicate's id and a word of /dedup's description; the id match leads.
    expect(ids("dup")).toEqual(["duplicate", "dedup"]);
  });

  // Descriptions are split on punctuation, so the typed words must be too.
  it("reads punctuation in the query as a word break", () => {
    expect(ids("full-screen")).toContain("fullscreen");
    expect(ids("tab's url")).toContain("copyurl");
  });

  it("finds an id typed as separate words", () => {
    expect(ids("hard reload")).toEqual(["hardreload"]);
    expect(ids("zoom in", { strict: true })).toEqual(["zoomin"]);
    expect(ids("new tab", { strict: true })[0]).toBe("newtab");
  });

  // Strict is the mixed list under a tab search: one ordinary word that only appears inside a
  // description ("tab", "open", "chrome") must not put commands under the tabs.
  it("matches one word against ids only in strict mode, and descriptions from two words on", () => {
    for (const word of ["tab", "open", "chrome", "window", "the", "all"]) expect(ids(word, { strict: true }), word).toEqual([]);
    expect(ids("histor", { strict: true })).toEqual(["history"]);
    expect(ids("clear browsing", { strict: true })).toEqual(["cleardata"]);
    // Short words match too much: "a b", "to do" and "open a" each listed commands.
    for (const q of ["a b", "to do", "open a", "tab's", "1:1", "c++", "re:"]) expect(ids(q, { strict: true }), q).toEqual([]);
  });

  // One word that names what a single command does is not noise: "markdown" means /copymd.
  it("lets one rare description word through in strict mode", () => {
    expect(ids("markdown", { strict: true })).toEqual(["copymd"]);
    expect(ids("experiments", { strict: true })).toEqual(["flags"]);
    expect(ids("active", { strict: true })).toEqual([]);
  });

  it("keeps a word in another script whole", () => {
    expect(ids("đóng")).toEqual([]);
  });

  it("puts id matches before description matches", () => {
    expect(ids("zoom")).toEqual(["zoomin", "zoomout", "zoomreset"]);
    expect(ids("close")[0]).toBe("close");
  });

  it("lists every visible action for an empty query, and none in strict mode", () => {
    const visible = ACTION_COMMANDS.filter((c) => !c.hidden).map((c) => c.prefix);
    expect(ids("")).toEqual(visible);
    expect(ids("", { strict: true })).toEqual([]);
    expect(ids("")).not.toContain("pin");
  });

  it("falls back to substring and in-order characters only outside strict mode", () => {
    expect(ids("ownload")).toEqual(["downloads"]);
    expect(ids("ownload", { strict: true })).toEqual([]);
    expect(ids("fullscrn")).toContain("fullscreen");
    expect(ids("fullscrn", { strict: true })).toEqual([]);
    // The letters must come from one word, not from anywhere in a long description.
    expect(ids("close dup")).toEqual([]);
    expect(ids("fullscrn")).toEqual(["fullscreen"]);
  });

  it("respects the limit", () => {
    expect(ids("open", { limit: 2 })).toHaveLength(2);
  });
});

describe("command mode", () => {
  it("reads the text after a leading >", () => {
    expect(commandModeQuery("> zoom in ")).toBe("zoom in");
    expect(commandModeQuery(">")).toBe("");
    expect(commandModeQuery("zoom > in")).toBeNull();
    expect(commandModeQuery("/zoomin")).toBeNull();
  });

  // An instant command runs from a result row with no preview and no confirm. One that closes
  // tabs or acts on what the query matched must never be in the set.
  it("keeps every command that closes tabs or takes matches out of the instant set", () => {
    for (const id of ["close", "closeleft", "closeright", "closeold", "closesite", "dedup", "archive", "discard", "focus", "merge", "group", "mute", "reload", "closewindow"]) {
      expect(INSTANT_COMMANDS.has(id), id).toBe(false);
    }
    expect(INSTANT_COMMANDS.has("newtab")).toBe(true);
    expect(INSTANT_COMMANDS.has("zoomin")).toBe(true);
  });
});
