import Shell from 'gi://Shell';

import {gettext as _} from 'resource:///org/gnome/shell/extensions/extension.js';

import {englishWords, matchScore, stripKeyword} from '../lib/match.js';

export class ApplicationsProvider {
    refresh() {
        this._apps = Shell.AppSystem.get_default().get_installed()
            .filter(info => info.should_show());
    }

    search(query) {
        // Translators: keywords typed before a name, separated by "|".
        const term = stripKeyword(query, `open|${_('open')}`) ?? query;
        const appSystem = Shell.AppSystem.get_default();
        const usage = Shell.AppUsage.get_default();

        return this._apps
            .map(info => ({info, score: this._score(term, info)}))
            .filter(({score}) => score > 0)
            .sort((a, b) => b.score - a.score ||
                usage.compare(a.info.get_id(), b.info.get_id()))
            .map(({info, score}) => ({
                kind: 'application',
                title: info.get_display_name(),
                subtitle: info.get_description() ?? '',
                icon: info.get_icon(),
                score,
                activate: () => appSystem.lookup_app(info.get_id())?.activate(),
            }));
    }

    _score(term, info) {
        const english = englishWords(info);
        const keywords = [...info.get_keywords?.() ?? [], ...english.keywords];
        return Math.max(
            matchScore(term, info.get_display_name()),
            matchScore(term, info.get_name()) - 5,
            matchScore(term, english.name) - 5,
            ...keywords.map(keyword => matchScore(term, keyword) - 30));
    }

    destroy() {
        this._apps = [];
    }
}
