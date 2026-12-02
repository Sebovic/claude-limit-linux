# How it works

The project has two parts that never talk to each other directly. They only share a few small files in `~/.local/state/claude-usage/`.

```
 Claude Code                                         GNOME Shell
┌──────────────────────────────┐                   ┌─────────────────────────────┐
│ mod "topbar-limits"          │                   │ extension "Claude Usage"    │
│                              │  limits.json      │                             │
│ session.measure ─────────────┼──────────────────►│ FileWatcher ─► rings, menu  │
│                              │                   │                             │
│ turn.start / turn.complete   │  activity/<id>    │ FolderWatcher ─► mascot     │
│ heartbeat every 30 s ────────┼──────────────────►│                             │
└──────────────────────────────┘                   │ ResetAlarm: one timer for   │
                                                   │ the next reset + wake signal│
                                                   └─────────────────────────────┘
```

## Why files, and not the network

An earlier version asked the usage endpoint of the Anthropic API once a minute using your login token. After about 40 minutes the server started answering `429 Too Many Requests`. Polling an undocumented endpoint with your own token is also fragile and reads credentials. So this version takes the numbers from Claude Code itself: Claude Code already receives them with every answer and hands them to mods.

## The mod

`mod/topbar-limits` is a Claude Code plugin whose hooks module is [`hooks/register.ts`](../mod/topbar-limits/hooks/register.ts). It listens to these events:

| Event | What the mod does |
|---|---|
| `session.measure` | Claude Code fires it after each main-thread turn, and also in the middle of long work when a limit window moves a whole point. When `rateLimits` changed and is not empty, the mod writes them to `limits.json`. An empty reading never overwrites stored limits. |
| `turn.start` | Adds the turn (main agent or subagent) to the set of running turns, starts a 30-second heartbeat and writes the busy mark. |
| `turn.complete` | Removes the turn. When no turn is left, stops the heartbeat and writes `busyUntil: 0`. |
| `tool.call` for `AskUserQuestion` and `ExitPlanMode` | Claude Code waits for you there, so the session counts as idle until you answer. Ordinary permission prompts do not pause it, because the turn is still running. |
| `session.end` | If the session ended in the middle of a turn, marks it idle for good. |

If a write fails (disk full, folder not writable), the mod ignores the error. Claude Code is never blocked or slowed by it.

### File formats

`limits.json` (rewritten in place on each change):

```json
{
  "measuredAt": 1796116747497,
  "rateLimits": [
    {"kind": "five_hour", "percentUsed": 25, "resetsAt": "2026-12-01T12:30:00.000Z"},
    {"kind": "seven_day", "percentUsed": 59, "resetsAt": "2026-12-05T05:00:00.000Z"}
  ]
}
```

The extension uses the entries with `kind` `five_hour` and `seven_day`. Other entries are ignored. `measuredAt` is for humans debugging.

`activity/<session id>.json`, one file per Claude Code session so that several open sessions do not overwrite each other:

```json
{"busyUntil": 1796116824333}
```

`busyUntil` is a time in milliseconds since the epoch. While a turn runs, the mod pushes it 90 seconds ahead every 30 seconds. After the last turn it writes `0`. If Claude Code crashes or is killed, nothing renews the mark and the mascot stops by itself within 90 seconds.

## The extension

All code is in `extension/`. `extension.js` builds the indicator and connects the parts, the rest is in `extension/lib/`:

| File | Role |
|---|---|
| `usage.js` | reads and validates `limits.json`, formats percentages and reset times, chooses the warning level |
| `files.js` | safe reading: only regular files up to 64 kB |
| `watch.js` | `FileWatcher` and `FolderWatcher` on top of `Gio.FileMonitor`, with a 50 ms settle time |
| `alarm.js` | `ResetAlarm`: one timer for the next reset, plus the wake-from-suspend signal |
| `activity.js` | reads the activity marks and removes marks older than a day |
| `ring.js`, `bar.js` | draw the rings in the bar and the bars in the menu with cairo |
| `mascot.js`, `sprite.js`, `frames.js` | the animated mascot |

### Showing the limits

When `limits.json` changes, the extension waits 50 ms (so a file that is being written settles), reads it asynchronously, validates it and redraws. Rings are redrawn only if the value or level changed.

The reading is checked before use:

- the file must be a regular file of at most 64 kB;
- `percentUsed` must be a finite number, it is clamped to 0–100;
- a reset time must be a valid date between 1970 and the year 9999, otherwise it is ignored;
- broken content keeps the last good values and the menu says "Unknown data format".

### Exact resets without polling

There is no periodic timer. After each reading the extension asks which reset time comes next and sets one timer for it (at most one hour ahead, then it sets it again). When the timer fires, the ring for the finished window drops to zero and the menu says "Waiting for new data" until Claude Code reports the new window. The extension also subscribes to the `PrepareForSleep` signal of `systemd-logind` (system bus). After the laptop wakes up it re-checks all times, because the timer does not count suspended time.

### The mascot

The mascot is the 33-frame typing animation, drawn with cairo from small rectangles stored in `frames.js`. Each frame has four layers (body, shadow, eye, laptop). While no session is busy, the bar shows a still icon (`icons/clawd.svg`) and there is no animation timer. When any activity mark has `busyUntil` in the future, the mascot loop runs at 10 frames per second until that time passes.

## Resilience

The extension was tested against these situations (see [development](development.md) for how to repeat them):

- random bytes, cut-off JSON, an empty file, hostile content (200,000 fuzzed inputs);
- the data file replaced by a folder, a named pipe, a file without read permission or a 100 MB file;
- the whole state folder deleted and created again;
- thousands of writes in a few seconds;
- 200 disable/enable cycles (no leaked file watches, timers or subscriptions);
- resets far in the future or at impossible dates;
- storage that refuses writes while Claude Code is working.

## Known limits

- Numbers change only when Claude Code gets them. See the readme.
- It is a GNOME Shell extension, so other desktop environments are not supported.
- Mods are a new Claude Code feature. A Claude Code update may change the `session.measure` event. The mod has tests (`claude plugin test`) that catch changes in its own logic, but not in Claude Code.
