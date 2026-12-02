# Development

## Layout

```
extension/                    the GNOME Shell extension (copied by install.sh)
  extension.js                builds the indicator and the menu, connects the parts
  metadata.json               uuid, supported GNOME versions
  stylesheet.css              colors and sizes
  icons/clawd.svg             the still icon shown while Claude is idle
  lib/
    usage.js                  reading, validating and formatting the limits
    files.js                  safe file reading
    watch.js                  FileWatcher, FolderWatcher
    alarm.js                  ResetAlarm
    activity.js               reading and cleaning the activity marks
    ring.js, bar.js           cairo drawing
    mascot.js, sprite.js, frames.js
mod/topbar-limits/            the Claude Code mod
  .claude-plugin/plugin.json
  hooks/hooks.json            points to register.ts
  hooks/register.ts           the hooks
  tests/*.test.ts             mod tests
test/*.test.js                extension tests (run with gjs)
install.sh, uninstall.sh
docs/
```

The library modules in `extension/lib/` that do not draw (`usage`, `files`, `watch`, `alarm`, `activity`, `sprite`) do not import GNOME Shell code, so they run under plain `gjs`.

## Running the tests

You need `gjs` (installed with GNOME) and Claude Code.

```bash
gjs -m test/usage.test.js
gjs -m test/watch.test.js
gjs -m test/activity.test.js
gjs -m test/sprite.test.js
GIO_USE_VFS=local dbus-run-session -- gjs -m test/alarm.test.js
claude plugin test mod/topbar-limits
claude plugin validate mod/topbar-limits
```

Notes:

- The alarm test owns the name `org.freedesktop.login1` on a private session bus and emits fake `PrepareForSleep` signals. `dbus-run-session` gives it a private bus. `GIO_USE_VFS=local` stops GIO from starting the `gvfs` daemon inside that private bus.
- `claude plugin validate` prints a warning that the plugin has no icon. It only matters for publishing to a plugin directory.
- To type-check the mod, use TypeScript with the API types that Claude Code writes when the `plugin-authoring` skill loads. See the Claude Code documentation for mods.

Every test prints `N/N passed` and exits with a non-zero code on failure.

## Testing in a second GNOME Shell without logging out

A wrong change in an extension can only be fully tested in a real shell. On Wayland you cannot reload code in your own session, but you can run a second, invisible shell:

```bash
gnome-shell --headless --wayland --no-x11 --virtual-monitor 1600x900 --unsafe-mode --mode=ubuntu
```

With `--unsafe-mode` you can run JavaScript in it with `gdbus call --session --dest org.gnome.Shell --object-path /org/gnome/Shell --method org.gnome.Shell.Eval "<js>"`, for example `Main.extensionManager.lookup('claude-limit-linux@sebovic.github.io').stateObj` reaches the running extension object, and `org.gnome.Shell.Screenshot` saves screenshots (the images in this repository were made this way).

**Isolate it completely, or you will overwrite your real settings.** The test shell talks to `dconf` and to other D-Bus services of the session. Start it only like this, with an empty environment and fake folders, before `dbus-run-session`:

```bash
runtime="$(mktemp -d "$XDG_RUNTIME_DIR/ext-test.XXXXXX")"; chmod 700 "$runtime"
fake="$(mktemp -d)"
mkdir -p "$fake/.config" "$fake/.local/share" "$fake/.cache" "$fake/.claude"
env -i PATH=/usr/bin:/bin LANG=C.UTF-8 \
    HOME="$fake" XDG_CONFIG_HOME="$fake/.config" XDG_DATA_HOME="$fake/.local/share" \
    XDG_CACHE_HOME="$fake/.cache" XDG_RUNTIME_DIR="$runtime" \
    XDG_DATA_DIRS=/usr/share/ubuntu:/usr/share XDG_CURRENT_DESKTOP=ubuntu:GNOME \
    GSETTINGS_BACKEND=keyfile \
    dbus-run-session -- bash your-test-script.sh
```

Inside the script: run `bash install.sh` (it now installs into the fake home), set a harmless setting such as `gsettings set org.gnome.shell welcome-dialog-last-shown-version 999` and check that it landed in `$XDG_CONFIG_HOME/glib-2.0/settings/keyfile` before starting the shell. Compare a checksum of your real `~/.config/dconf/user` before and after.

Two more things that tidy up after the test:

- The test shell starts its own `ibus-daemon`, which crashes when the shell is killed, and Ubuntu then shows "IBus Preferences has closed unexpectedly" in your real session. Stop that `ibus-daemon` first. Pick it by its environment (`XDG_RUNTIME_DIR` of the test) and never with `pkill -f`, which would also hit your real one.
- Remove the temporary runtime folder afterwards.

## Customizing

- **Warning levels:** `levelFor` in `extension/lib/usage.js` (70 % and 90 %). Colors are in `extension/stylesheet.css` (`claude-usage-ring-*`, `claude-usage-bar-*`).
- **Which windows are shown:** `findWindow` calls in `parseReading` (`five_hour`, `seven_day`) and the two rows in `extension.js`.
- **Mascot speed:** `FRAME_MS` in `extension/lib/mascot.js`.
- **How long the mascot keeps typing after a missed heartbeat:** `BUSY_FOR_MS` and `HEARTBEAT_MS` in `mod/topbar-limits/hooks/register.ts`. The busy time must stay longer than the heartbeat.
- **A different animation:** `frames.js` is a list of frames; each frame is a list of four SVG path strings (`M x y h w v h h -w z` rectangles) in the color order body, shadow, eye, laptop. The colors are in `sprite.js`.
- **Another GNOME version:** add its major number to `shell-version` in `extension/metadata.json`.

## Code style

- ES modules, `async`/`await` with `Gio._promisify`, no callbacks where a promise exists.
- Small functions, plain `if` statements, no ternaries, no comments (names say what the code does).
- Every file read is asynchronous and cancellable. `disable()` must undo everything `enable()` did: timers, monitors, subscriptions, actors. The tests check that 200 enable/disable cycles leak nothing.
- Never add network access, process spawning or credential reading. See [privacy and security](privacy-and-security.md).
- Functions in the mod that receive the engine interface `$` must be declared at the top level of the module.

## Contributing

Open an issue first for larger changes. Please add or update a test for every behavior change, run all the tests above, and keep the extension free of network and process access.
