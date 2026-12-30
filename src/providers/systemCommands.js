import * as SystemActions from 'resource:///org/gnome/shell/misc/systemActions.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as Screenshot from 'resource:///org/gnome/shell/ui/screenshot.js';

import {matchScore} from '../lib/match.js';

// The actions of the Super menu, with its names, keywords and translations.
// The Shell only knows the keywords of the session, so English ones are here.
const ACTIONS = {
    'open-screenshot-ui': ['screenshot', 'screen shot', 'capture', 'record', 'screencast'],
    'lock-screen': ['lock screen'],
    'suspend': ['suspend', 'sleep'],
    'logout': ['log out', 'logout', 'sign out'],
    'restart': ['restart', 'reboot'],
    'power-off': ['power off', 'shutdown', 'shut down'],
    'switch-user': ['switch user'],
    'lock-orientation': ['lock orientation', 'rotation'],
};

// Above a mere keyword of an application or of a settings panel.
const SCORE = 70;

export class SystemCommandsProvider {
    constructor() {
        this._actions = SystemActions.getDefault();
        this._hiddenId = 0;
    }

    refresh() {
        this._actions.forceUpdate();
    }

    search(query) {
        const words = query.trim().split(/\s+/);
        // One letter is too vague to offer to power off the computer.
        if (query.trim().length < 2)
            return [];

        const translated = this._actions.getMatchingActions(words);
        const available = {
            'open-screenshot-ui': true,
            'lock-screen': this._actions.canLockScreen,
            'suspend': this._actions.canSuspend,
            'logout': this._actions.canLogout,
            'restart': this._actions.canRestart,
            'power-off': this._actions.canPowerOff,
            'switch-user': this._actions.canSwitchUser,
            'lock-orientation': this._actions.canLockOrientation,
        };
        return Object.entries(ACTIONS)
            .filter(([id, english]) => available[id] && (translated.includes(id) ||
                english.some(word => matchScore(query, word) >= 60)))
            .map(([id]) => id)
            .map(id => ({
                kind: 'system',
                title: this._actions.getName(id),
                subtitle: '',
                icon: this._actions.getIconName(id),
                score: Math.max(SCORE, matchScore(query, this._actions.getName(id))),
                activate: () => id === 'open-screenshot-ui'
                    ? this._openScreenshot() : this._actions.activateAction(id),
            }));
    }

    /**
     * The action of the Shell waits for the overview to close, even when it is
     * not open, so the screenshot tool is opened from here.
     */
    _openScreenshot() {
        if (!Main.overview.visible) {
            Screenshot.showScreenshotUI();
            return;
        }

        this._hiddenId ||= Main.overview.connect('hidden', () => {
            this._disconnect();
            Screenshot.showScreenshotUI();
        });
    }

    _disconnect() {
        if (this._hiddenId) {
            Main.overview.disconnect(this._hiddenId);
            this._hiddenId = 0;
        }
    }

    destroy() {
        this._disconnect();
    }
}
