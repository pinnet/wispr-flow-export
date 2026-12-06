import assert from "node:assert/strict";
import {
  type Config,
  configPath,
  defaultConfig,
  isAbsoluteWindowsPath,
  joinPath,
  SettingsError,
  tidyPath,
  validateConfig,
} from "./config.ts";

const env = (vars: Record<string, string>) => (name: string) => vars[name];
const base: Config = {
  out: "C:\\Users\\me\\Documents\\Wispr History",
  db: "C:\\Users\\me\\AppData\\Roaming\\Wispr Flow\\flow.sqlite",
  text: "best",
};

Deno.test("joinPath makes clean Windows paths", () => {
  assert.equal(
    joinPath("C:\\Users\\me\\", "\\Documents", "Wispr History\\"),
    "C:\\Users\\me\\Documents\\Wispr History",
  );
  assert.equal(joinPath("D:\\", "out"), "D:\\out");
});

Deno.test("defaultConfig uses the Windows profile folders", () => {
  assert.deepEqual(
    defaultConfig(
      env({ APPDATA: "C:\\Users\\me\\AppData\\Roaming", USERPROFILE: "C:\\Users\\me" }),
    ),
    base,
  );
  assert.equal(configPath(env({ APPDATA: "C:\\A" })), "C:\\A\\wispr-flow-export\\config.json");
  assert.throws(() => configPath(env({})), /APPDATA/);
});

Deno.test("isAbsoluteWindowsPath and tidyPath", () => {
  assert.ok(isAbsoluteWindowsPath("C:\\x"));
  assert.ok(isAbsoluteWindowsPath("d:/x"));
  assert.ok(isAbsoluteWindowsPath("\\\\nas\\share\\x"));
  assert.ok(!isAbsoluteWindowsPath("wispr-history"));
  assert.ok(!isAbsoluteWindowsPath("C:relative"));
  assert.equal(tidyPath('  "C:\\My Folder"  '), "C:\\My Folder");
});

Deno.test("validateConfig accepts good settings and fills gaps", () => {
  assert.deepEqual(validateConfig({}, base), base);
  assert.deepEqual(
    validateConfig({ out: ' "D:\\OneDrive\\Wispr" ', text: "raw" }, base),
    { ...base, out: "D:\\OneDrive\\Wispr", text: "raw" },
  );
});

Deno.test("validateConfig names the field at fault", () => {
  const fieldOf = (input: unknown) => {
    try {
      validateConfig(input, base);
    } catch (e) {
      assert.ok(e instanceof SettingsError);
      return e.field;
    }
    throw new Error("expected an error");
  };
  assert.equal(fieldOf({ out: "relative\\folder" }), "out");
  assert.equal(fieldOf({ out: "   " }), "out");
  assert.equal(fieldOf({ db: 42 }), "db");
  assert.equal(fieldOf({ text: "loud" }), "text");
  assert.equal(fieldOf([]), "out");
  assert.equal(fieldOf(null), "out");
});
