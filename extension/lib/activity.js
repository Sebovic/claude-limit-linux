import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {isRealFolder, readSmallText} from './files.js';

const MAX_AHEAD_MS = 5 * 60 * 1000;
const STALE_SECONDS = 24 * 60 * 60;
const BATCH_SIZE = 50;
const ATTRIBUTES = 'standard::name,time::modified';

Gio._promisify(Gio.File.prototype, 'delete_async');
Gio._promisify(Gio.File.prototype, 'enumerate_children_async');
Gio._promisify(Gio.FileEnumerator.prototype, 'next_files_async');

export function activityFolder() {
    return GLib.build_filenamev([GLib.get_user_state_dir(), 'claude-usage', 'activity']);
}

export function parseBusyUntil(text) {
    let data = null;
    try {
        data = JSON.parse(text);
    } catch (error) {
        return 0;
    }
    if (!data || typeof data.busyUntil !== 'number') {
        return 0;
    }
    return data.busyUntil;
}

async function readMark(file, cancellable) {
    try {
        const text = await readSmallText(file, cancellable);
        if (text === null) {
            return 0;
        }
        return parseBusyUntil(text);
    } catch (error) {
        return 0;
    }
}

async function removeStale(file, cancellable) {
    try {
        await file.delete_async(GLib.PRIORITY_DEFAULT, cancellable);
    } catch (error) {
        console.debug(`claude-usage: cannot remove an old mark: ${error.message}`);
    }
}

async function listFolder(folder, cancellable) {
    const entries = [];
    try {
        const enumerator = await folder.enumerate_children_async(
            ATTRIBUTES, Gio.FileQueryInfoFlags.NONE, GLib.PRIORITY_DEFAULT, cancellable);
        let batch = await enumerator.next_files_async(BATCH_SIZE, GLib.PRIORITY_DEFAULT, cancellable);
        while (batch.length > 0) {
            entries.push(...batch);
            batch = await enumerator.next_files_async(BATCH_SIZE, GLib.PRIORITY_DEFAULT, cancellable);
        }
    } catch (error) {
        return [];
    }
    return entries;
}

export async function readBusyUntil(path, now, cancellable) {
    const folder = Gio.File.new_for_path(path);
    const canRemove = await isRealFolder(folder, cancellable);
    let latest = 0;
    for (const entry of await listFolder(folder, cancellable)) {
        if (!entry.get_name().endsWith('.json')) {
            continue;
        }
        const file = folder.get_child(entry.get_name());
        const modified = entry.get_attribute_uint64('time::modified');
        if (now / 1000 - modified > STALE_SECONDS) {
            if (canRemove) {
                await removeStale(file, cancellable);
            }
            continue;
        }
        const busyUntil = await readMark(file, cancellable);
        if (busyUntil - now <= MAX_AHEAD_MS) {
            latest = Math.max(latest, busyUntil);
        }
    }
    return latest;
}
