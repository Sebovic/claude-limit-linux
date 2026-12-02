import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import * as Activity from './lib/activity.js';
import {ResetAlarm} from './lib/alarm.js';
import {Bar} from './lib/bar.js';
import {Mascot} from './lib/mascot.js';
import {Ring} from './lib/ring.js';
import * as Usage from './lib/usage.js';
import {FileWatcher, FolderWatcher} from './lib/watch.js';

const TITLE = 'Plan usage limits';
const FRESH_OPACITY = 255;
const STALE_OPACITY = 140;
const MUTED_OPACITY = 160;

export default class ClaudeUsageExtension extends Extension {
    enable() {
        this._cancellable = new Gio.Cancellable();
        this._dataPath = Usage.dataPath();
        this._usage = null;
        this._error = null;
        this._activityFolder = Activity.activityFolder();
        this._activityReads = 0;
        this._buildIndicator();
        this._render();
        this._watcher = new FileWatcher(this._dataPath, () => this._load());
        this._watcher.start();
        this._activityWatcher = new FolderWatcher(this._activityFolder, () => this._loadActivity());
        this._activityWatcher.start();
        this._alarm = new ResetAlarm(() => this._render());
        this._alarm.start();
        this._load();
        this._loadActivity();
    }

    disable() {
        this._cancellable.cancel();
        this._watcher.stop();
        this._activityWatcher.stop();
        this._mascot.stop();
        this._alarm.stop();
        this._indicator.destroy();
        this._cancellable = null;
        this._watcher = null;
        this._activityWatcher = null;
        this._activityFolder = null;
        this._mascot = null;
        this._alarm = null;
        this._dataPath = null;
        this._usage = null;
        this._error = null;
        this._indicator = null;
        this._box = null;
        this._fiveHourRing = null;
        this._weeklyRing = null;
        this._rows = null;
    }

    async _load() {
        const cancellable = this._cancellable;
        const result = await Usage.readUsage(this._dataPath, cancellable);
        if (cancellable.is_cancelled()) {
            return;
        }
        if (result.error === 'bad-data' && this._error !== 'bad-data') {
            console.warn(`claude-usage: ${result.error}`);
        }
        if (result.error !== 'bad-data') {
            this._usage = result.usage;
        }
        this._error = result.error;
        this._alarm.schedule(this._usage);
        this._render();
    }

    async _loadActivity() {
        const cancellable = this._cancellable;
        this._activityReads += 1;
        const read = this._activityReads;
        const busyUntil = await Activity.readBusyUntil(this._activityFolder, Date.now(), cancellable);
        if (cancellable.is_cancelled() || read !== this._activityReads) {
            return;
        }
        this._mascot.workUntil(busyUntil);
    }

    _buildIndicator() {
        this._indicator = new PanelMenu.Button(0.5, 'Claude usage', false);
        this._box = new St.BoxLayout({style_class: 'claude-usage-box'});
        this._mascot = new Mascot(this._createLogo());
        this._box.add_child(this._mascot.actor);
        this._fiveHourRing = this._addPanelRing('5h');
        this._weeklyRing = this._addPanelRing('7d');
        this._indicator.add_child(this._box);

        this._buildMenu();
        this._indicator.menu.connect('open-state-changed', (menu, open) => {
            if (open) {
                this._render();
            }
        });
        Main.panel.addToStatusArea(this.uuid, this._indicator, 0, 'right');
    }

    _buildMenu() {
        this._indicator.menu.box.add_style_class_name('claude-usage-menu');
        this._indicator.menu.addMenuItem(this._createStaticItem(this._createMutedLabel(TITLE)));
        this._rows = new PopupMenu.PopupMenuSection();
        this._indicator.menu.addMenuItem(this._rows);
    }

    _createLogo() {
        const path = GLib.build_filenamev([this.path, 'icons', 'clawd.svg']);
        return new St.Icon({
            gicon: Gio.icon_new_for_string(path),
            style_class: 'claude-usage-logo',
            y_align: Clutter.ActorAlign.CENTER,
        });
    }

    _createPanelLabel(text) {
        return new St.Label({text, y_align: Clutter.ActorAlign.CENTER});
    }

    _createMutedLabel(text) {
        return new St.Label({text, opacity: MUTED_OPACITY});
    }

    _createStaticItem(child) {
        const item = new PopupMenu.PopupBaseMenuItem({activate: false, hover: false, can_focus: false});
        item.add_child(child);
        return item;
    }

    _addPanelRing(title) {
        const group = new St.BoxLayout({style_class: 'claude-usage-group'});
        const ring = new Ring();
        group.add_child(this._createPanelLabel(title));
        group.add_child(ring.actor);
        this._box.add_child(group);
        return ring;
    }

    _render() {
        const now = Date.now();
        this._renderPanel(now);
        this._renderMenu(now);
    }

    _renderPanel(now) {
        let fiveHour = null;
        let weekly = null;
        if (this._usage !== null) {
            fiveHour = this._usage.fiveHour;
            weekly = this._usage.weekly;
        }
        this._showRing(this._fiveHourRing, fiveHour, now);
        this._showRing(this._weeklyRing, weekly, now);
        if (this._usage !== null && this._error === null) {
            this._box.opacity = FRESH_OPACITY;
        } else {
            this._box.opacity = STALE_OPACITY;
        }
    }

    _showRing(ring, window, now) {
        const fraction = Usage.ringFraction(window, now);
        ring.show(fraction, Usage.levelFor(fraction * 100));
    }

    _renderMenu(now) {
        this._rows.removeAll();
        if (this._usage !== null) {
            this._addWindowRow('5-hour limit', this._usage.fiveHour, now);
            this._addWindowRow('Weekly · all models', this._usage.weekly, now);
        }
        if (this._error !== null) {
            this._addMessageRow(Usage.errorMessage(this._error), 'claude-usage-warning');
        } else if (this._usage === null) {
            this._addMessageRow('Loading…', '');
        }
    }

    _addWindowRow(title, window, now) {
        if (window === null) {
            return;
        }
        let reset = '';
        let percent = Usage.formatPercent(window);
        if (Usage.isOutdated(window, now)) {
            reset = 'Waiting for new data';
            percent = '—';
        } else if (window.resetsAt !== null) {
            reset = Usage.formatReset(window.resetsAt, now);
        }
        const fraction = Usage.ringFraction(window, now);
        const bar = new Bar(fraction, Usage.levelFor(fraction * 100));

        const line = new St.BoxLayout({style_class: 'claude-usage-line'});
        const name = new St.Label({text: title, x_expand: true});
        line.add_child(name);
        line.add_child(this._createMutedLabel(reset));
        line.add_child(this._createMutedLabel(percent));

        const column = new St.BoxLayout({
            orientation: Clutter.Orientation.VERTICAL,
            style_class: 'claude-usage-window',
            x_expand: true,
        });
        column.add_child(line);
        column.add_child(bar.actor);
        this._rows.addMenuItem(this._createStaticItem(column));
    }

    _addMessageRow(text, styleClass) {
        const label = new St.Label({text, style_class: styleClass});
        this._rows.addMenuItem(this._createStaticItem(label));
    }
}
