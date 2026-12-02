# Claude Limit Linux

See your Claude Code 5-hour and weekly usage limits in the GNOME top bar, without leaving your editor and without sending a single network request. While Claude Code is working, a little pixel mascot pulls out a laptop and types.

<p align="center"><img src="docs/images/demo.gif" alt="The indicator: the mascot types while Claude works, a ring turns yellow when a limit gets high" width="100%"></p>

**Quick start** (Ubuntu / GNOME 50+, Claude Code installed):

```bash
git clone https://github.com/Sebovic/claude-limit-linux.git
cd claude-limit-linux
bash install.sh
```

Log out and back in, send a message in Claude Code, done. More in [Install](#install).

## What you get

![The top bar with the menu open](docs/images/menu.png)

Click the indicator to open a menu that looks like the usage card in the Claude app: a bar, the percentage and the reset time for each limit. Rings and bars turn yellow from 70 % and red from 90 %.

![Warning colors](docs/images/menu-warning.png)

While Claude Code works (CLI or desktop app, any number of sessions), the mascot types:

![The working mascot](docs/images/panel-working.png)

_Slovak version of this page: [README.sk.md](README.sk.md)._

## Highlights

- **No network, no token.** The extension never talks to the internet and never reads your Claude credentials. See [privacy and security](docs/privacy-and-security.md).
- **Tiny load.** No polling timer. The extension watches two small files and sets a single alarm for the next reset. In an idle shell it uses the same CPU as with the extension turned off (about 0.07 % of one core in a headless test).
- **Live.** New numbers show about 55 ms after Claude Code receives them. The ring empties right at the reset time and again after waking from suspend.
- **Survives updates.** Everything is plain files and a few public GNOME APIs. If a Claude Code update changes something, the indicator shows a message instead of breaking the shell. See [troubleshooting](docs/troubleshooting.md).

## How it works

```
Claude Code answers → mod "topbar-limits" writes the limits to a file → the extension reads the file
```

A small mod (a Claude Code plugin with hooks, in [mod/topbar-limits](mod/topbar-limits)) runs inside Claude Code. When Claude Code learns that your limits changed it writes the percentages and reset times to `~/.local/state/claude-usage/limits.json`. While a turn is running it also keeps a small "busy until" mark in `~/.local/state/claude-usage/activity/`. The GNOME extension only watches those files. Details: [how it works](docs/how-it-works.md).

## Requirements

- GNOME Shell 50 or 51 (tested on Ubuntu 26.04, GNOME Shell 50.1, Wayland).
- Claude Code with mod support (tested with 2.1.331), signed in with a subscription that has a 5-hour and a weekly limit (for example Pro or Max). The CLI and the Code tab of the desktop app both work.
- `bash`, `gsettings` and `gnome-extensions` (they come with GNOME). No `sudo`.

## Install

```bash
git clone https://github.com/Sebovic/claude-limit-linux.git
cd claude-limit-linux
bash install.sh
```

Then **log out and back in** (on Wayland a new extension loads only at login) and send a message in Claude Code. The full guide, including manual installation, updating and uninstalling, is in [docs/installation.md](docs/installation.md).

## Documentation

| Page | What is in it |
|---|---|
| [Installation](docs/installation.md) | requirements, install, verify, update, uninstall, manual install |
| [How it works](docs/how-it-works.md) | architecture, file formats, timing, the mascot |
| [Troubleshooting](docs/troubleshooting.md) | messages in the menu and what to do |
| [Privacy and security](docs/privacy-and-security.md) | what is read and written, what is never done |
| [Development](docs/development.md) | project layout, tests, testing without logging out, customizing |

## Limits of the approach

- Numbers change only when Claude Code receives them. Usage from the claude.ai chat or the mobile app appears after the next Claude Code response.
- The usage card in the Claude app asks the server directly, so during long work it can be one response ahead of the indicator.
- Only the 5-hour and weekly windows are shown. Per-model limits and the plan name are not available this way.
- The mods API of Claude Code is new and may change. If numbers stop after an update, see [troubleshooting](docs/troubleshooting.md).

## Status

Tested only on Ubuntu 26.04 with GNOME Shell 50.1 on Wayland. Not tested: X11, other GNOME versions, other distributions. Reports are welcome.

## Not affiliated with Anthropic

This is an unofficial community project. "Claude" and "Claude Code" are trademarks of Anthropic. The mascot is a pixel rendition of the Claude Code mascot and is not covered by the MIT license of this repository's code; see [Credits](#credits).

## Credits

- The mascot artwork and its typing animation represent the Claude Code mascot, which belongs to Anthropic.
- The usage menu copies the layout of the Claude app's "Plan usage limits" card.

## License

[MIT](LICENSE) for the code in this repository.
