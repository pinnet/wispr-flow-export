// wispr-flow-export: copies your Wispr Flow dictation history into a permanent
// archive (JSON Lines) plus one Markdown file per day. Windows only.

import denoJson from "../deno.json" with { type: "json" };
import { type Config, defaultConfig, type Env, loadConfig, saveConfig } from "./config.ts";
import { describeResult, exists, exportHistory, loadArchive } from "./export.ts";
import { TEXT_SOURCES, type TextSource } from "./lib.ts";
import { createHandler } from "./ui.ts";

export const VERSION: string = denoJson.version;

const HELP = `wispr-flow-export ${VERSION}
Saves your Wispr Flow dictation history to Markdown, one file per day.

Usage:
  wispr-flow-export [options]   Save your history now
  wispr-flow-export ui          Open the settings and history page in your browser

Options (these override your saved settings for this run only):
  --out <dir>      Where to save the history
  --db <file>      Wispr Flow's database
  --text <kind>    Text to show: best, formatted, raw, edited, pasted
  --dry-run        Report what would change without writing anything
  --quiet          Only print errors
  --no-open        With ui: print the page's address instead of opening the browser
  -h, --help       Show this help
  -v, --version    Show the version

Settings are kept in %APPDATA%\\wispr-flow-export\\config.json.
Default history folder: Documents\\Wispr History
`;

interface Options {
  command: "export" | "ui" | "help" | "version";
  overrides: Partial<Config>;
  dryRun: boolean;
  quiet: boolean;
  open: boolean;
}

export function parseArgs(args: string[]): Options {
  const opts: Options = {
    command: "export",
    overrides: {},
    dryRun: false,
    quiet: false,
    open: true,
  };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    const eq = arg.startsWith("--") ? arg.indexOf("=") : -1;
    const [flag, inline] = eq > 0 ? [arg.slice(0, eq), arg.slice(eq + 1)] : [arg, undefined];
    const value = () => {
      const v = inline ?? args[++i];
      if (v === undefined || v === "") throw new Error(`${flag} needs a value`);
      return v;
    };
    switch (flag) {
      case "ui":
      case "export":
        if (i !== 0) throw new Error(`"${flag}" must come first`);
        opts.command = flag;
        break;
      case "-h":
      case "--help":
        opts.command = "help";
        return opts;
      case "-v":
      case "--version":
        opts.command = "version";
        return opts;
      case "--out":
        opts.overrides.out = value();
        break;
      case "--db":
        opts.overrides.db = value();
        break;
      case "--text": {
        const v = value();
        if (!TEXT_SOURCES.includes(v as TextSource)) {
          throw new Error(`--text must be one of: ${TEXT_SOURCES.join(", ")}`);
        }
        opts.overrides.text = v as TextSource;
        break;
      }
      case "--dry-run":
        opts.dryRun = true;
        break;
      case "--quiet":
        opts.quiet = true;
        break;
      case "--no-open":
        opts.open = false;
        break;
      default:
        throw new Error(`Unknown option: ${arg} (try --help)`);
    }
  }
  return opts;
}

const env: Env = (name) => Deno.env.get(name);

async function openInWindows(target: string) {
  // explorer.exe opens folders in File Explorer and web addresses in the default browser.
  await new Deno.Command("explorer.exe", { args: [target] }).spawn().status;
}

async function runUi(open: boolean) {
  const token = Array.from(crypto.getRandomValues(new Uint8Array(24)))
    .map((b) => b.toString(16).padStart(2, "0")).join("");
  const deps = {
    token,
    allowedHosts: [] as string[],
    version: VERSION,
    defaults: defaultConfig(env),
    getConfig: () => loadConfig(env),
    saveConfig: (c: Config) => saveConfig(c, env),
    pathExists: exists,
    runExport: (c: Config) => exportHistory(c),
    loadArchive,
    openFolder: openInWindows,
  };
  const handler = createHandler(deps);
  const server = Deno.serve(
    { hostname: "127.0.0.1", port: 0, onListen: () => {} },
    (req) => handler(req),
  );
  const { port } = server.addr;
  deps.allowedHosts.push(`127.0.0.1:${port}`, `localhost:${port}`);
  const url = `http://127.0.0.1:${port}/?token=${token}`;

  console.log("Wispr Flow export settings page is running on this PC only.");
  if (open) {
    console.log("Opening it in your browser. If it doesn't appear, open this address:");
  } else {
    console.log("Open this address in your browser:");
  }
  console.log(`  ${url}`);
  console.log("Close this window or press Ctrl+C to stop.");
  if (open) await openInWindows(url);
  await server.finished;
}

async function runExport(opts: Options) {
  const config = { ...(await loadConfig(env)), ...opts.overrides };
  const result = await exportHistory(config, opts.dryRun);
  if (!opts.quiet) console.log(describeResult(result));
}

if (import.meta.main) {
  try {
    if (Deno.build.os !== "windows") {
      throw new Error("wispr-flow-export only supports Windows.");
    }
    const opts = parseArgs(Deno.args);
    if (opts.command === "help") console.log(HELP);
    else if (opts.command === "version") console.log(VERSION);
    else if (opts.command === "ui") await runUi(opts.open);
    else await runExport(opts);
  } catch (e) {
    console.error(`Error: ${e instanceof Error ? e.message : e}`);
    Deno.exit(1);
  }
}
