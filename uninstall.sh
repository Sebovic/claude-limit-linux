#!/usr/bin/env bash
set -euo pipefail

uuid="claude-limit-linux@sebovic.github.io"
target_dir="${XDG_DATA_HOME:-$HOME/.local/share}/gnome-shell/extensions/$uuid"
mod_target="${CLAUDE_CONFIG_DIR:-$HOME/.claude}/skills/topbar-limits"
data_dir="${XDG_STATE_HOME:-$HOME/.local/state}/claude-usage"

enabled="$(gsettings get org.gnome.shell enabled-extensions)"
if [[ "$enabled" == *"'$uuid'"* ]]; then
    enabled="$(sed -E "s/'$uuid'(, )?//; s/, \]/]/" <<<"$enabled")"
    gsettings set org.gnome.shell enabled-extensions "$enabled"
fi

rm -rf "$target_dir" "$mod_target" "$data_dir"
echo "The extension, the mod and the saved limits are removed."
