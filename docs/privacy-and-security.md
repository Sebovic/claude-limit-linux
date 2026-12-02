# Privacy and security

This page lists everything the project reads, writes and listens to, so you can judge it before installing. The code is short; you are encouraged to read it.

## What it never does

- It makes no network requests. Neither the extension nor the mod opens a connection.
- It does not read `~/.claude/.credentials.json`, API keys or any login token.
- It does not start another program (no `spawn`, no shell commands).
- It does not read your prompts, answers or files.

You can check this yourself:

```bash
grep -rn -E "Soup|fetch|XMLHttpRequest|spawn|subprocess|credentials|token" extension mod/topbar-limits/hooks
```

It should print nothing.

## What the mod writes (inside Claude Code)

| File | Content |
|---|---|
| `~/.local/state/claude-usage/limits.json` | the percentages and reset times of the rate limit windows, and a timestamp |
| `~/.local/state/claude-usage/activity/<session id>.json` | one number, `busyUntil` |

The session id is a random identifier that Claude Code already uses for your session. Files are created with owner-only permissions (`0600`, folders `0700`). The mod reads only the environment variables `HOME` and `XDG_STATE_HOME` to find the folder.

A mod runs with the permissions of Claude Code, so installing any mod deserves a look at its source. This one is [one file of about 130 lines](../mod/topbar-limits/hooks/register.ts) and it does only what is listed above.

## What the extension reads

- `limits.json`: only regular files up to 64 kB, parsed as JSON. Numbers are checked and clamped, dates are checked, unknown keys are ignored.
- the `activity` folder: the `.json` files in it, with the same size and type limits.
- the system bus signal `PrepareForSleep` of `org.freedesktop.login1` (read-only). The subscription is bound to the logind name, and signals from other senders are ignored.

Text from files is shown only through GNOME Shell labels as plain text, never as markup, and is never executed.

## What the extension deletes

Only `.json` files inside `~/.local/state/claude-usage/activity` that are older than one day, and only when that folder is a real folder, not a symbolic link. A file that is a link is removed as a link and its target is never touched.

## Hardening that was tested

The project was tested with hostile input, among others:

- JSON with `__proto__` keys, markup in time fields, `1e999`, negative or huge numbers;
- the data file replaced by a folder, a named pipe or a 100 MB file;
- an `activity` folder replaced by a symbolic link to a folder with unrelated old files (nothing is deleted);
- wake-up signals sent by other programs on the bus (ignored);
- far future reset dates (a timer longer than 49 days would crash a naive implementation; here the alarm waits at most one hour at a time).

If you find a problem, please open an issue.

## Threat model

The files live in your home directory with owner-only permissions, so only your own processes (and root) can change them. A process running as you could already do anything the extension can do. The checks above exist so that a damaged or wrong file can never freeze or crash your desktop, not to defend against a malicious local user.

## Third-party data

The mascot represents the Claude Code mascot. "Claude" and "Claude Code" are trademarks of Anthropic, and this project is not affiliated with or endorsed by Anthropic.
