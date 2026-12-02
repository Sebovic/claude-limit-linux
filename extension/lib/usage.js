import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {readSmallText} from './files.js';

const LATEST_TIME = Date.UTC(9999, 0, 1);
const DAY_MS = 24 * 60 * 60 * 1000;
const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const ERROR_MESSAGES = {
    'no-data': 'Send a message in Claude Code to load limits',
    'bad-data': 'Unknown data format',
};

export function dataPath() {
    return GLib.build_filenamev([GLib.get_user_state_dir(), 'claude-usage', 'limits.json']);
}

function parseTime(text) {
    if (typeof text !== 'string') {
        return null;
    }
    const time = Date.parse(text);
    if (Number.isNaN(time) || time < 0 || time > LATEST_TIME) {
        return null;
    }
    return time;
}

function findWindow(limits, kind) {
    for (const limit of limits) {
        if (limit && limit.kind === kind && Number.isFinite(limit.percentUsed)) {
            const percent = Math.min(Math.max(limit.percentUsed, 0), 100);
            return {percent, resetsAt: parseTime(limit.resetsAt)};
        }
    }
    return null;
}

export function parseReading(text) {
    let data = null;
    try {
        data = JSON.parse(text);
    } catch (error) {
        return null;
    }
    if (!data || !Array.isArray(data.rateLimits)) {
        return null;
    }
    const fiveHour = findWindow(data.rateLimits, 'five_hour');
    const weekly = findWindow(data.rateLimits, 'seven_day');
    if (fiveHour === null && weekly === null) {
        return null;
    }
    return {fiveHour, weekly};
}

export async function readUsage(path, cancellable) {
    let text = null;
    try {
        text = await readSmallText(Gio.File.new_for_path(path), cancellable);
    } catch (error) {
        return {error: 'no-data', usage: null};
    }
    let usage = null;
    if (text !== null) {
        usage = parseReading(text);
    }
    if (usage === null) {
        return {error: 'bad-data', usage: null};
    }
    return {error: null, usage};
}

export function levelFor(percent) {
    const rounded = Math.round(percent);
    if (rounded >= 90) {
        return 'critical';
    }
    if (rounded >= 70) {
        return 'warning';
    }
    return 'normal';
}

export function formatPercent(window) {
    if (window === null) {
        return '—';
    }
    return `${Math.round(window.percent)}%`;
}

export function isOutdated(window, now) {
    return window.resetsAt !== null && window.resetsAt <= now;
}

export function nextReset(usage, now) {
    if (usage === null) {
        return null;
    }
    let next = null;
    for (const window of [usage.fiveHour, usage.weekly]) {
        if (window === null || window.resetsAt === null || window.resetsAt <= now) {
            continue;
        }
        if (next === null || window.resetsAt < next) {
            next = window.resetsAt;
        }
    }
    return next;
}

export function ringFraction(window, now) {
    if (window === null || isOutdated(window, now)) {
        return 0;
    }
    return Math.min(Math.max(window.percent, 0), 100) / 100;
}

function toDateTime(time, timeZone) {
    const seconds = Math.round(time / 60000) * 60;
    return GLib.DateTime.new_from_unix_utc(seconds).to_timezone(timeZone);
}

function formatClock(moment) {
    let hour = moment.get_hour() % 12;
    if (hour === 0) {
        hour = 12;
    }
    let period = 'AM';
    if (moment.get_hour() >= 12) {
        period = 'PM';
    }
    const minutes = String(moment.get_minute()).padStart(2, '0');
    return `${hour}:${minutes} ${period}`;
}

export function formatReset(resetsAt, now, timeZone = GLib.TimeZone.new_local()) {
    const moment = toDateTime(resetsAt, timeZone);
    if (resetsAt - now < DAY_MS) {
        return `Resets at ${formatClock(moment)}`;
    }
    return `Resets ${DAY_NAMES[moment.get_day_of_week() - 1]} ${formatClock(moment)}`;
}

export function errorMessage(code) {
    return ERROR_MESSAGES[code];
}
