// wispr-flow-export: copies your Wispr Flow dictation history into a permanent
// archive (JSON Lines) plus one Markdown file per day. Windows only.

import { DatabaseSync } from "node:sqlite";
import {
  type Entry,
  groupByDay,
  mergeArchive,
  parseArchive,
  readHistory,
  renderDay,
  serializeArchive,
  TEXT_SOURCES,
  type TextSource,
} from "./lib.ts";

export const VERSION = "1.0.0";
const ARCHIVE_FILE = "wispr-archive.jsonl";

const HELP = `wispr-flow-export ${VERSION}
Saves your Wispr Flow dictation history to Markdown, one file per day.

Usage: wispr-flow-export [options]

Options:
  --out <dir>      Where to save the history (default: .\\wispr-history)
  --db <file>      Wispr Flow database (default: %APPDATA%\\Wispr Flow\\flow.sqlite)
  --text <kind>    Text to show: best, formatted, raw, edited, pasted (default: best)
  --dry-run        Report what would change without writing anything
  --quiet          Only print errors
  -h, --help       Show this help
  -v, --version    Show the version
`;

interface Options {
  out: string;
  db: string | null;
  text: TextSource;
  dryRun: boolean;
  quiet: boolean;
}

function parseArgs(args: string[]): Options | "help" | "version" {
  const opts: Options = {
    out: "wispr-history",
    db: null,
    text: "best",
    dryRun: false,
    quiet: false,
  };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    const [flag, inline] = arg.startsWith("--") && arg.includes("=")
      ? [arg.slice(0, arg.indexOf("=")), arg.slice(arg.indexOf("=") + 1)]
      : [arg, undefined];
    const value = () => {
      const v = inline ?? args[++i];
      if (v === undefined || v === "") throw new Error(`${flag} needs a value`);
      return v;
    };
    switch (flag) {
      case "-h":
      case "--help":
        return "help";
      case "-v":
      case "--version":
        return "version";
      case "--out":
        opts.out = value();
        break;
      case "--db":
        opts.db = value();
        break;
      case "--text": {
        const v = value();
        if (!TEXT_SOURCES.includes(v as TextSource)) {
          throw new Error(`--text must be one of: ${TEXT_SOURCES.join(", ")}`);
        }
        opts.text = v as TextSource;
        break;
      }
      case "--dry-run":
        opts.dryRun = true;
        break;
      case "--quiet":
        opts.quiet = true;
        break;
      default:
        throw new Error(`Unknown option: ${arg} (try --help)`);
    }
  }
  return opts;
}

function defaultDbPath(): string {
  const appData = Deno.env.get("APPDATA");
  if (!appData) throw new Error("APPDATA is not set; pass --db <file>");
  return `${appData}\\Wispr Flow\\flow.sqlite`;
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

async function run(opts: Options) {
  const log = opts.quiet ? () => {} : console.log;
  const dbPath = opts.db ?? defaultDbPath();

  try {
    await Deno.stat(dbPath);
  } catch {
    throw new Error(
      `Wispr Flow database not found at ${dbPath}. Is Wispr Flow installed, with history turned on?`,
    );
  }

  const db = new DatabaseSync(dbPath, { readOnly: true });
  let fresh: Entry[];
  try {
    fresh = readHistory(db);
  } finally {
    db.close();
  }

  const out = opts.out.replace(/[\\/]+$/, "");
  const archivePath = `${out}\\${ARCHIVE_FILE}`;
  const existingText = await readTextOrNull(archivePath);
  const existing = existingText === null ? [] : parseArchive(existingText);
  const { archive, added, updated } = mergeArchive(existing, fresh);

  if (!opts.dryRun) await Deno.mkdir(out, { recursive: true });
  await writeIfChanged(archivePath, serializeArchive(archive), opts.dryRun);

  let daysWritten = 0;
  for (const [day, entries] of groupByDay(archive)) {
    const dir = `${out}\\${day.slice(0, 4)}`;
    if (!opts.dryRun) await Deno.mkdir(dir, { recursive: true });
    if (
      await writeIfChanged(`${dir}\\${day}.md`, renderDay(day, entries, opts.text), opts.dryRun)
    ) {
      daysWritten++;
    }
  }

  const n = (x: number) => x.toLocaleString("en-GB");
  log(
    `${opts.dryRun ? "[dry run] " : ""}Read ${n(fresh.length)} dictations from Wispr Flow: ` +
      `${n(added)} new, ${n(updated)} updated. Archive holds ${n(archive.length)}; ` +
      `${n(daysWritten)} day file(s) ${opts.dryRun ? "would be " : ""}written to ${out}`,
  );
}

if (import.meta.main) {
  try {
    if (Deno.build.os !== "windows") {
      throw new Error("wispr-flow-export only supports Windows.");
    }
    const parsed = parseArgs(Deno.args);
    if (parsed === "help") console.log(HELP);
    else if (parsed === "version") console.log(VERSION);
    else await run(parsed);
  } catch (e) {
    console.error(`Error: ${e instanceof Error ? e.message : e}`);
    Deno.exit(1);
  }
}
