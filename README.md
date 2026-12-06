# wispr-flow-export

Keep a permanent copy of everything you've dictated with [Wispr Flow](https://wisprflow.ai) on
Windows, as plain Markdown files, one per day, and search it in your browser.

**Project page: <https://pinnet.github.io/wispr-flow-export/>**

Wispr Flow keeps your dictation history only on the device you dictated on, and loses it if you
delete entries, turn history off or sign out. This tool copies it somewhere safe and keeps adding to
that copy every time it runs.

> Unofficial. Not affiliated with or endorsed by Wispr. It reads Wispr Flow's local database, whose
> layout isn't documented and may change in a future Wispr Flow update.

## Install

The easiest way: open the [project page](https://pinnet.github.io/wispr-flow-export/#install),
choose **Download the installer**, and open the downloaded `install-wispr-flow-export.cmd`. To share
the tool, send people that page link. Email programs often mangle pasted commands.

Or in PowerShell:

```powershell
irm https://raw.githubusercontent.com/pinnet/wispr-flow-export/main/install.ps1 | iex
```

The [installer](install.ps1) downloads the latest release, checks it against its published SHA-256
checksum, installs it for you only (no admin rights) in `%LOCALAPPDATA%\Programs\wispr-flow-export`,
adds it to your PATH, and asks whether to save your history every evening at 23:30. Run it again to
update.

Uninstall (your saved history and settings are kept):

```powershell
& ([scriptblock]::Create((irm https://raw.githubusercontent.com/pinnet/wispr-flow-export/main/install.ps1))) -Uninstall
```

Installer options: `-NoSchedule`, `-Version v1.1.0`, `-Yes` (no questions).

### Requirements

- Windows 10 or 11, with Wispr Flow installed and history turned on (if Wispr Flow's History says
  "History disabled", nothing is being stored to export).

## Use it

### Settings and history page

```powershell
wispr-flow-export ui
```

Opens a page in your browser where you can choose the history folder, check Wispr Flow's database is
found, pick which text to keep, save now, open the folder, and browse or search everything you've
dictated. It runs only on `127.0.0.1`, behind a one-time link, and stops when you close its window.

### Save from the command line

```powershell
wispr-flow-export
```

```
Wispr History\
  wispr-archive.jsonl     every dictation, all text versions, one JSON object per line
  2026\
    2026-12-04.md
    2026-12-05.md
```

- **Nothing is ever removed.** Dictations you later delete in Wispr Flow stay in your archive.
- **Safe to run often.** Files are only rewritten when something changed.
- Days follow your PC's local time zone.

| Option          | Meaning                                                 |
| --------------- | ------------------------------------------------------- |
| `ui`            | Open the settings and history page (`--no-open` to not) |
| `--out <dir>`   | Save to this folder                                     |
| `--db <file>`   | Wispr Flow's database                                   |
| `--text <kind>` | Which text the Markdown shows (see below)               |
| `--dry-run`     | Show what would change without writing anything         |
| `--quiet`       | Only print errors (used by the scheduled task)          |

Options override your saved settings for that run only. Settings live in
`%APPDATA%\wispr-flow-export\config.json`; the default history folder is `Documents\Wispr History`.

Text kinds: `best` (formatted, or raw if there isn't any), `formatted`, `raw` (exactly what speech
recognition heard), `edited` (your corrections, where Wispr Flow captured them) and `pasted` (what
Wispr Flow typed). The archive keeps every version, so you can switch at any time.

## Privacy and security

- Your dictation never leaves your PC. The compiled app may only listen on `127.0.0.1`
  (`--allow-net=127.0.0.1`); it has no access to the internet.
- Wispr Flow's database is opened read-only; audio and screenshots are never read.
- The settings page requires a random one-time token, checks the `Host` header, uses a strict
  Content Security Policy, and only accepts changes with a custom request header, so other websites
  can't read or change anything.
- Your exported history contains everything you've dictated. Keep it somewhere private. The
  `.gitignore` stops an export inside this folder from being committed.

## Development

Needs [Deno](https://deno.com) 2.2 or later.

```powershell
deno task ci        # format check, lint, type-check, tests
deno fmt            # fix formatting
deno task ui        # run the settings page from source
deno task export    # save history from source
deno task compile   # build dist\wispr-flow-export.exe
```

CI runs the checks on Windows for every push and pull request and builds the `.exe`.

### Releasing

1. Bump `version` in `deno.json`.
2. Commit, then tag and push: `git tag v1.1.0; git push origin main --tags`.
3. The release workflow checks the tag matches, runs CI, builds and smoke-tests the `.exe`, and
   publishes it with its `.sha256` checksum. The installer always fetches the latest release.

### Project page

The page in [`docs/`](docs/index.html) is served by GitHub Pages (Settings → Pages → Deploy from a
branch → `main`, `/docs`). It's written to WCAG 2.2 AA: semantic landmarks, a skip link, visible
focus, keyboard access, light and dark themes with high contrast, and no reliance on JavaScript.

## Licence

[MIT](LICENSE)
