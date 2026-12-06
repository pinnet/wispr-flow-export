// The settings and history page. Plain HTML, CSS and JavaScript with no outside
// files, written to WCAG 2.2 AA: landmarks, labelled controls, visible focus,
// announced status messages, keyboard-only use, and light/dark high contrast.
// Dictation text is only ever inserted with textContent, never as HTML.

export function renderPage(nonce: string, version: string): string {
  return `<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>Wispr Flow export</title>
<style nonce="${nonce}">${CSS}</style>
</head>
<body>
<a class="skip-link" href="#main">Skip to main content</a>
<header class="site-header">
  <div class="wrap">
    <p class="app-name">Wispr Flow export <span class="version">v${version}</span></p>
    <nav aria-label="Page sections">
      <ul>
        <li><a href="#settings">Settings</a></li>
        <li><a href="#save">Save now</a></li>
        <li><a href="#history">Your history</a></li>
      </ul>
    </nav>
  </div>
</header>

<main id="main" tabindex="-1" class="wrap">
  <h1>Your Wispr Flow history</h1>
  <p class="lead">Choose where your dictation is saved, save it now, and read back anything you've said.
  This page only runs on your own PC.</p>
  <div id="announcer" class="visually-hidden" role="status" aria-live="polite" aria-atomic="true"></div>

  <section id="settings" aria-labelledby="settings-heading" class="card">
    <h2 id="settings-heading">Settings</h2>
    <form id="settings-form" novalidate>
      <div class="field">
        <label for="out">History folder</label>
        <p id="out-help" class="help">Where your day files and archive are saved. Use a full path,
        for example C:\\Users\\you\\OneDrive\\Wispr History. It's created if it doesn't exist.</p>
        <input id="out" name="out" type="text" autocomplete="off" spellcheck="false"
          aria-describedby="out-help out-status out-error">
        <p id="out-status" class="path-status"></p>
        <p id="out-error" class="field-error" hidden></p>
      </div>

      <div class="field">
        <label for="db">Wispr Flow database</label>
        <p id="db-help" class="help">You won't normally need to change this. Wispr Flow keeps it in
        your AppData folder.</p>
        <input id="db" name="db" type="text" autocomplete="off" spellcheck="false"
          aria-describedby="db-help db-status db-error">
        <p id="db-status" class="path-status"></p>
        <p id="db-error" class="field-error" hidden></p>
      </div>

      <fieldset class="field" aria-describedby="text-error">
        <legend>Text to save in the day files</legend>
        <div class="choices">
          ${
    TEXT_CHOICES.map(([value, label, hint]) =>
      `<div class="choice">
            <input type="radio" id="text-${value}" name="text" value="${value}" aria-describedby="text-${value}-hint">
            <label for="text-${value}">${label}</label>
            <p id="text-${value}-hint" class="help">${hint}</p>
          </div>`
    ).join("\n          ")
  }
        </div>
        <p id="text-error" class="field-error" hidden></p>
      </fieldset>

      <div class="actions">
        <button type="submit" class="primary">Save settings</button>
        <button type="button" id="use-defaults">Fill in the defaults</button>
      </div>
      <p id="settings-message" class="message" role="status" aria-live="polite"></p>
    </form>
  </section>

  <section id="save" aria-labelledby="save-heading" class="card">
    <h2 id="save-heading">Save now</h2>
    <p id="save-summary">Loading…</p>
    <div class="actions">
      <button type="button" id="run-export" class="primary">Save my history now</button>
      <button type="button" id="open-folder">Open the history folder</button>
    </div>
    <p id="save-message" class="message" role="status" aria-live="polite"></p>
  </section>

  <section id="history" aria-labelledby="history-heading" class="card">
    <h2 id="history-heading">Your history</h2>

    <form id="search-form" role="search" aria-label="Search your history">
      <label for="query">Search everything you've dictated</label>
      <div class="inline">
        <input id="query" name="q" type="search" minlength="2" autocomplete="off" aria-describedby="query-error">
        <button type="submit">Search</button>
        <button type="button" id="clear-search" hidden>Back to days</button>
      </div>
      <p id="query-error" class="field-error" hidden></p>
    </form>

    <div id="day-controls" class="day-controls">
      <label for="day">Day</label>
      <div class="inline">
        <select id="day"></select>
        <button type="button" id="older">Older day</button>
        <button type="button" id="newer">Newer day</button>
      </div>
    </div>

    <div id="results" class="results"></div>
  </section>
</main>

<footer class="wrap site-footer">
  <p>Unofficial tool, not made by Wispr. Your dictation stays on this PC.
  <a href="https://github.com/pinnet/wispr-flow-export">Project page on GitHub</a></p>
</footer>
<script nonce="${nonce}">${SCRIPT}</script>
</body>
</html>`;
}

const TEXT_CHOICES: [string, string, string][] = [
  ["best", "Best available", "Wispr Flow's tidied-up text, or what it heard if there isn't any."],
  ["formatted", "Formatted", "Wispr Flow's tidied-up text."],
  ["raw", "Exactly what was heard", "Before Wispr Flow tidied it up."],
  ["edited", "My corrections", "Your text after you corrected it, where Wispr Flow saw that."],
  ["pasted", "What was pasted", "What Wispr Flow actually typed into your app."],
];

const CSS = `
:root {
  --bg: #ffffff; --surface: #f4f6f8; --text: #1b1f24; --muted: #4a5360;
  --border: #6b7380; --accent: #0a58b0; --accent-text: #ffffff;
  --error: #b3261e; --ok: #1e6b34; --mark: #ffe58a; --focus: #0a58b0;
}
@media (prefers-color-scheme: dark) {
  :root {
    --bg: #111418; --surface: #1c2128; --text: #eef1f4; --muted: #b8c0ca;
    --border: #8a94a1; --accent: #8cc2ff; --accent-text: #0b1520;
    --error: #ff9a8f; --ok: #8fe0a4; --mark: #6a5200; --focus: #8cc2ff;
  }
}
* { box-sizing: border-box; }
html { font-size: 106.25%; }
@media (prefers-reduced-motion: no-preference) { html { scroll-behavior: smooth; } }
body { margin: 0; background: var(--bg); color: var(--text);
  font-family: "Segoe UI", system-ui, -apple-system, sans-serif; line-height: 1.6; }
.wrap { max-width: 56rem; margin: 0 auto; padding: 0 1.25rem; }
a { color: var(--accent); text-underline-offset: 0.2em; }
:focus-visible { outline: 3px solid var(--focus); outline-offset: 3px; }
.skip-link { position: absolute; left: 1rem; top: -10rem; background: var(--accent);
  color: var(--accent-text); padding: 0.75rem 1rem; z-index: 10; }
.skip-link:focus { top: 1rem; }
.visually-hidden { position: absolute !important; width: 1px; height: 1px; overflow: hidden;
  clip: rect(0 0 0 0); clip-path: inset(50%); white-space: nowrap; }
.site-header { border-bottom: 1px solid var(--border); }
.site-header .wrap { display: flex; flex-wrap: wrap; gap: 0.5rem 2rem; align-items: center;
  justify-content: space-between; padding-block: 0.75rem; }
.app-name { margin: 0; font-weight: 700; }
.version { font-weight: 400; color: var(--muted); }
nav ul { list-style: none; display: flex; flex-wrap: wrap; gap: 0.25rem 1.25rem; margin: 0; padding: 0; }
nav a { display: inline-block; padding: 0.5rem 0; }
h1 { font-size: 2rem; line-height: 1.25; margin: 1.5rem 0 0.5rem; }
h2 { font-size: 1.5rem; margin: 0 0 1rem; }
h3 { font-size: 1.2rem; margin: 1.5rem 0 0.75rem; }
.lead { color: var(--muted); max-width: 46rem; }
.card { background: var(--surface); border: 1px solid var(--border); border-radius: 0.5rem;
  padding: 1.5rem; margin: 1.5rem 0; }
.field { margin: 0 0 1.5rem; border: 0; padding: 0; }
label, legend { font-weight: 600; display: block; }
legend { padding: 0; margin-bottom: 0.25rem; }
.help { margin: 0.25rem 0 0.5rem; color: var(--muted); }
input[type="text"], input[type="search"], select {
  width: 100%; font: inherit; color: var(--text); background: var(--bg);
  border: 2px solid var(--border); border-radius: 0.375rem; padding: 0.55rem 0.75rem; min-height: 2.75rem; }
input[aria-invalid="true"] { border-color: var(--error); }
.choices { display: grid; gap: 0.5rem; }
.choice { display: grid; grid-template-columns: auto 1fr; column-gap: 0.75rem; align-items: start; }
.choice input { width: 1.35rem; height: 1.35rem; margin-top: 0.2rem; accent-color: var(--accent); }
.choice label { font-weight: 600; }
.choice .help { grid-column: 2; margin-top: 0; }
button { font: inherit; font-weight: 600; min-height: 2.75rem; padding: 0.5rem 1.1rem;
  border-radius: 0.375rem; border: 2px solid var(--accent); background: var(--bg); color: var(--accent);
  cursor: pointer; }
button.primary { background: var(--accent); color: var(--accent-text); }
button:disabled { opacity: 0.6; cursor: progress; }
.actions, .inline { display: flex; flex-wrap: wrap; gap: 0.75rem; align-items: center; }
.inline input, .inline select { flex: 1 1 16rem; width: auto; }
.path-status { margin: 0.35rem 0 0; font-size: 0.95rem; }
.path-status.ok { color: var(--ok); }
.path-status.warn { color: var(--error); }
.field-error { color: var(--error); font-weight: 600; margin: 0.35rem 0 0; }
.message { min-height: 1.6em; margin: 1rem 0 0; font-weight: 600; }
.message:empty { min-height: 0; margin: 0; }
.message.error { color: var(--error); }
.day-controls { margin: 1.5rem 0 0; }
.results article { border-top: 1px solid var(--border); padding: 0.75rem 0; }
.results h4 { margin: 0 0 0.25rem; font-size: 1rem; color: var(--muted); }
.results p.text { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
mark { background: var(--mark); color: inherit; padding: 0 0.1em; }
.site-footer { color: var(--muted); padding-block: 1rem 3rem; }
[hidden] { display: none !important; }
`;

const SCRIPT = `
"use strict";
const $ = (id) => document.getElementById(id);
const announcer = $("announcer");
let state = null;
let days = [];

function announce(text) {
  announcer.textContent = "";
  setTimeout(() => { announcer.textContent = text; }, 50);
}

async function api(path, options = {}) {
  const init = { credentials: "same-origin", ...options, headers: { ...(options.headers || {}) } };
  if (init.method === "POST") {
    init.headers["X-WFE"] = "1";
    init.headers["Content-Type"] = "application/json";
  }
  const res = await fetch(path, init);
  const body = await res.json().catch(() => ({ error: "Unexpected response from the app." }));
  if (!res.ok) {
    const err = new Error(body.error || "Something went wrong.");
    err.field = body.field;
    throw err;
  }
  return body;
}

const dayLabel = (iso) => new Date(iso + "T12:00:00").toLocaleDateString("en-GB",
  { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const n = (x) => x.toLocaleString("en-GB");

function setMessage(el, text, isError) {
  el.textContent = text;
  el.classList.toggle("error", Boolean(isError));
}

function clearFieldErrors() {
  for (const f of ["out", "db", "text"]) {
    const err = $(f + "-error");
    err.hidden = true;
    err.textContent = "";
    if (f !== "text") $(f).removeAttribute("aria-invalid");
  }
}

function showFieldError(field, text) {
  const err = $(field + "-error");
  err.textContent = text;
  err.hidden = false;
  const input = field === "text" ? document.querySelector('input[name="text"]') : $(field);
  if (field !== "text") input.setAttribute("aria-invalid", "true");
  input.focus();
}

function fillForm(config) {
  $("out").value = config.out;
  $("db").value = config.db;
  const radio = document.querySelector('input[name="text"][value="' + config.text + '"]');
  if (radio) radio.checked = true;
}

function renderStatus() {
  const s = state.status;
  const out = $("out-status"), db = $("db-status");
  out.textContent = s.outExists ? "This folder exists." : "This folder will be created when you save your history.";
  out.className = "path-status " + (s.outExists ? "ok" : "");
  db.textContent = s.dbFound ? "Found Wispr Flow's database." : "Wispr Flow's database isn't at this path.";
  db.className = "path-status " + (s.dbFound ? "ok" : "warn");
  $("save-summary").textContent = s.saved
    ? "Your history folder holds " + n(s.saved) + " dictations over " + n(s.days) + " days, from " +
      dayLabel(s.firstDay) + " to " + dayLabel(s.lastDay) + "."
    : "Nothing has been saved to this folder yet.";
  $("open-folder").disabled = !s.outExists;
}

async function loadState() {
  state = await api("/api/state");
  fillForm(state.config);
  renderStatus();
}

function el(tag, attrs = {}, text) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text !== undefined) node.textContent = text;
  return node;
}

function textWithMarks(text, query) {
  const p = el("p", { class: "text" });
  if (!query) { p.textContent = text; return p; }
  const lower = text.toLocaleLowerCase(), q = query.toLocaleLowerCase();
  let i = 0;
  while (i < text.length) {
    const at = lower.indexOf(q, i);
    if (at === -1) { p.append(text.slice(i)); break; }
    p.append(text.slice(i, at));
    p.append(el("mark", {}, text.slice(at, at + q.length)));
    i = at + q.length;
  }
  return p;
}

function entryArticle(heading, text, query) {
  const article = el("article");
  article.append(el("h4", {}, heading), textWithMarks(text, query));
  return article;
}

async function showDay(day) {
  const results = $("results");
  if (!day) {
    results.replaceChildren(el("p", {}, "No saved history yet. Use “Save my history now” above."));
    return;
  }
  const data = await api("/api/day?d=" + encodeURIComponent(day));
  const heading = el("h3", { id: "results-heading" }, dayLabel(day) + " (" + n(data.entries.length) +
    (data.entries.length === 1 ? " dictation)" : " dictations)"));
  results.replaceChildren(heading, ...data.entries.map((e) =>
    entryArticle(e.time + (e.app ? " · " + e.app : ""), e.text)));
  const index = days.findIndex((d) => d.day === day);
  $("older").disabled = index >= days.length - 1;
  $("newer").disabled = index <= 0;
  return data.entries.length;
}

async function loadDays(selectDay) {
  days = (await api("/api/days")).days;
  const select = $("day");
  select.replaceChildren(...days.map((d) =>
    el("option", { value: d.day }, dayLabel(d.day) + " (" + n(d.count) + ")")));
  select.disabled = days.length === 0;
  const day = selectDay && days.some((d) => d.day === selectDay) ? selectDay : days[0]?.day;
  if (day) select.value = day;
  $("older").disabled = $("newer").disabled = days.length === 0;
  await showDay(day);
}

async function moveDay(step) {
  const select = $("day");
  const index = days.findIndex((d) => d.day === select.value) + step;
  if (index < 0 || index >= days.length) return;
  select.value = days[index].day;
  const count = await showDay(select.value);
  announce("Showing " + dayLabel(select.value) + ", " + n(count) + " dictations.");
}

$("day").addEventListener("change", async () => {
  const count = await showDay($("day").value);
  announce("Showing " + n(count) + " dictations.");
});
$("older").addEventListener("click", () => moveDay(1));
$("newer").addEventListener("click", () => moveDay(-1));

$("search-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const query = $("query").value.trim();
  const err = $("query-error");
  err.hidden = true;
  $("query").removeAttribute("aria-invalid");
  if (query.length < 2) {
    err.textContent = "Type at least 2 characters to search.";
    err.hidden = false;
    $("query").setAttribute("aria-invalid", "true");
    $("query").focus();
    return;
  }
  try {
    const data = await api("/api/search?q=" + encodeURIComponent(query));
    const summary = data.total === 0 ? "No dictations contain “" + query + "”."
      : n(data.total) + (data.total === 1 ? " dictation contains " : " dictations contain ") + "“" + query + "”" +
        (data.total > data.results.length ? ". Showing the newest " + n(data.results.length) + "." : ".");
    $("results").replaceChildren(el("h3", { id: "results-heading" }, "Search results"), el("p", {}, summary),
      ...data.results.map((r) => entryArticle(dayLabel(r.day) + ", " + r.time + (r.app ? " · " + r.app : ""), r.text, query)));
    $("day-controls").hidden = true;
    $("clear-search").hidden = false;
    announce(summary);
  } catch (e) {
    err.textContent = e.message;
    err.hidden = false;
  }
});

$("clear-search").addEventListener("click", async () => {
  $("query").value = "";
  $("clear-search").hidden = true;
  $("day-controls").hidden = false;
  await showDay($("day").value);
  $("day").focus();
  announce("Back to browsing by day.");
});

$("use-defaults").addEventListener("click", () => {
  fillForm(state.defaults);
  setMessage($("settings-message"), "Defaults filled in. Choose “Save settings” to keep them.");
});

$("settings-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  clearFieldErrors();
  const msg = $("settings-message");
  const checked = document.querySelector('input[name="text"]:checked');
  const body = { out: $("out").value, db: $("db").value, text: checked ? checked.value : undefined };
  try {
    state = await api("/api/settings", { method: "POST", body: JSON.stringify(body) });
    fillForm(state.config);
    renderStatus();
    setMessage(msg, "Settings saved.");
    await loadDays();
  } catch (e) {
    setMessage(msg, "Settings not saved. " + e.message, true);
    if (e.field) showFieldError(e.field, e.message);
  }
});

$("run-export").addEventListener("click", async () => {
  const button = $("run-export"), msg = $("save-message");
  button.disabled = true;
  button.setAttribute("aria-busy", "true");
  setMessage(msg, "Saving your history…");
  try {
    const data = await api("/api/export", { method: "POST", body: "{}" });
    state = data.state;
    renderStatus();
    const r = data.result;
    setMessage(msg, "Saved. " + n(r.added) + " new and " + n(r.updated) + " updated dictations; " +
      n(r.total) + " in total.");
    await loadDays($("day").value);
  } catch (e) {
    setMessage(msg, "Couldn't save your history. " + e.message, true);
  } finally {
    button.disabled = false;
    button.removeAttribute("aria-busy");
  }
});

$("open-folder").addEventListener("click", async () => {
  const msg = $("save-message");
  try {
    await api("/api/open-folder", { method: "POST", body: "{}" });
    setMessage(msg, "Opened your history folder in File Explorer.");
  } catch (e) {
    setMessage(msg, e.message, true);
  }
});

(async () => {
  try {
    await loadState();
    await loadDays();
  } catch (e) {
    setMessage($("save-message"), "Couldn't load your settings. " + e.message, true);
  }
})();
`;
