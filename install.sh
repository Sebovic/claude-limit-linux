#!/usr/bin/env bash
set -euo pipefail

uuid="claude-limit-linux@sebovic.github.io"
project_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source_dir="$project_dir/extension"
target_dir="${XDG_DATA_HOME:-$HOME/.local/share}/gnome-shell/extensions/$uuid"
mod_source="$project_dir/mod/topbar-limits"
mod_target="${CLAUDE_CONFIG_DIR:-$HOME/.claude}/skills/topbar-limits"

rm -rf "$target_dir"
mkdir -p "$target_dir"
cp -r "$source_dir"/. "$target_dir"/
echo "Extension copied to $target_dir"

rm -rf "$mod_target"
mkdir -p "$mod_target"
cp -r "$mod_source/.claude-plugin" "$mod_source/hooks" "$mod_target"/
echo "Claude Code mod copied to $mod_target (loaded by new sessions)"

disabled="$(gsettings get org.gnome.shell disabled-extensions)"
if [[ "$disabled" == *"'$uuid'"* ]]; then
    disabled="$(sed -E "s/'$uuid'(, )?//; s/, \]/]/" <<<"$disabled")"
    gsettings set org.gnome.shell disabled-extensions "$disabled"
fi

enabled="$(gsettings get org.gnome.shell enabled-extensions)"
if [[ "$enabled" != *"'$uuid'"* ]]; then
    if [[ "$enabled" == "@as []" || "$enabled" == "[]" ]]; then
        enabled="['$uuid']"
    else
        enabled="${enabled%]}, '$uuid']"
    fi
    gsettings set org.gnome.shell enabled-extensions "$enabled"
fi

echo "The extension is enabled. A new or changed version is loaded after you log out and back in."
