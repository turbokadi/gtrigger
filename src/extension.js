import Gio from 'gi://Gio';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {ApplicationsProvider} from './providers/applications.js';
import {FoldersProvider} from './providers/folders.js';
import {SettingsProvider} from './providers/settings.js';
import {SystemCommandsProvider} from './providers/systemCommands.js';
import {WebSearchProvider} from './providers/webSearch.js';
import {Launcher} from './ui/launcher.js';

export default class GTriggerExtension extends Extension {
    enable() {
        this._settings = this.getSettings();
        this._providers = [
            new ApplicationsProvider(),
            new FoldersProvider(),
            new SystemCommandsProvider(),
            new SettingsProvider(),
        ];
        this._launcher = new Launcher(this._providers,
            new WebSearchProvider(this._settings),
            new Gio.FileIcon({file: this.dir.resolve_relative_path('icons/gtrigger-symbolic.svg')}));

        Main.wm.addKeybinding('toggle-launcher', this._settings,
            Meta.KeyBindingFlags.IGNORE_AUTOREPEAT,
            Shell.ActionMode.NORMAL | Shell.ActionMode.OVERVIEW |
                Shell.ActionMode.SYSTEM_MODAL,
            () => {
                // Never open on top of another modal dialog.
                if (this._launcher.isOpen || Main.actionMode !== Shell.ActionMode.SYSTEM_MODAL)
                    this._launcher.toggle();
            });
    }

    disable() {
        Main.wm.removeKeybinding('toggle-launcher');
        this._launcher.close();
        this._launcher.destroy();
        this._launcher = null;
        for (const provider of this._providers)
            provider.destroy?.();
        this._providers = null;
        this._settings = null;
    }
}
