# Installation

This page covers requirements, installation, verification, updating, uninstalling and a fully manual install.

## Requirements

| Needed | Details |
|---|---|
| GNOME Shell 50 or 51 | Tested on Ubuntu 26.04 with GNOME Shell 50.1 on Wayland. For another version see [Other GNOME versions](#other-gnome-versions). |
| Claude Code with mod support | Tested with 2.1.331. Mods are new, so older versions may not load the mod. Check with `claude --version`. |
| A subscription with limit windows | The mod shows the `five_hour` and `seven_day` windows that the server sends with answers (for example Pro or Max). Accounts that do not receive them may keep showing "Send a message in Claude Code to load limits". |
| `bash`, `gsettings`, `gnome-extensions` | Part of a normal GNOME install. No `sudo` and no extra packages are needed. |
| `git` | Only to clone the repository. You can also download a ZIP. |

Both the `claude` command and the Code tab of the Claude desktop app use the same `~/.claude` folder, so one install covers both.

## Install

1. Get the code:

```bash
git clone https://github.com/Sebovic/claude-limit-linux.git
cd claude-limit-linux
```

2. Run the installer:

```bash
bash install.sh
```

The installer does four things and prints each one:

- copies `extension/` to `~/.local/share/gnome-shell/extensions/claude-limit-linux@sebovic.github.io`;
- copies the mod `mod/topbar-limits` to `~/.claude/skills/topbar-limits`;
- removes the extension from `disabled-extensions` if it is there;
- adds the extension to `enabled-extensions` (a `gsettings` change in your user settings).

It never touches your Claude Code settings files and never needs `sudo`.

3. **Log out and log back in.** On Wayland, GNOME Shell loads a new or changed extension only at login. On X11 you can press `Alt+F2`, type `r` and press Enter instead (not tested here).

4. Send a message in Claude Code, in a terminal (`claude`) or in the Code tab of the desktop app. A session that was already open before the install may load the mod only after you restart the app or start a new session.

### Environment variables

The scripts and the mod honor the usual locations:

| Variable | Default | Used for |
|---|---|---|
| `XDG_DATA_HOME` | `~/.local/share` | where the extension is installed |
| `XDG_STATE_HOME` | `~/.local/state` | where the mod writes `claude-usage/` |
| `CLAUDE_CONFIG_DIR` | `~/.claude` | where the mod is installed |

If you change them, set them for the installer, for GNOME and for Claude Code alike.

## Verify

The extension should be active and without errors:

```bash
gnome-extensions info claude-limit-linux@sebovic.github.io
```

Look for `Enabled: Yes` and `State: ACTIVE`.

The mod should be loaded (look for `topbar-limits@skills-dir` and `Status: ✔ loaded`):

```bash
claude plugin list
```

After a Claude Code answer, the limits file should exist and change:

```bash
cat ~/.local/state/claude-usage/limits.json
```

The log should have no errors from the extension:

```bash
journalctl --user -b | grep -i claude-usage
```

You may see one harmless line at login: `Error while downloading update for extension claude-limit-linux@sebovic.github.io: (Unexpected response: Not Found)`. It looks like GNOME's online update check, which finds nothing because this extension is not published on extensions.gnome.org. It does not affect the extension.

## Update

```bash
git pull
bash install.sh
```

Then log out and in again. Open Claude Code sessions keep the old mod until they restart.

## Uninstall

```bash
bash uninstall.sh
```

This removes the extension from `enabled-extensions`, deletes the extension folder, deletes `~/.claude/skills/topbar-limits` and deletes the saved data folder `~/.local/state/claude-usage`. The extension disappears from the bar at the next login (or immediately after you disable it with `gnome-extensions disable claude-limit-linux@sebovic.github.io`).

## Manual installation

If you prefer not to run the scripts:

```bash
uuid="claude-limit-linux@sebovic.github.io"
mkdir -p ~/.local/share/gnome-shell/extensions/$uuid
cp -r extension/. ~/.local/share/gnome-shell/extensions/$uuid/

mkdir -p ~/.claude/skills/topbar-limits
cp -r mod/topbar-limits/.claude-plugin mod/topbar-limits/hooks ~/.claude/skills/topbar-limits/

gnome-extensions enable $uuid
```

Then log out and in. `gnome-extensions enable` may report that the extension does not exist until the shell has seen the folder at login; in that case run it again after logging in.

The mod folder must be named so that its plugin name does not start with `claude-`, because `claude plugin validate` rejects such names. The included name `topbar-limits` is fine.

## Other GNOME versions

`extension/metadata.json` lists the supported versions in `shell-version`. If your GNOME is newer and `gnome-extensions info` says `OUT OF DATE`, add its major number there, run `bash install.sh` and log out and in. Extensions use some internal GNOME Shell APIs, so a major GNOME release can still break something. The extension code is small, see [development](development.md).

## Next

- Something does not work: [troubleshooting](troubleshooting.md).
- Want to know what the mod does inside Claude Code: [how it works](how-it-works.md) and [privacy and security](privacy-and-security.md).
