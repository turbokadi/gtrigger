<p align="center">
  <img src="docs/logo.svg" width="96" height="96" alt="GTrigger logo">
</p>

<h1 align="center">GTrigger</h1>

<p align="center">A keyboard-driven launcher for GNOME Shell, in the spirit of Spotlight, Alfred and Raycast.</p>

<p align="center">
  <img src="docs/screenshot.png" alt="GTrigger showing folders, applications and a web search">
</p>

Press <kbd>Ctrl</kbd>+<kbd>Space</kbd>, type, press <kbd>Enter</kbd>.

## Features

| Type | Example | <kbd>Enter</kbd> |
|---|---|---|
| Application | `term` | Launches it |
| Folder | `open downloads`, `open ~/Projects/` | Opens it in Files |
| System | `screenshot`, `lock`, `suspend`, `restart` | Runs it, as the Super menu does |
| Settings | `wifi`, `sound`, `display` | Opens that panel of Settings |
| Web | anything | Searches in your default browser |

- Follows the Shell theme and your accent colour.
- Multilingual: English, French, German, Spanish, Italian and Brazilian
  Portuguese. Search words work in your language and in English.

- Shortcut and search engine can be changed in the preferences.

| Key | Action |
|---|---|
| <kbd>↑</kbd> <kbd>↓</kbd> or <kbd>Tab</kbd> | Select a result |
| <kbd>Enter</kbd> | Run it |
| <kbd>Esc</kbd> or click outside | Close |

## Install

Requires GNOME Shell 51, [Task](https://taskfile.dev) (`go-task` on Fedora),
`glib-compile-schemas` and `msgfmt`.

```sh
go-task install
# log out and back in, then
gnome-extensions enable gtrigger@turbokadi
```

## Development

GNOME Shell cannot reload an extension's code, so `go-task dev` starts a second
Shell with the current sources and throwaway settings. No logout needed.

```sh
sudo dnf install mutter-devkit   # once, for the window
go-task dev                      # nested Shell; open with Ctrl+Shift+Space
go-task screenshot               # no window, PNG files in build/shots/
go-task test                     # unit tests
go-task pack                     # checked zip for extensions.gnome.org, in dist/
```

Close the window and run `go-task dev` again to pick up a change.

> [!WARNING]
> The nested Shell runs on your real machine: a system command such as
> *Suspend* may really act on it.

## Translations

Translations live in `po/`. To add a language, copy `po/gtrigger.pot` to
`po/<code>.po`, fill in the `msgstr` lines and run `go-task pack`. The words
typed to search (`open`) are separated by `|`. Corrections from
native speakers are welcome.

## License

[GPL-2.0-or-later](LICENSE).
