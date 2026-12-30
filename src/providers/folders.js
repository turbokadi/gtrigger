import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {gettext as _} from 'resource:///org/gnome/shell/extensions/extension.js';

import {matchScore, normalize, stripKeyword} from '../lib/match.js';

Gio._promisify(Gio.File.prototype, 'enumerate_children_async');
Gio._promisify(Gio.File.prototype, 'load_contents_async');
Gio._promisify(Gio.FileEnumerator.prototype, 'next_files_async');

const BATCH = 200;

/** Lists the visible sub-folders of `directory` without blocking the Shell. */
async function listFolders(directory, cancellable) {
    const folders = [];
    try {
        const enumerator = await directory.enumerate_children_async(
            'standard::name,standard::type,standard::is-hidden',
            Gio.FileQueryInfoFlags.NONE, GLib.PRIORITY_DEFAULT, cancellable);
        let infos;
        do {
            infos = await enumerator.next_files_async(
                BATCH, GLib.PRIORITY_DEFAULT, cancellable);
            for (const info of infos) {
                if (info.get_file_type() === Gio.FileType.DIRECTORY && !info.get_is_hidden())
                    folders.push(enumerator.get_child(info));
            }
        } while (infos.length > 0);
    } catch (error) {
        // Missing or unreadable folders simply give no result.
        if (!(error instanceof Gio.IOErrorEnum))
            throw error;
    }
    return folders;
}

/** Folders pinned in the Files sidebar. */
async function listBookmarks(cancellable) {
    const file = Gio.File.new_for_path(GLib.build_filenamev(
        [GLib.get_user_config_dir(), 'gtk-3.0', 'bookmarks']));
    try {
        const [contents] = await file.load_contents_async(cancellable);
        return new TextDecoder().decode(contents).split('\n')
            .filter(line => line.startsWith('file://'))
            .map(line => Gio.File.new_for_uri(line.split(' ')[0]));
    } catch (error) {
        if (!(error instanceof Gio.IOErrorEnum))
            throw error;
        return [];
    }
}

export class FoldersProvider {
    constructor() {
        this._folders = [];
        this._cancellable = null;
    }

    async refresh() {
        this._cancellable?.cancel();
        this._cancellable = new Gio.Cancellable();

        const home = Gio.File.new_for_path(GLib.get_home_dir());
        const special = Object.values(GLib.UserDirectory)
            .filter(id => Number.isInteger(id) && id >= 0 && id < GLib.UserDirectory.N_DIRECTORIES)
            .map(id => GLib.get_user_special_dir(id))
            .filter(path => path !== null)
            .map(path => Gio.File.new_for_path(path));
        this._loading = Promise.all([
            listBookmarks(this._cancellable),
            listFolders(home, this._cancellable),
        ]).then(([bookmarks, children]) => {
            const unique = new Map();
            for (const folder of [home, ...special, ...bookmarks, ...children])
                unique.set(folder.get_uri(), folder);
            this._folders = [...unique.values()];
        });
        await this._loading;
    }

    /** Only answers to "open <name>" or "open <path>". */
    async search(query) {
        // Translators: keywords typed before a name, separated by "|".
        const term = stripKeyword(query, `open|${_('open')}`);
        if (!term)
            return [];

        if (term.startsWith('~') || term.startsWith('/'))
            return this._searchPath(term);

        await this._loading;
        return this._folders
            .map(folder => ({folder, score: matchScore(term, folder.get_basename())}))
            .filter(({score}) => score > 0)
            .sort((a, b) => b.score - a.score)
            .map(({folder, score}) => this._result(folder, score + 5));
    }

    async _searchPath(term) {
        const path = term.replace(/^~/, GLib.get_home_dir());
        const slash = path.lastIndexOf('/');
        const parent = Gio.File.new_for_path(slash <= 0 ? '/' : path.slice(0, slash));
        const prefix = normalize(path.slice(slash + 1));

        const children = (await listFolders(parent, this._cancellable))
            .filter(folder => normalize(folder.get_basename()).startsWith(prefix))
            .sort((a, b) => a.get_basename().localeCompare(b.get_basename()))
            .map(folder => this._result(folder, 90));

        // A path ending with "/" also offers the folder itself.
        if (!prefix && parent.query_file_type(Gio.FileQueryInfoFlags.NONE, null) === Gio.FileType.DIRECTORY)
            children.unshift(this._result(parent, 100));
        return children;
    }

    _result(folder, score) {
        const path = folder.get_path() ?? folder.get_uri();
        return {
            kind: 'folder',
            title: folder.get_basename(),
            subtitle: path.replace(GLib.get_home_dir(), '~'),
            icon: 'folder',
            score,
            activate: () => Gio.AppInfo.launch_default_for_uri_async(
                folder.get_uri(), global.create_app_launch_context(0, -1), null,
                (source, result) => {
                    try {
                        Gio.AppInfo.launch_default_for_uri_finish(result);
                    } catch (error) {
                        logError(error);
                    }
                }),
        };
    }

    destroy() {
        this._cancellable?.cancel();
        this._cancellable = null;
        this._folders = [];
    }
}
