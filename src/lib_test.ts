import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import {
  dayKey,
  type Entry,
  groupByDay,
  mergeArchive,
  parseArchive,
  parseWisprTimestamp,
  pickText,
  readHistory,
  renderDay,
  serializeArchive,
} from "./lib.ts";

function entry(overrides: Partial<Entry> = {}): Entry {
  return {
    id: "a",
    timestamp: "2026-12-04T12:05:10.566Z",
    app: "Code",
    url: null,
    status: "formatted",
    words: 3,
    raw: "hello there world",
    formatted: "Hello there, world.",
    edited: null,
    pasted: "Hello there, world.",
    ...overrides,
  };
}

/** A cut-down copy of Wispr Flow's History table, with a blob column to
 * prove blobs are never needed. */
function fixtureDb(): DatabaseSync {
  const db = new DatabaseSync(":memory:");
  db.exec(`CREATE TABLE History (
    transcriptEntityId TEXT PRIMARY KEY, asrText TEXT, formattedText TEXT,
    editedText TEXT, pastedText TEXT, timestamp DATETIME, audio BLOB,
    status TEXT, app TEXT, url TEXT, numWords INTEGER)`);
  const insert = db.prepare(
    `INSERT INTO History VALUES (?, ?, ?, ?, ?, ?, x'00', ?, ?, ?, ?)`,
  );
  insert.run(
    "b",
    "second",
    "Second.",
    null,
    "Second.",
    "2026-12-04 13:00:00.000 +00:00",
    "formatted",
    "claude",
    null,
    1,
  );
  insert.run(
    "a",
    "first",
    "First.",
    null,
    "First.",
    "2026-12-04 12:00:00.000 +00:00",
    "formatted",
    "Code",
    null,
    1,
  );
  insert.run("c", null, null, null, null, "2026-12-04 14:00:00.000 +00:00", "empty", null, null, 0);
  insert.run("d", "  ", "", null, null, "2026-12-04 15:00:00.000 +00:00", null, null, null, 0);
  insert.run(
    "e",
    "gone",
    "Gone.",
    null,
    null,
    "2026-12-04 16:00:00.000 +00:00",
    "dismissed",
    null,
    null,
    1,
  );
  insert.run(
    "f",
    "raw only",
    null,
    null,
    null,
    "2026-12-05 09:00:00.000 +01:00",
    "raw_transcript",
    null,
    null,
    2,
  );
  return db;
}

Deno.test("parseWisprTimestamp handles Wispr Flow's format and offsets", () => {
  assert.equal(
    parseWisprTimestamp("2026-12-04 12:05:10.566 +00:00").toISOString(),
    "2026-12-04T12:05:10.566Z",
  );
  assert.equal(
    parseWisprTimestamp("2026-07-01 09:00:00 +01:00").toISOString(),
    "2026-07-01T08:00:00.000Z",
  );
  assert.equal(
    parseWisprTimestamp("2026-12-04 12:05:10").toISOString(),
    "2026-12-04T12:05:10.000Z",
  );
  assert.throws(() => parseWisprTimestamp("not a date"), /Unrecognised timestamp/);
});

Deno.test("readHistory keeps usable dictations in time order and skips empty ones", () => {
  const db = fixtureDb();
  const entries = readHistory(db);
  db.close();
  assert.deepEqual(entries.map((e) => e.id), ["a", "b", "f"]);
  assert.equal(entries[0].formatted, "First.");
  assert.equal(entries[2].timestamp, "2026-12-05T08:00:00.000Z");
  assert.equal(entries[2].formatted, null);
  assert.equal(pickText(entries[2], "best"), "raw only");
});

Deno.test("pickText falls back when the chosen text is missing", () => {
  const e = entry();
  assert.equal(pickText(e, "best"), "Hello there, world.");
  assert.equal(pickText(e, "raw"), "hello there world");
  assert.equal(pickText(e, "edited"), "Hello there, world.");
  assert.equal(pickText(entry({ edited: "Hi there." }), "edited"), "Hi there.");
  assert.equal(pickText(entry({ formatted: null }), "formatted"), "hello there world");
  assert.equal(pickText(entry({ formatted: null, raw: null, pasted: null }), "best"), null);
});

Deno.test("mergeArchive adds, updates and never removes", () => {
  const old = [entry({ id: "kept", timestamp: "2026-12-01T10:00:00.000Z" }), entry({ id: "a" })];
  const fresh = [
    entry({ id: "a", edited: "Edited later." }),
    entry({ id: "new", timestamp: "2026-12-02T10:00:00.000Z" }),
  ];
  const { archive, added, updated } = mergeArchive(old, fresh);
  assert.equal(added, 1);
  assert.equal(updated, 1);
  assert.deepEqual(archive.map((e) => e.id), ["kept", "new", "a"]);
  assert.equal(archive[2].edited, "Edited later.");

  const again = mergeArchive(archive, fresh);
  assert.equal(again.added, 0);
  assert.equal(again.updated, 0);
});

Deno.test("archive round-trips through JSON Lines", () => {
  const archive = [entry({ id: "1" }), entry({ id: "2", raw: "line one\nline two" })];
  const text = serializeArchive(archive);
  assert.equal(text.split("\n").length, 3);
  assert.deepEqual(parseArchive(text), archive);
  assert.deepEqual(parseArchive(text.replaceAll("\n", "\r\n")), archive);
  assert.equal(serializeArchive([]), "");
  assert.throws(() => parseArchive("{oops"), /line 1/);
});

Deno.test("groupByDay and renderDay produce one Markdown file per local day", () => {
  const first = entry({ id: "1", timestamp: new Date(2026, 11, 4, 9, 5, 7).toISOString() });
  const second = entry({
    id: "2",
    timestamp: new Date(2026, 11, 4, 18, 0, 0).toISOString(),
    app: null,
  });
  const third = entry({ id: "3", timestamp: new Date(2026, 11, 5, 8, 0, 0).toISOString() });
  const days = groupByDay([first, second, third]);
  assert.deepEqual([...days.keys()], ["2026-12-04", "2026-12-05"]);
  assert.equal(dayKey(new Date(2026, 0, 9)), "2026-01-09");

  const md = renderDay("2026-12-04", days.get("2026-12-04")!, "raw");
  assert.equal(
    md,
    [
      "# Wispr Flow dictation — 2026-12-04",
      "",
      "## 09:05:07 · Code",
      "",
      "hello there world",
      "",
      "## 18:00:00",
      "",
      "hello there world",
      "",
    ].join("\n"),
  );
});
