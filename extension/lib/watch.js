import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

const SETTLE_MS = 50;

export class FileWatcher {
    constructor(path, onChange) {
        this._path = path;
        this._onChange = onChange;
        this._monitor = null;
        this._timerId = 0;
    }

    start() {
        try {
            this._monitor = this._createMonitor(this._path);
        } catch (error) {
            console.warn(`claude-usage: cannot watch the data: ${error.message}`);
            return;
        }
        this._monitor.connect('changed', () => this._settle());
    }

    _createMonitor(path) {
        const file = Gio.File.new_for_path(path);
        GLib.mkdir_with_parents(file.get_parent().get_path(), 0o700);
        return file.monitor_file(Gio.FileMonitorFlags.WATCH_MOVES, null);
    }

    stop() {
        this._clearTimer();
        if (this._monitor !== null) {
            this._monitor.cancel();
            this._monitor = null;
        }
    }

    _settle() {
        this._clearTimer();
        this._timerId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, SETTLE_MS, () => {
            this._timerId = 0;
            this._onChange();
            return GLib.SOURCE_REMOVE;
        });
    }

    _clearTimer() {
        if (this._timerId !== 0) {
            GLib.source_remove(this._timerId);
            this._timerId = 0;
        }
    }
}

export class FolderWatcher extends FileWatcher {
    _createMonitor(path) {
        GLib.mkdir_with_parents(path, 0o700);
        return Gio.File.new_for_path(path).monitor_directory(Gio.FileMonitorFlags.WATCH_MOVES, null);
    }
}
