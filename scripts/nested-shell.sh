#!/bin/sh
# Runs the built extension in a second Shell with its own settings, so that the
# real session is left alone. Called by "go-task dev" and "go-task screenshot".
#
# Usage: scripts/nested-shell.sh window|screenshot
#
# GTRIGGER_SCHEME and GTRIGGER_ACCENT override the theme of the real session.
# Screenshots also take GTRIGGER_QUERIES, and GTRIGGER_LANG (English by default).
set -eu

case ${1:-} in
    window | screenshot) mode=$1 ;;
    *) echo "Usage: $0 window|screenshot" >&2; exit 2 ;;
esac

cd "$(dirname "$0")/.."
root=$PWD
uuid=gtrigger@turbokadi

# Look like the real session, unless told otherwise.
scheme=${GTRIGGER_SCHEME:-$(gsettings get org.gnome.desktop.interface color-scheme)}
accent=${GTRIGGER_ACCENT:-$(gsettings get org.gnome.desktop.interface accent-color)}

profile=$(mktemp -d "${TMPDIR:-/tmp}/gtrigger-dev.XXXXXX")
trap 'rm -rf "$profile"' EXIT
extensions=$profile/data/gnome-shell/extensions
mkdir -p "$extensions" "$profile/config" "$profile/cache"
cp -r "build/$uuid" "$extensions/"
enabled="['$uuid']"

export XDG_CONFIG_HOME="$profile/config"
export XDG_DATA_HOME="$profile/data"
export XDG_CACHE_HOME="$profile/cache"

if [ "$mode" = screenshot ]; then
    cp -r tests/shot@gtrigger "$extensions/"
    enabled="['$uuid', 'shot@gtrigger']"
    mkdir -p "$root/build/shots" "$profile/runtime"
    chmod 700 "$profile/runtime"
    export XDG_RUNTIME_DIR="$profile/runtime" GIO_USE_VFS=local
    # A home with made-up folders, so that no private name ends up in a picture.
    for folder in Documents Downloads Music Pictures Projects Templates Videos; do
        mkdir -p "$profile/home/$folder"
    done
    export HOME="$profile/home"
    export LANG="${GTRIGGER_LANG:-en_US.UTF-8}"
    export LC_ALL="$LANG" LANGUAGE="${LANG%%.*}"
    export GTRIGGER_SHOTS="$root/build/shots"
    export GTRIGGER_QUERIES="${GTRIGGER_QUERIES:-[[\"apps\", \"te\"], [\"folders\", \"open do\"], [\"system\", \"re\"]]}"
    shell_command="timeout 90 gnome-shell --headless --wayland --no-x11 --virtual-monitor 1600x1000"
else
    shell_command="gnome-shell --devkit --wayland"
    echo "In the window, the launcher opens with Ctrl+Shift+Space."
fi

# The nested Shell gets its own session bus, hence its own dconf database.
# The single quoted script reads these from its environment.
export mode scheme accent enabled shell_command
export schemas="$extensions/$uuid/schemas"
dbus-run-session -- sh -c '
    gsettings set org.gnome.shell disable-user-extensions false
    gsettings set org.gnome.shell enabled-extensions "$enabled"
    gsettings set org.gnome.shell welcome-dialog-last-shown-version 999
    gsettings set org.gnome.desktop.interface color-scheme "$scheme"
    gsettings set org.gnome.desktop.interface accent-color "$accent"
    if [ "$mode" = window ]; then
        # The real session keeps its own shortcut: use another in the window.
        gsettings --schemadir "$schemas" set org.gnome.shell.extensions.gtrigger \
            toggle-launcher "['\''<Control><Shift>space'\'']"
    fi
    exec $shell_command
'
