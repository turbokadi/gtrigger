import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {gettext as _} from 'resource:///org/gnome/shell/extensions/extension.js';

/** Opens the query in the default web browser. */
export class WebSearchProvider {
    constructor(settings) {
        this._settings = settings;
    }

    refresh() {
        this._browser = Gio.AppInfo.get_default_for_uri_scheme('https');
    }

    search(query) {
        const term = query.trim();
        if (!term)
            return [];

        return [{
            kind: 'web',
            title: _('Search the web for “%s”').replace('%s', () => term),
            subtitle: this._browser?.get_display_name() ?? _('Default web browser'),
            icon: this._browser?.get_icon() ?? 'system-search-symbolic',
            score: 0,
            activate: () => this._open(term),
        }];
    }

    _open(term) {
        const url = this._settings.get_string('search-url')
            .replace('%s', () => GLib.uri_escape_string(term, null, false));

        Gio.AppInfo.launch_default_for_uri_async(
            url, global.create_app_launch_context(0, -1), null,
            (source, result) => {
                try {
                    Gio.AppInfo.launch_default_for_uri_finish(result);
                } catch (error) {
                    logError(error);
                }
            });
    }
}
