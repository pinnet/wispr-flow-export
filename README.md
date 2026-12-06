# wispr-flow-export

Keep a permanent copy of everything you've dictated with [Wispr Flow](https://wisprflow.ai) on
Windows, as plain Markdown files, one per day.

Wispr Flow keeps your dictation history only on the device you dictated on, and loses it if you
delete entries, turn history off or sign out. This tool copies it somewhere safe and keeps adding to
that copy every time you run it.

> Unofficial. Not affiliated with or endorsed by Wispr. It reads Wispr Flow's local database, whose
> layout isn't documented and may change in a future Wispr Flow update.

## What you get

```
wispr-history\
  wispr-archive.jsonl     every dictation, all text versions, one JSON object per line
  2026\
    2026-12-04.md
    2026-12-05.md
```

Each day file looks like this:

```markdown
# Wispr Flow dictation — 2026-12-04

## 12:03:44 · brave

What you said, as Wispr Flow formatted it.
```

- **Nothing is ever removed.** Dictations you later delete in Wispr Flow stay in your archive.
- **Safe to run often.** Files are only rewritten when something changed.
- **Read-only and offline.** It opens Wispr Flow's database read-only, never loads the audio or
  screenshots, and has no network permission, so your dictation can't leave your machine.
- Days follow your PC's local time zone.

## Requirements

- Windows, with Wispr Flow installed and history turned on (if Wispr Flow's History says "History
  disabled", nothing is being stored to export).
- [Deno](https://deno.com) 2.2 or later, unless you use a pre-built `.exe`.

## Use it

```powershell
git clone https://github.com/pinnet/wispr-flow-export
cd wispr-flow-export
deno task export --out "$env:OneDrive\Wispr History"
```

Or build a standalone `.exe` (no Deno needed to run it):

```powershell
deno task compile
.\dist\wispr-flow-export.exe --out "$env:OneDrive\Wispr History"
```

### Options

| Option          | Meaning                                                           |
| --------------- | ----------------------------------------------------------------- |
| `--out <dir>`   | Where to save the history. Default `.\wispr-history`              |
| `--db <file>`   | Wispr Flow's database. Default `%APPDATA%\Wispr Flow\flow.sqlite` |
| `--text <kind>` | Which text the Markdown shows (see below). Default `best`         |
| `--dry-run`     | Show what would change without writing anything                   |
| `--quiet`       | Only print errors (handy for scheduled runs)                      |

Text kinds:

- `best`: Wispr Flow's formatted text, or the raw transcript if there isn't one
- `formatted`: the formatted text
- `raw`: exactly what speech recognition heard, before formatting
- `edited`: your text after you corrected it in the app you dictated into, where Wispr Flow captured
  that
- `pasted`: what Wispr Flow actually pasted

The archive keeps every version, so you can re-render with a different `--text` at any time.

## Run it automatically

To save your history every evening at 23:30, build the `.exe`, then in PowerShell:

```powershell
$exe = (Resolve-Path .\dist\wispr-flow-export.exe).Path
$out = "$env:OneDrive\Wispr History"
schtasks /Create /SC DAILY /ST 23:30 /TN "Wispr Flow export" `
  /TR "`"$exe`" --quiet --out `"$out`""
```

Remove it again with `schtasks /Delete /TN "Wispr Flow export"`.

Saving to OneDrive (or any synced or backed-up folder) means your history survives a dead PC too.

## Privacy

The exported files contain everything you've dictated. Keep them somewhere private. The `.gitignore`
in this repo stops an export inside the project folder from being committed by accident.

## Development

```powershell
deno task ci        # format check, lint, type-check, tests
deno fmt            # fix formatting
deno task compile   # build dist\wispr-flow-export.exe
```

CI runs the same checks on Windows for every push and pull request, builds the `.exe` and uploads it
as a build artifact.

## Licence

[MIT](LICENSE)
