import assert from "node:assert/strict";
import { parseArgs } from "./main.ts";

Deno.test("parseArgs reads commands and options", () => {
  assert.equal(parseArgs([]).command, "export");
  assert.equal(parseArgs(["ui"]).command, "ui");
  assert.equal(parseArgs(["ui", "--no-open"]).open, false);
  assert.equal(parseArgs(["--version"]).command, "version");
  assert.deepEqual(parseArgs(["--out", "D:\\x", "--text=raw"]).overrides, {
    out: "D:\\x",
    text: "raw",
  });
  assert.equal(parseArgs(["--dry-run", "--quiet"]).dryRun, true);
});

Deno.test("parseArgs rejects mistakes clearly", () => {
  assert.throws(() => parseArgs(["--nope"]), /Unknown option/);
  assert.throws(() => parseArgs(["--out"]), /needs a value/);
  assert.throws(() => parseArgs(["--text", "loud"]), /must be one of/);
  assert.throws(() => parseArgs(["--quiet", "ui"]), /must come first/);
});
