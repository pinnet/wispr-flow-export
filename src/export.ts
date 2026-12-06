// Saving history to disk: shared by the command line and the settings page.

import { DatabaseSync } from "node:sqlite";
import { type Config, joinPath } from "./config.ts";
import {
  type Entry,
  groupByDay,
  mergeArchive,
  parseArchive,
  readHistory,
  renderDay,
  serializeArchive,
} from "./lib.ts";

export const ARCHIVE_FILE = "wispr-archive.jsonl";

export interface ExportResult {
  read: number;
  added: number;
  updated: number;
  total: number;
  daysWritten: number;
  out: string;
  dryRun: boolean;
}

export async function exists(path: string): Promise<boolean> {
  try {
    await Deno.stat(path);
    return true;
  } catch (e) {
    if (e instanceof Deno.errors.NotFound) return false;
    throw e;
  }
}

async function readTextOrNull(path: string): Promise<string | null> {
  try {
    return await Deno.readTextFile(path);
  } catch (e) {
    if (e instanceof Deno.errors.NotFound) return null;
    throw e;
  }
}

/** Writes only when the content differs, so file dates and backups stay quiet. */
async function writeIfChanged(path: string, content: string, dryRun: boolean) {
  if ((await readTextOrNull(path)) === content) return false;
  if (!dryRun) await Deno.writeTextFile(path, content);
  return true;
}

/** Loads the saved archive from the history folder (empty if there isn't one yet). */
export async function loadArchive(out: string): Promise<Entry[]> {
  const text = await readTextOrNull(joinPath(out, ARCHIVE_FILE));
  return text === null ? [] : parseArchive(text);
}

/** Reads Wispr Flow's history and adds it to the archive and day files. */
export async function exportHistory(config: Config, dryRun = false): Promise<ExportResult> {
  if (!config.db || !(await exists(config.db))) {
    throw new Error(
      `Wispr Flow's database wasn't found at ${config.db || "(not set)"}. ` +
        "Is Wispr Flow installed, with history turned on?",
    );
  }

  const db = new DatabaseSync(config.db, { readOnly: true });
  let fresh: Entry[];
  try {
    fresh = readHistory(db);
  } finally {
    db.close();
  }

  const out = config.out;
  const { archive, added, updated } = mergeArchive(await loadArchive(out), fresh);

  if (!dryRun) await Deno.mkdir(out, { recursive: true });
  await writeIfChanged(joinPath(out, ARCHIVE_FILE), serializeArchive(archive), dryRun);

  let daysWritten = 0;
  for (const [day, entries] of groupByDay(archive)) {
    const dir = joinPath(out, day.slice(0, 4));
    if (!dryRun) await Deno.mkdir(dir, { recursive: true });
    const file = joinPath(dir, `${day}.md`);
    if (await writeIfChanged(file, renderDay(day, entries, config.text), dryRun)) daysWritten++;
  }

  return { read: fresh.length, added, updated, total: archive.length, daysWritten, out, dryRun };
}

export function describeResult(r: ExportResult): string {
  const n = (x: number) => x.toLocaleString("en-GB");
  return `${r.dryRun ? "[dry run] " : ""}Read ${n(r.read)} dictations from Wispr Flow: ` +
    `${n(r.added)} new, ${n(r.updated)} updated. Archive holds ${n(r.total)}; ` +
    `${n(r.daysWritten)} day file(s) ${r.dryRun ? "would be " : ""}written to ${r.out}`;
}
