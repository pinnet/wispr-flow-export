// Settings, kept in %APPDATA%\wispr-flow-export\config.json so the command line,
// the scheduled task and the settings page all agree on where things live.

import { TEXT_SOURCES, type TextSource } from "./lib.ts";

export interface Config {
  /** Folder the history is saved to. */
  out: string;
  /** Wispr Flow's database file. */
  db: string;
  /** Which text the Markdown files show. */
  text: TextSource;
}

export type Env = (name: string) => string | undefined;

/** Joins Windows path parts with a single backslash. */
export function joinPath(...parts: string[]): string {
  return parts
    .map((p, i) => (i === 0 ? p.replace(/[\\/]+$/, "") : p.replace(/^[\\/]+|[\\/]+$/g, "")))
    .filter((p) => p !== "")
    .join("\\");
}

export function defaultConfig(env: Env): Config {
  const appData = env("APPDATA");
  const profile = env("USERPROFILE");
  return {
    out: profile ? joinPath(profile, "Documents", "Wispr History") : "wispr-history",
    db: appData ? joinPath(appData, "Wispr Flow", "flow.sqlite") : "",
    text: "best",
  };
}

export function configPath(env: Env): string {
  const appData = env("APPDATA");
  if (!appData) throw new Error("APPDATA is not set, so settings can't be found.");
  return joinPath(appData, "wispr-flow-export", "config.json");
}

/** True for a full Windows path such as C:\Users\me or \\server\share. */
export function isAbsoluteWindowsPath(path: string): boolean {
  return /^[A-Za-z]:[\\/]/.test(path) || /^\\\\[^\\]+\\[^\\]+/.test(path);
}

/** Tidies a path typed or pasted by a person: trims spaces and surrounding quotes. */
export function tidyPath(path: string): string {
  return path.trim().replace(/^"(.*)"$/, "$1").trim();
}

export class SettingsError extends Error {
  readonly field: keyof Config;
  constructor(field: keyof Config, message: string) {
    super(message);
    this.name = "SettingsError";
    this.field = field;
  }
}

/** Checks settings from a person (the settings page or config file) and fills
 * any gaps from `base`. Throws SettingsError naming the field at fault. */
export function validateConfig(input: unknown, base: Config): Config {
  if (input === null || typeof input !== "object" || Array.isArray(input)) {
    throw new SettingsError("out", "Settings must be a JSON object.");
  }
  const raw = input as Record<string, unknown>;
  const result: Config = { ...base };

  for (const field of ["out", "db"] as const) {
    if (raw[field] === undefined) continue;
    if (typeof raw[field] !== "string") {
      throw new SettingsError(field, "This must be a folder or file path.");
    }
    const path = tidyPath(raw[field] as string);
    if (path === "") throw new SettingsError(field, "This can't be empty.");
    if (!isAbsoluteWindowsPath(path)) {
      throw new SettingsError(
        field,
        "Use a full path that starts with a drive letter, like C:\\Users\\you\\Documents.",
      );
    }
    result[field] = path;
  }

  if (raw.text !== undefined) {
    if (!TEXT_SOURCES.includes(raw.text as TextSource)) {
      throw new SettingsError("text", `Choose one of: ${TEXT_SOURCES.join(", ")}.`);
    }
    result.text = raw.text as TextSource;
  }
  return result;
}

/** Loads saved settings over the defaults. A missing file just means defaults. */
export async function loadConfig(env: Env): Promise<Config> {
  const defaults = defaultConfig(env);
  let text: string;
  try {
    text = await Deno.readTextFile(configPath(env));
  } catch (e) {
    if (e instanceof Deno.errors.NotFound) return defaults;
    throw e;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error(`Settings file ${configPath(env)} isn't valid JSON. Fix or delete it.`);
  }
  return validateConfig(parsed, defaults);
}

export async function saveConfig(config: Config, env: Env): Promise<void> {
  const path = configPath(env);
  await Deno.mkdir(path.slice(0, path.lastIndexOf("\\")), { recursive: true });
  await Deno.writeTextFile(path, JSON.stringify(config, null, 2) + "\n");
}
