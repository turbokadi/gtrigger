import Shell from 'gi://Shell';

import {englishWords, matchScore} from '../lib/match.js';

const PANEL = /^gnome-.+-panel\.desktop$/;

/** The panels of GNOME Settings: hidden applications, one per panel. */
export class SettingsProvider {
    constructor() {
        this._panels = [];
    }

    refresh() {
        this._panels = Shell.AppSystem.get_default().get_installed()
            .filter(info => PANEL.test(info.get_id()));
    }

    search(query) {
        if (query.trim().length < 2)
            return [];

        return this._panels
            .map(info => ({info, english: englishWords(info)}))
            .map(({info, english}) => ({
                kind: 'settings',
                title: info.get_display_name(),
                subtitle: info.get_description() ?? '',
                icon: info.get_icon(),
                score: Math.max(
                    ...[info.get_display_name(), english.name]
                        .map(name => matchScore(query, name) - 2),
                    ...[...info.get_keywords?.() ?? [], ...english.keywords]
                        .map(keyword => matchScore(query, keyword) - 35)),
                activate: () => info.launch([], global.create_app_launch_context(0, -1)),
            }))
            .filter(({score}) => score >= 45);
    }

    destroy() {
        this._panels = [];
    }
}
