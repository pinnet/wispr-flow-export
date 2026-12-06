// Core logic for wispr-flow-export. Pure functions only (no file or process I/O),
// so it can be tested without touching a real Wispr Flow database.

import type { DatabaseSync } from "node:sqlite";

/** One dictation, as kept in the archive. All text variants are kept so the
 * rendering choice can change later without re-reading Wispr Flow. */
export interface Entry {
  id: string;
  /** ISO 8601, UTC. */
  timestamp: string;
  app: string | null;
  url: string | null;
  status: string | null;
  words: number | null;
  raw: string | null;
  formatted: string | null;
  edited: string | null;
  pasted: string | null;
}

export type TextSource = "best" | "formatted" | "raw" | "edited" | "pasted";
export const TEXT_SOURCES: readonly TextSource[] = [
  "best",
  "formatted",
  "raw",
  "edited",
  "pasted",
];

/** Statuses for dictations that never produced usable text. */
const SKIPPED_STATUSES = new Set(["dismissed", "empty", "no_audio"]);

/** Parses Wispr Flow's timestamp format, e.g. "2026-12-04 12:05:10.566 +00:00". */
export function parseWisprTimestamp(value: string): Date {
  const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2}(?:\.\d+)?)\s*(Z|[+-]\d{2}:?\d{2})?$/
    .exec(value.trim());
  const date = m ? new Date(`${m[1]}T${m[2]}${m[3] ?? "Z"}`) : new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`Unrecognised timestamp: ${value}`);
  }
  return date;
}

function clean(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

/** Reads every usable dictation from an open Wispr Flow database.
 * Only text columns are selected; the audio and screenshot blobs are never loaded. */
export function readHistory(db: DatabaseSync): Entry[] {
  const rows = db.prepare(
    `SELECT transcriptEntityId AS id, timestamp, app, url, status, numWords,
            asrText, formattedText, editedText, pastedText
       FROM History
      ORDER BY timestamp`,
  ).all() as Record<string, unknown>[];

  const entries: Entry[] = [];
  for (const row of rows) {
    if (typeof row.status === "string" && SKIPPED_STATUSES.has(row.status)) continue;
    if (typeof row.timestamp !== "string" || typeof row.id !== "string") continue;
    const entry: Entry = {
      id: row.id,
      timestamp: parseWisprTimestamp(row.timestamp).toISOString(),
      app: clean(row.app),
      url: clean(row.url),
      status: clean(row.status),
      words: typeof row.numWords === "number" ? row.numWords : null,
      raw: clean(row.asrText),
      formatted: clean(row.formattedText),
      edited: clean(row.editedText),
      pasted: clean(row.pastedText),
    };
    if (pickText(entry, "best") === null) continue;
    entries.push(entry);
  }
  return entries;
}

/** Chooses which version of the text to show. Falls back to the next best
 * version when the chosen one is missing. */
export function pickText(entry: Entry, source: TextSource): string | null {
  const best = entry.formatted ?? entry.raw ?? entry.pasted;
  switch (source) {
    case "formatted":
      return entry.formatted ?? entry.raw;
    case "raw":
      return entry.raw ?? entry.formatted;
    case "edited":
      return entry.edited ?? best;
    case "pasted":
      return entry.pasted ?? best;
    default:
      return best;
  }
}

export interface MergeResult {
  archive: Entry[];
  added: number;
  updated: number;
}

/** Merges fresh entries into the archive. Entries are never removed, so
 * dictations deleted in Wispr Flow (or lost on sign-out) stay in the archive. */
export function mergeArchive(existing: Entry[], fresh: Entry[]): MergeResult {
  const byId = new Map(existing.map((e) => [e.id, e]));
  let added = 0;
  let updated = 0;
  for (const entry of fresh) {
    const old = byId.get(entry.id);
    if (!old) added++;
    else if (JSON.stringify(old) !== JSON.stringify(entry)) updated++;
    else continue;
    byId.set(entry.id, entry);
  }
  const archive = [...byId.values()].sort((a, b) =>
    a.timestamp < b.timestamp ? -1 : a.timestamp > b.timestamp ? 1 : a.id < b.id ? -1 : 1
  );
  return { archive, added, updated };
}

/** The archive is JSON Lines: one entry per line, oldest first. */
export function parseArchive(text: string): Entry[] {
  return text.split(/\r?\n/).filter((line) => line.trim() !== "").map((line, i) => {
    try {
      return JSON.parse(line) as Entry;
    } catch {
      throw new Error(`Archive line ${i + 1} is not valid JSON`);
    }
  });
}

export function serializeArchive(archive: Entry[]): string {
  return archive.map((e) => JSON.stringify(e)).join("\n") + (archive.length ? "\n" : "");
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Local calendar day, e.g. "2026-12-04". */
export function dayKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Groups entries by local day, keeping time order. */
export function groupByDay(archive: Entry[]): Map<string, Entry[]> {
  const days = new Map<string, Entry[]>();
  for (const entry of archive) {
    const key = dayKey(new Date(entry.timestamp));
    const list = days.get(key);
    if (list) list.push(entry);
    else days.set(key, [entry]);
  }
  return days;
}

/** Renders one day's dictations as Markdown. */
export function renderDay(day: string, entries: Entry[], source: TextSource): string {
  const lines = [`# Wispr Flow dictation — ${day}`, ""];
  for (const entry of entries) {
    const text = pickText(entry, source);
    if (text === null) continue;
    const d = new Date(entry.timestamp);
    const time = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
    lines.push(`## ${time}${entry.app ? ` · ${entry.app}` : ""}`, "", text, "");
  }
  return lines.join("\n");
}
