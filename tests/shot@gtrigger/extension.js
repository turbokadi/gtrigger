/*
 * Development only, loaded by "go-task screenshot" in a throwaway headless
 * Shell: types each query of GTRIGGER_QUERIES and saves a PNG of the launcher.
 * A query is [file name, text].
 */
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

Gio._promisify(Shell.Screenshot.prototype, 'screenshot_area');

const MARGIN = 48;
const wait = ms => new Promise(resolve =>
    GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => {
        resolve();
        return GLib.SOURCE_REMOVE;
    }));

export default class ShotExtension extends Extension {
    enable() {
        this._run().catch(logError).finally(() => global.context.terminate());
    }

    disable() {}

    async _run() {
        const directory = GLib.getenv('GTRIGGER_SHOTS');
        const queries = JSON.parse(GLib.getenv('GTRIGGER_QUERIES'));

        // Let the Shell finish starting, then leave the overview.
        await wait(4000);
        Main.overview.hide();
        await wait(1500);

        const extension = Main.extensionManager.lookup('gtrigger@turbokadi').stateObj;
        const launcher = extension._launcher;
        // There is no session manager here: show every system command anyway.
        const actions = extension._providers
            .find(provider => provider._actions)._actions;
        actions.forceUpdate = () => {};
        for (const action of actions._actions.values())
            action.available = true;
        for (const [name, query] of queries) {
            launcher.open();
            launcher._entry.set_text(query);
            await wait(1500);

            const box = launcher._box;
            const [x, y] = box.get_transformed_position();
            const stream = Gio.File.new_for_path(`${directory}/${name}.png`)
                .replace(null, false, Gio.FileCreateFlags.NONE, null);
            await new Shell.Screenshot().screenshot_area(
                Math.floor(x - MARGIN), Math.floor(y - MARGIN),
                Math.ceil(box.width + 2 * MARGIN), Math.ceil(box.height + 2 * MARGIN),
                stream);
            stream.close(null);
            launcher.close();
            await wait(300);
        }
    }
}
