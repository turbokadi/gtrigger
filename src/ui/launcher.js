import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import Pango from 'gi://Pango';
import Shell from 'gi://Shell';
import St from 'gi://St';

import {gettext as _} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const MAX_RESULTS = 8;
const WIDTH = 680;
// Out of 255: an empty field lets the desktop show through a little.
const EMPTY_OPACITY = 220;

/** What the badge of a row and the Enter hint say for each kind of result. */
function describeKind(kind) {
    switch (kind) {
    case 'application':
        return {badge: _('Application'), action: _('Open')};
    case 'folder':
        return {badge: _('Folder'), action: _('Open')};
    case 'system':
        return {badge: _('System'), action: _('Run')};
    case 'settings':
        return {badge: _('Settings'), action: _('Open')};
    default:
        return {badge: _('Web'), action: _('Search')};
    }
}

/** Keycaps followed by what they do, as shown in the footer. */
function createHint(keys, text) {
    const hint = new St.BoxLayout({style_class: 'gtrigger-hint'});
    for (const key of keys) {
        hint.add_child(new St.Label({
            text: key,
            style_class: 'gtrigger-key',
            y_align: Clutter.ActorAlign.CENTER,
        }));
    }
    const label = new St.Label({text, y_align: Clutter.ActorAlign.CENTER});
    hint.add_child(label);
    return {hint, label};
}

/**
 * Full screen transparent layer holding the search box. The web search
 * provider is kept apart because its result is always the last row.
 */
export const Launcher = GObject.registerClass(
class Launcher extends St.Widget {
    _init(providers, fallback, logo) {
        super._init({reactive: true, visible: false});

        this._providers = providers;
        this._fallback = fallback;
        this._logo = logo;
        this._results = [];
        this._rows = [];
        this._selected = 0;
        this._generation = 0;
        this._grab = null;

        this._box = new St.BoxLayout({
            style_class: 'modal-dialog gtrigger-box',
            orientation: Clutter.Orientation.VERTICAL,
            reactive: true,
        });
        this.add_child(this._box);

        this._entry = new St.Entry({
            style_class: 'gtrigger-entry',
            hint_text: _('Search…'),
            can_focus: true,
            x_expand: true,
            primary_icon: new St.Icon({
                icon_name: 'edit-find-symbolic',
                style_class: 'gtrigger-search-icon',
            }),
        });
        this._box.add_child(this._entry);

        this._separator = new St.Widget({style_class: 'gtrigger-separator'});
        this._box.add_child(this._separator);

        this._list = new St.BoxLayout({
            style_class: 'gtrigger-list',
            orientation: Clutter.Orientation.VERTICAL,
        });
        this._box.add_child(this._list);

        this._footerSeparator = new St.Widget({style_class: 'gtrigger-separator'});
        this._box.add_child(this._footerSeparator);
        this._footer = this._createFooter();
        this._box.add_child(this._footer);

        this._entry.clutter_text.connect('text-changed', () => this._update());
        // Clutter.Text consumes Enter and emits "activate" instead.
        this._entry.clutter_text.connect('activate',
            () => this._activate(this._selected));
        this._entry.clutter_text.connect('key-press-event',
            (actor, event) => this._onKeyPress(event));
        this.connect('button-press-event', (actor, event) => {
            // Only clicks outside of the box reach the layer itself.
            if (global.stage.get_event_actor(event) !== this)
                return Clutter.EVENT_PROPAGATE;
            this.close();
            return Clutter.EVENT_STOP;
        });

        Main.layoutManager.uiGroup.add_child(this);
    }

    _createFooter() {
        const footer = new St.BoxLayout({style_class: 'gtrigger-footer'});
        const brand = new St.BoxLayout({style_class: 'gtrigger-brand', x_expand: true});
        brand.add_child(new St.Icon({
            gicon: this._logo,
            style_class: 'gtrigger-logo',
            y_align: Clutter.ActorAlign.CENTER,
        }));
        brand.add_child(new St.Label({
            text: 'GTrigger',
            y_align: Clutter.ActorAlign.CENTER,
        }));
        footer.add_child(brand);

        const navigate = createHint(['↑', '↓'], _('Navigate'));
        const run = createHint(['↵'], '');
        const close = createHint(['Esc'], _('Close'));
        for (const {hint} of [navigate, run, close])
            footer.add_child(hint);

        this._runLabel = run.label;
        return footer;
    }

    get isOpen() {
        return this.visible;
    }

    toggle() {
        if (this.isOpen)
            this.close();
        else
            this.open();
    }

    open() {
        const grab = Main.pushModal(this, {actionMode: Shell.ActionMode.SYSTEM_MODAL});
        this._grab = grab;

        for (const provider of [...this._providers, this._fallback])
            Promise.resolve(provider.refresh?.()).catch(logError);

        const monitor = Main.layoutManager.currentMonitor;
        const scale = St.ThemeContext.get_for_stage(global.stage).scale_factor;
        const width = Math.min(WIDTH * scale, monitor.width);
        this.set_position(monitor.x, monitor.y);
        this.set_size(monitor.width, monitor.height);
        this._box.set_width(width);
        this._box.set_position(
            Math.floor((monitor.width - width) / 2),
            Math.floor(monitor.height / 5));

        // Start empty: rows of the previous search must not flash.
        this._entry.set_text('');
        this._results = [];
        this._showResults();
        Main.layoutManager.uiGroup.set_child_above_sibling(this, null);
        this.show();
        this._entry.grab_key_focus();
    }

    close() {
        if (!this.isOpen)
            return;

        this._generation++;
        this.hide();
        Main.popModal(this._grab);
        this._grab = null;
    }

    async _update() {
        const generation = ++this._generation;
        const query = this._entry.get_text();

        const lists = await Promise.all(this._providers.map(async provider => {
            try {
                return await provider.search(query);
            } catch (error) {
                logError(error);
                return [];
            }
        }));
        // The text changed, or the launcher closed, while searching.
        if (generation !== this._generation)
            return;

        const web = this._fallback.search(query);
        this._results = lists.flat()
            .sort((a, b) => b.score - a.score)
            .slice(0, MAX_RESULTS - web.length)
            .concat(web);
        this._showResults();
    }

    _showResults() {
        this._list.destroy_all_children();
        this._rows = this._results.map((result, index) => {
            const row = this._createRow(result);
            row.connect('clicked', () => this._activate(index));
            this._list.add_child(row);
            return row;
        });
        // With nothing to show, only the search field is left.
        const hasResults = this._rows.length > 0;
        for (const actor of [this._separator, this._list,
            this._footerSeparator, this._footer])
            actor.visible = hasResults;
        this._box.opacity = hasResults ? 255 : EMPTY_OPACITY;
        this._selected = 0;
        this._select(0);
        // The shadow spills out of the box: when the box shrinks, the screen
        // around it must be painted again or the old shadow stays there.
        this.queue_redraw();
    }

    _createRow(result) {
        const content = new St.BoxLayout({
            style_class: 'gtrigger-row-content',
            x_expand: true,
        });
        content.add_child(this._createIcon(result.icon));

        const title = new St.Label({
            text: result.title,
            style_class: 'gtrigger-title',
            y_align: Clutter.ActorAlign.CENTER,
        });
        const subtitle = new St.Label({
            text: result.subtitle,
            style_class: 'gtrigger-subtitle',
            x_expand: true,
            y_align: Clutter.ActorAlign.CENTER,
            opacity: 160,
        });
        const badge = new St.Label({
            text: describeKind(result.kind).badge,
            style_class: 'gtrigger-badge',
            y_align: Clutter.ActorAlign.CENTER,
        });
        for (const label of [title, subtitle])
            label.clutter_text.ellipsize = Pango.EllipsizeMode.END;
        // Long texts are cut, never the badge.
        badge.clutter_text.ellipsize = Pango.EllipsizeMode.NONE;

        for (const label of [title, subtitle, badge])
            content.add_child(label);

        return new St.Button({
            style_class: 'popup-menu-item gtrigger-row',
            child: content,
            x_expand: true,
        });
    }

    /**
     * Colour icons are shown as they are. Symbolic ones sit on a soft tile, so
     * that they take as much room without standing out.
     */
    _createIcon(source) {
        const icon = new St.Icon({fallback_icon_name: 'application-x-executable'});
        if (typeof source === 'string')
            icon.icon_name = source;
        else
            icon.gicon = source;

        const name = typeof source === 'string' ? source : source?.get_names?.()[0];
        const symbolic = Boolean(name?.endsWith('-symbolic'));
        icon.style_class = symbolic ? 'gtrigger-symbol' : 'gtrigger-icon';
        return new St.Bin({
            style_class: symbolic ? 'gtrigger-tile' : 'gtrigger-icon-slot',
            child: icon,
            y_align: Clutter.ActorAlign.CENTER,
        });
    }

    _select(index) {
        if (this._rows.length === 0)
            return;

        this._rows[this._selected]?.remove_style_pseudo_class('selected');
        this._selected = (index + this._rows.length) % this._rows.length;
        this._rows[this._selected].add_style_pseudo_class('selected');
        this._runLabel.text = describeKind(this._results[this._selected].kind).action;
    }

    _activate(index) {
        const result = this._results[index];
        if (!result)
            return;

        this.close();
        Main.overview.hide();
        result.activate();
    }

    _onKeyPress(event) {
        switch (event.get_key_symbol()) {
        case Clutter.KEY_Escape:
            this.close();
            break;
        case Clutter.KEY_Down:
        case Clutter.KEY_Tab:
            this._select(this._selected + 1);
            break;
        case Clutter.KEY_Up:
        case Clutter.KEY_ISO_Left_Tab:
            this._select(this._selected - 1);
            break;
        default:
            return Clutter.EVENT_PROPAGATE;
        }
        return Clutter.EVENT_STOP;
    }
});
