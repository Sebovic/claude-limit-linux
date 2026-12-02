import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import System from 'system';

import {FileWatcher, FolderWatcher} from '../extension/lib/watch.js';

const EVENT_WAIT_MS = 1500;
const RETRY_WAIT_MS = 6000;

function wait(milliseconds) {
    return new Promise(resolve => {
        GLib.timeout_add(GLib.PRIORITY_DEFAULT, milliseconds, () => {
            resolve();
            return GLib.SOURCE_REMOVE;
        });
    });
}

function overwrite(path, text) {
    const file = Gio.File.new_for_path(path);
    file.replace_contents(new TextEncoder().encode(text), null, false, Gio.FileCreateFlags.NONE, null);
}

function writeInPlace(path, text) {
    const stream = Gio.File.new_for_path(path).open_readwrite(null);
    stream.get_output_stream().write_all(new TextEncoder().encode(text), null);
    stream.close(null);
}

function remove(path) {
    GLib.spawn_sync(null, ['rm', '-rf', path], null, GLib.SpawnFlags.SEARCH_PATH, null);
}

const failures = [];
let checks = 0;

function check(name, condition) {
    checks += 1;
    if (!condition) {
        failures.push(name);
    }
}

async function run() {
    const root = GLib.Dir.make_tmp('claude-watch-XXXXXX');
    const folder = GLib.build_filenamev([root, 'state', 'claude-usage']);
    const path = GLib.build_filenamev([folder, 'limits.json']);

    let events = 0;
    const watcher = new FileWatcher(path, () => {
        events += 1;
    });
    watcher.start();
    await wait(300);
    check('the missing folder is created', GLib.file_test(folder, GLib.FileTest.IS_DIR));
    check('starting reports nothing', events === 0);

    overwrite(path, 'first');
    await wait(EVENT_WAIT_MS);
    check('a new file is reported once', events === 1);

    events = 0;
    writeInPlace(path, 'second');
    await wait(EVENT_WAIT_MS);
    check('a write in place is reported once', events === 1);

    events = 0;
    overwrite(path, 'third');
    await wait(EVENT_WAIT_MS);
    check('a replaced file is reported once', events === 1);

    events = 0;
    overwrite(GLib.build_filenamev([folder, 'other.json']), 'other');
    await wait(EVENT_WAIT_MS);
    check('other files are ignored', events === 0);

    remove(path);
    await wait(EVENT_WAIT_MS);
    check('a removed file is reported', events === 1);

    events = 0;
    overwrite(path, 'fourth');
    watcher.stop();
    await wait(EVENT_WAIT_MS);
    check('nothing is reported after stop', events === 0);

    const marks = GLib.build_filenamev([folder, 'activity']);
    const mark = GLib.build_filenamev([marks, 'session.json']);
    const folderWatcher = new FolderWatcher(marks, () => {
        events += 1;
    });
    folderWatcher.start();
    await wait(300);
    check('the watched folder is created', GLib.file_test(marks, GLib.FileTest.IS_DIR));
    check('watching a folder reports nothing', events === 0);

    overwrite(mark, 'first');
    await wait(EVENT_WAIT_MS);
    check('a new file in the folder is reported once', events === 1);

    events = 0;
    writeInPlace(mark, 'second');
    await wait(EVENT_WAIT_MS);
    check('a changed file in the folder is reported once', events === 1);

    events = 0;
    remove(marks);
    await wait(EVENT_WAIT_MS);
    check('a removed folder is reported', events > 0);

    GLib.mkdir_with_parents(marks, 0o700);
    await wait(RETRY_WAIT_MS);
    events = 0;
    overwrite(mark, 'after return');
    await wait(EVENT_WAIT_MS);
    check('a returned folder is watched again', events === 1);

    events = 0;
    overwrite(mark, 'third');
    folderWatcher.stop();
    await wait(EVENT_WAIT_MS);
    check('a stopped folder watcher reports nothing', events === 0);

    remove(root);
}

const loop = new GLib.MainLoop(null, false);

async function main() {
    try {
        await run();
    } catch (error) {
        failures.push(`crashed: ${error.message}`);
    }
    for (const failure of failures) {
        printerr(`FAIL ${failure}`);
    }
    print(`${checks - failures.length}/${checks} passed`);
    loop.quit();
}

main();
loop.run();

if (failures.length > 0) {
    System.exit(1);
}
