// The settings and history page served by `wispr-flow-export ui`.
// The request handler is pure (web-standard Request in, Response out) so it can be
// tested without a server. It only ever runs on 127.0.0.1, and every request must
// carry the one-time token printed when the page is opened.

import { type Config, SettingsError, validateConfig } from "./config.ts";
import type { ExportResult } from "./export.ts";
import { dayKey, type Entry, groupByDay, pickText } from "./lib.ts";
import { renderPage } from "./ui_page.ts";

export interface UiDeps {
  token: string;
  /** Host headers accepted, e.g. "127.0.0.1:52011". Guards against DNS rebinding. */
  allowedHosts: string[];
  version: string;
  defaults: Config;
  getConfig(): Promise<Config>;
  saveConfig(config: Config): Promise<void>;
  pathExists(path: string): Promise<boolean>;
  runExport(config: Config): Promise<ExportResult>;
  loadArchive(out: string): Promise<Entry[]>;
  openFolder(path: string): Promise<void>;
}

const COOKIE = "wfe_session";
const MAX_SEARCH_RESULTS = 100;

function securityHeaders(extra: Record<string, string> = {}): Headers {
  return new Headers({
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cross-Origin-Resource-Policy": "same-origin",
    ...extra,
  });
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: securityHeaders({ "Content-Type": "application/json; charset=utf-8" }),
  });
}

function errorJson(message: string, status: number, field?: string): Response {
  return json(field ? { error: message, field } : { error: message }, status);
}

function plainPage(title: string, message: string, status: number): Response {
  const esc = (s: string) =>
    s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
  return new Response(
    `<!doctype html><html lang="en-GB"><meta charset="utf-8"><title>${esc(title)}</title>` +
      `<main><h1>${esc(title)}</h1><p>${esc(message)}</p></main></html>`,
    {
      status,
      headers: securityHeaders({
        "Content-Type": "text/html; charset=utf-8",
        "Content-Security-Policy": "default-src 'none'",
      }),
    },
  );
}

function readCookie(req: Request, name: string): string | null {
  for (const part of (req.headers.get("cookie") ?? "").split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return v.join("=");
  }
  return null;
}

function sameToken(a: string | null, b: string): boolean {
  if (a === null || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function timeOf(entry: Entry): string {
  const d = new Date(entry.timestamp);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function createHandler(deps: UiDeps): (req: Request) => Promise<Response> {
  async function state() {
    const config = await deps.getConfig();
    const [dbFound, outExists, archive] = await Promise.all([
      config.db ? deps.pathExists(config.db) : Promise.resolve(false),
      deps.pathExists(config.out),
      deps.loadArchive(config.out).catch(() => [] as Entry[]),
    ]);
    const days = [...groupByDay(archive).keys()];
    return {
      version: deps.version,
      config,
      defaults: deps.defaults,
      status: {
        dbFound,
        outExists,
        saved: archive.length,
        days: days.length,
        firstDay: days[0] ?? null,
        lastDay: days.at(-1) ?? null,
      },
    };
  }

  async function routeApi(req: Request, url: URL): Promise<Response> {
    const { pathname } = url;

    if (req.method === "GET") {
      if (pathname === "/api/state") return json(await state());

      const config = await deps.getConfig();
      if (pathname === "/api/days") {
        const days = [...groupByDay(await deps.loadArchive(config.out))]
          .map(([day, entries]) => ({ day, count: entries.length }))
          .reverse();
        return json({ days });
      }
      if (pathname === "/api/day") {
        const day = url.searchParams.get("d") ?? "";
        if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) {
          return errorJson("Day must look like 2026-12-04.", 400);
        }
        const entries = groupByDay(await deps.loadArchive(config.out)).get(day) ?? [];
        return json({
          day,
          entries: entries.map((e) => ({
            time: timeOf(e),
            app: e.app,
            text: pickText(e, config.text) ?? "",
          })),
        });
      }
      if (pathname === "/api/search") {
        const query = (url.searchParams.get("q") ?? "").trim();
        if (query.length < 2) return errorJson("Type at least 2 characters to search.", 400);
        const needle = query.toLocaleLowerCase();
        const matches = (await deps.loadArchive(config.out))
          .map((e) => ({ e, text: pickText(e, config.text) ?? "" }))
          .filter(({ text }) => text.toLocaleLowerCase().includes(needle))
          .reverse();
        return json({
          query,
          total: matches.length,
          results: matches.slice(0, MAX_SEARCH_RESULTS).map(({ e, text }) => ({
            day: dayKey(new Date(e.timestamp)),
            time: timeOf(e),
            app: e.app,
            text,
          })),
        });
      }
      return errorJson("Not found.", 404);
    }

    if (req.method === "POST") {
      // Custom header: a cross-site form or image can't send it, so this blocks CSRF.
      if (req.headers.get("x-wfe") !== "1") return errorJson("Missing request header.", 403);

      if (pathname === "/api/settings") {
        let body: unknown;
        try {
          body = await req.json();
        } catch {
          return errorJson("Settings must be sent as JSON.", 400);
        }
        try {
          const next = validateConfig(body, await deps.getConfig());
          await deps.saveConfig(next);
          return json(await state());
        } catch (e) {
          if (e instanceof SettingsError) return errorJson(e.message, 400, e.field);
          throw e;
        }
      }
      if (pathname === "/api/export") {
        try {
          const result = await deps.runExport(await deps.getConfig());
          return json({ result, state: await state() });
        } catch (e) {
          return errorJson(e instanceof Error ? e.message : String(e), 500);
        }
      }
      if (pathname === "/api/open-folder") {
        const { out } = await deps.getConfig();
        if (!(await deps.pathExists(out))) {
          return errorJson("The history folder doesn't exist yet. Save your history first.", 404);
        }
        await deps.openFolder(out);
        return json({ opened: out });
      }
      return errorJson("Not found.", 404);
    }

    return errorJson("Method not allowed.", 405);
  }

  return async (req: Request): Promise<Response> => {
    const url = new URL(req.url);
    const host = req.headers.get("host") ?? url.host;
    if (!deps.allowedHosts.includes(host)) {
      return plainPage("Not allowed", "This page only works on your own PC.", 403);
    }

    // First visit: swap the token in the address for a session cookie, then drop it
    // from the address so it doesn't sit in browser history.
    const urlToken = url.searchParams.get("token");
    if (url.pathname === "/" && urlToken !== null) {
      if (!sameToken(urlToken, deps.token)) {
        return plainPage("Link expired", "Run wispr-flow-export ui again to get a new link.", 403);
      }
      return new Response(null, {
        status: 303,
        headers: securityHeaders({
          Location: "/",
          "Set-Cookie": `${COOKIE}=${deps.token}; HttpOnly; SameSite=Strict; Path=/`,
        }),
      });
    }

    if (!sameToken(readCookie(req, COOKIE), deps.token)) {
      return url.pathname.startsWith("/api/")
        ? errorJson("Not signed in. Reopen the page from wispr-flow-export ui.", 403)
        : plainPage("Link expired", "Run wispr-flow-export ui again to get a new link.", 403);
    }

    try {
      if (url.pathname.startsWith("/api/")) return await routeApi(req, url);
      if (url.pathname === "/" && req.method === "GET") {
        const nonce = crypto.randomUUID().replaceAll("-", "");
        return new Response(renderPage(nonce, deps.version), {
          headers: securityHeaders({
            "Content-Type": "text/html; charset=utf-8",
            "Content-Security-Policy": `default-src 'none'; script-src 'nonce-${nonce}'; ` +
              `style-src 'nonce-${nonce}'; connect-src 'self'; base-uri 'none'; ` +
              `form-action 'none'; frame-ancestors 'none'`,
          }),
        });
      }
      return plainPage("Not found", "There's nothing at this address.", 404);
    } catch (e) {
      return errorJson(e instanceof Error ? e.message : String(e), 500);
    }
  };
}
