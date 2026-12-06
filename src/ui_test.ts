import assert from "node:assert/strict";
import type { Config } from "./config.ts";
import type { ExportResult } from "./export.ts";
import type { Entry } from "./lib.ts";
import { createHandler, type UiDeps } from "./ui.ts";

const TOKEN = "a".repeat(48);
const HOST = "127.0.0.1:5000";

function entry(id: string, local: Date, text: string, app: string | null = "Code"): Entry {
  return {
    id,
    timestamp: local.toISOString(),
    app,
    url: null,
    status: "formatted",
    words: 1,
    raw: text.toLowerCase(),
    formatted: text,
    edited: null,
    pasted: text,
  };
}

function setup() {
  let config: Config = { out: "C:\\out", db: "C:\\db.sqlite", text: "best" };
  const archive = [
    entry("1", new Date(2026, 11, 3, 9, 15), "Buy milk."),
    entry("2", new Date(2026, 11, 4, 10, 0), "Email the Cloudflare <b>token</b>."),
    entry("3", new Date(2026, 11, 4, 11, 30), "Milk again.", null),
  ];
  const calls = { saved: [] as Config[], exported: 0, opened: [] as string[] };
  const deps: UiDeps = {
    token: TOKEN,
    allowedHosts: [HOST],
    version: "9.9.9",
    defaults: { out: "C:\\default", db: "C:\\db.sqlite", text: "best" },
    getConfig: () => Promise.resolve(config),
    saveConfig: (c) => {
      config = c;
      calls.saved.push(c);
      return Promise.resolve();
    },
    pathExists: (p) => Promise.resolve(p === "C:\\out" || p === "C:\\db.sqlite"),
    runExport: (c): Promise<ExportResult> => {
      calls.exported++;
      return Promise.resolve({
        read: 3,
        added: 1,
        updated: 0,
        total: 3,
        daysWritten: 1,
        out: c.out,
        dryRun: false,
      });
    },
    loadArchive: () => Promise.resolve(archive),
    openFolder: (p) => {
      calls.opened.push(p);
      return Promise.resolve();
    },
  };
  return { handler: createHandler(deps), calls };
}

const cookie = { cookie: `wfe_session=${TOKEN}`, host: HOST };
const req = (path: string, init: RequestInit = {}) =>
  new Request(`http://${HOST}${path}`, {
    ...init,
    headers: { ...cookie, ...(init.headers as Record<string, string> ?? {}) },
  });
const post = (path: string, body: unknown, headers: Record<string, string> = { "x-wfe": "1" }) =>
  req(path, { method: "POST", body: JSON.stringify(body), headers });

Deno.test("the token link sets a session cookie and drops the token from the address", async () => {
  const { handler } = setup();
  const res = await handler(
    new Request(`http://${HOST}/?token=${TOKEN}`, { headers: { host: HOST } }),
  );
  assert.equal(res.status, 303);
  assert.equal(res.headers.get("location"), "/");
  assert.match(res.headers.get("set-cookie")!, /HttpOnly; SameSite=Strict/);

  const bad = await handler(new Request(`http://${HOST}/?token=nope`, { headers: { host: HOST } }));
  assert.equal(bad.status, 403);
});

Deno.test("requests without the session, or from another host, are refused", async () => {
  const { handler } = setup();
  const noCookie = await handler(
    new Request(`http://${HOST}/api/state`, { headers: { host: HOST } }),
  );
  assert.equal(noCookie.status, 403);
  const wrongCookie = await handler(
    new Request(`http://${HOST}/api/state`, { headers: { host: HOST, cookie: "wfe_session=x" } }),
  );
  assert.equal(wrongCookie.status, 403);
  const rebinding = await handler(
    new Request(`http://evil.example/api/state`, { headers: { ...cookie, host: "evil.example" } }),
  );
  assert.equal(rebinding.status, 403);
});

Deno.test("the page is served with a strict content security policy", async () => {
  const { handler } = setup();
  const res = await handler(req("/"));
  assert.equal(res.status, 200);
  const csp = res.headers.get("content-security-policy")!;
  const nonce = /script-src 'nonce-([a-f0-9]+)'/.exec(csp)![1];
  const html = await res.text();
  assert.ok(html.includes(`<script nonce="${nonce}">`));
  assert.ok(html.includes('lang="en-GB"'));
  assert.ok(html.includes("v9.9.9"));
});

Deno.test("state reports settings, folder checks and what's saved", async () => {
  const { handler } = setup();
  const body = await (await handler(req("/api/state"))).json();
  assert.equal(body.config.out, "C:\\out");
  assert.deepEqual(body.status, {
    dbFound: true,
    outExists: true,
    saved: 3,
    days: 2,
    firstDay: "2026-12-03",
    lastDay: "2026-12-04",
  });
});

Deno.test("days are listed newest first and a day returns its dictations", async () => {
  const { handler } = setup();
  const { days } = await (await handler(req("/api/days"))).json();
  assert.deepEqual(days, [{ day: "2026-12-04", count: 2 }, { day: "2026-12-03", count: 1 }]);

  const day = await (await handler(req("/api/day?d=2026-12-04"))).json();
  assert.deepEqual(day.entries, [
    { time: "10:00", app: "Code", text: "Email the Cloudflare <b>token</b>." },
    { time: "11:30", app: null, text: "Milk again." },
  ]);
  assert.equal((await handler(req("/api/day?d=../../etc"))).status, 400);
});

Deno.test("search is case-insensitive, newest first, and needs 2 characters", async () => {
  const { handler } = setup();
  const res = await (await handler(req("/api/search?q=MILK"))).json();
  assert.equal(res.total, 2);
  assert.deepEqual(res.results.map((r: { day: string }) => r.day), ["2026-12-04", "2026-12-03"]);
  assert.equal((await handler(req("/api/search?q=m"))).status, 400);
});

Deno.test("POSTs need the custom header, so other sites can't trigger them", async () => {
  const { handler, calls } = setup();
  const res = await handler(post("/api/export", {}, {}));
  assert.equal(res.status, 403);
  assert.equal(calls.exported, 0);
});

Deno.test("saving settings validates them and reports the field at fault", async () => {
  const { handler, calls } = setup();
  const bad = await handler(post("/api/settings", { out: "relative" }));
  assert.equal(bad.status, 400);
  assert.equal((await bad.json()).field, "out");
  assert.equal(calls.saved.length, 0);

  const good = await handler(post("/api/settings", { out: "D:\\Wispr", text: "raw" }));
  assert.equal(good.status, 200);
  assert.deepEqual(calls.saved, [{ out: "D:\\Wispr", db: "C:\\db.sqlite", text: "raw" }]);
  assert.equal((await good.json()).status.outExists, false);
});

Deno.test("export runs and the folder opens only when it exists", async () => {
  const { handler, calls } = setup();
  const res = await (await handler(post("/api/export", {}))).json();
  assert.equal(res.result.added, 1);
  assert.equal(calls.exported, 1);

  assert.equal((await handler(post("/api/open-folder", {}))).status, 200);
  assert.deepEqual(calls.opened, ["C:\\out"]);
  await handler(post("/api/settings", { out: "D:\\missing" }));
  assert.equal((await handler(post("/api/open-folder", {}))).status, 404);
});
