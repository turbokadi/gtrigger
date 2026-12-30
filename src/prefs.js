import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';

import {ExtensionPreferences, gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

export default class GTriggerPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        const page = new Adw.PreferencesPage();
        const group = new Adw.PreferencesGroup();
        page.add(group);
        window.add(page);

        group.add(this._row(_('Shortcut (for example <Control>space)'),
            settings.get_strv('toggle-launcher')[0] ?? '',
            text => {
                const [valid, key] = Gtk.accelerator_parse(text);
                if (!valid || key === 0)
                    return false;
                settings.set_strv('toggle-launcher', [text]);
                return true;
            }));

        group.add(this._row(_('Web search URL (%s is the query)'),
            settings.get_string('search-url'),
            text => {
                if (!/^https?:\/\/.*%s/.test(text))
                    return false;
                settings.set_string('search-url', text);
                return true;
            }));
    }

    /** A text row applied with its button; invalid values are highlighted. */
    _row(title, value, apply) {
        const row = new Adw.EntryRow({
            title,
            text: value,
            show_apply_button: true,
            use_markup: false,
        });
        row.connect('apply', () => {
            if (apply(row.text.trim()))
                row.remove_css_class('error');
            else
                row.add_css_class('error');
        });
        return row;
    }
}
