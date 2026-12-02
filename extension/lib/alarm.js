import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {nextReset} from './usage.js';

const MARGIN_MS = 50;
const MAX_WAIT_MS = 60 * 60 * 1000;
const LOGIN_NAME = 'org.freedesktop.login1';
const LOGIN_INTERFACE = 'org.freedesktop.login1.Manager';
const LOGIN_PATH = '/org/freedesktop/login1';

export class ResetAlarm {
    constructor(onReset, connection = Gio.DBus.system) {
        this._onReset = onReset;
        this._connection = connection;
        this._usage = null;
        this._timerId = 0;
        this._sleepId = 0;
    }

    start() {
        this._sleepId = this._connection.signal_subscribe(
            LOGIN_NAME,
            LOGIN_INTERFACE,
            'PrepareForSleep',
            LOGIN_PATH,
            null,
            Gio.DBusSignalFlags.NONE,
            (connection, sender, path, iface, signal, parameters) => this._handleSleep(parameters));
    }

    schedule(usage) {
        this._usage = usage;
        this._arm();
    }

    stop() {
        this._clearTimer();
        if (this._sleepId !== 0) {
            this._connection.signal_unsubscribe(this._sleepId);
            this._sleepId = 0;
        }
        this._usage = null;
    }

    _handleSleep(parameters) {
        const [isGoingToSleep] = parameters.deepUnpack();
        if (isGoingToSleep) {
            return;
        }
        this._ring();
    }

    _ring() {
        this._onReset();
        this._arm();
    }

    _arm() {
        this._clearTimer();
        const now = Date.now();
        const reset = nextReset(this._usage, now);
        if (reset === null) {
            return;
        }
        const delay = Math.min(reset - now + MARGIN_MS, MAX_WAIT_MS);
        this._timerId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, delay, () => {
            this._timerId = 0;
            this._ring();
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
