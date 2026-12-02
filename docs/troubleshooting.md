# Troubleshooting

## What the menu says

| What you see | Meaning | What to do |
|---|---|---|
| "Loading…" | the extension has not read anything yet | wait a second; if it stays, see "Nothing in the bar" |
| "Send a message in Claude Code to load limits" | `limits.json` does not exist yet | send a message in Claude Code. If it stays, check that the mod is loaded (below) |
| "Unknown data format" | `limits.json` exists but cannot be read, or is larger than 64 kB, or is not a regular file | run `cat ~/.local/state/claude-usage/limits.json`. Delete the file or run `bash install.sh`. If the content looks valid but is rejected, Claude Code changed its format, see "After a Claude Code update" |
| "Waiting for new data" next to a limit | the reset time has passed and Claude Code has not reported the new window yet | send a message in Claude Code |
| Dimmed rings | the last reading was unusable, the old numbers are shown | see "Unknown data format" |

## Nothing in the bar

1. Is the extension known and enabled?

```bash
gnome-extensions info claude-limit-linux@sebovic.github.io
```

`State: ACTIVE` is what you want. `INITIALIZED` or a missing extension usually means you have not logged out and in since installing. `OUT OF DATE` means your GNOME version is not in `extension/metadata.json`, see [Other GNOME versions](installation.md#other-gnome-versions). `ERROR` shows the reason in the same output.

2. Look at the log:

```bash
journalctl --user -b | grep -i claude-usage
```

If it appears, the line `Error while downloading update for extension claude-limit-linux@sebovic.github.io: (Unexpected response: Not Found)` is harmless.

3. When the lock screen is shown, GNOME disables extensions and enables them again after unlocking. This is normal.

## Numbers do not change

1. Is the mod loaded?

```bash
claude plugin list
```

Look for `topbar-limits@skills-dir` with `Status: ✔ loaded`. If it is missing, run `bash install.sh` and start a new Claude Code session. Sessions that were open at install time load the mod only after a restart.

2. Does Claude Code write the file?

```bash
ls -l --time-style=full-iso ~/.local/state/claude-usage/limits.json
```

The time should be recent after a Claude Code answer. The file is rewritten only when a limit actually changed, so a very short answer may not touch it. A longer task moves the percentage by whole points and updates it.

3. Compare with the Claude app. Its usage card asks the server directly and can be one response ahead of the file. This is expected, see the readme.

4. Usage from the claude.ai chat or the mobile app is seen only after the next Claude Code response.

## The mascot does not type

```bash
ls -l ~/.local/state/claude-usage/activity
```

While Claude Code works there should be a file named after the session whose `busyUntil` is in the future:

```bash
cat ~/.local/state/claude-usage/activity/*.json
date +%s%3N
```

If the folder stays empty while Claude Code works, restart the app so that the mod is loaded, and check `claude plugin list`. A mark older than a day is deleted automatically. The mascot also stands still while Claude waits for your answer to a question or for a plan approval, on purpose.

## After a Claude Code update

Mods are a new feature. If the numbers stop after an update:

```bash
claude plugin validate mod/topbar-limits
claude plugin test mod/topbar-limits
```

`validate` checks that the mod still loads in the installed version. `test` runs its own tests. If validation fails, the message says which API changed. If both pass but the file never appears, run Claude Code with `claude --debug` and look for lines about `topbar-limits`.

## After a GNOME or Ubuntu upgrade

If the extension disappears, check `gnome-extensions info` as above. The usual fix is adding the new major version to `shell-version` in `extension/metadata.json`, running `bash install.sh` and logging out and in.

## Reset everything

```bash
bash uninstall.sh
bash install.sh
```

Then log out and in. This deletes the saved limits, which are written again by the next Claude Code answer.

## Still stuck

Open an issue and include the output of `gnome-extensions info claude-limit-linux@sebovic.github.io`, `claude --version`, `claude plugin list`, and the lines from `journalctl --user -b | grep -i claude-usage`. Do not paste credentials. The extension and the mod never handle any, so nothing you need to share is secret.
