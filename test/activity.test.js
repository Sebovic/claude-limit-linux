import GLib from 'gi://GLib';
import Gio from 'gi://Gio';
import System from 'system';

import * as Activity from '../extension/lib/activity.js';
import {dataPath} from '../extension/lib/usage.js';

const failures = [];
let checks = 0;

function check(name, condition) {
    checks += 1;
    if (!condition) {
        failures.push(name);
    }
}

function same(name, actual, expected) {
    check(`${name}: ${JSON.stringify(actual)}`, JSON.stringify(actual) === JSON.stringify(expected));
}

function write(path, text) {
    const file = Gio.File.new_for_path(path);
    file.replace_contents(new TextEncoder().encode(text), null, false, Gio.FileCreateFlags.NONE, null);
}

function run_command(argv) {
    GLib.spawn_sync(null, argv, null, GLib.SpawnFlags.SEARCH_PATH, null);
}

async function run() {
    const limitsFolder = Gio.File.new_for_path(dataPath()).get_parent().get_path();
    same('activity sits next to the limits', Activity.activityFolder(), `${limitsFolder}/activity`);

    same('a mark is read', Activity.parseBusyUntil('{"busyUntil":95000}'), 95000);
    same('broken text means idle', Activity.parseBusyUntil('{"busyUntil":'), 0);
    same('a missing value means idle', Activity.parseBusyUntil('{}'), 0);
    same('a text value means idle', Activity.parseBusyUntil('{"busyUntil":"95000"}'), 0);
    same('null means idle', Activity.parseBusyUntil('null'), 0);

    const root = GLib.Dir.make_tmp('claude-activity-XXXXXX');
    const folder = GLib.build_filenamev([root, 'activity']);
    const now = Date.now();
    const cancellable = new Gio.Cancellable();

    same('a missing folder means idle', await Activity.readBusyUntil(folder, now, cancellable), 0);

    GLib.mkdir_with_parents(folder, 0o700);
    same('an empty folder means idle', await Activity.readBusyUntil(folder, now, cancellable), 0);

    write(`${folder}/first.json`, '{"busyUntil":1000}');
    write(`${folder}/second.json`, '{"busyUntil":3000}');
    write(`${folder}/third.json`, '{"busyUntil":2000}');
    write(`${folder}/broken.json`, 'nonsense');
    write(`${folder}/notes.txt`, '{"busyUntil":9000}');
    same('the latest mark wins', await Activity.readBusyUntil(folder, now, cancellable), 3000);

    write(`${folder}/old.json`, '{"busyUntil":8000}');
    run_command(['touch', '-d', '2 days ago', `${folder}/old.json`]);
    same('an old file does not count', await Activity.readBusyUntil(folder, now, cancellable), 3000);
    check('an old file is removed', !GLib.file_test(`${folder}/old.json`, GLib.FileTest.EXISTS));
    check('a fresh file is kept', GLib.file_test(`${folder}/first.json`, GLib.FileTest.EXISTS));
    check('a foreign file is kept', GLib.file_test(`${folder}/notes.txt`, GLib.FileTest.EXISTS));

    write(`${folder}/far.json`, '{"busyUntil":1e300}');
    write(`${folder}/hour.json`, `{"busyUntil":${now + 3600000}}`);
    same('a mark far in the future is ignored', await Activity.readBusyUntil(folder, now, cancellable), 3000);

    write(`${folder}/near.json`, `{"busyUntil":${now + 90000}}`);
    same('a mark of a running turn counts', await Activity.readBusyUntil(folder, now, cancellable), now + 90000);

    write(`${folder}/big.json`, `{"busyUntil":${now + 120000}}${' '.repeat(70000)}`);
    same('a huge mark is ignored', await Activity.readBusyUntil(folder, now, cancellable), now + 90000);

    run_command(['mkfifo', `${folder}/pipe.json`]);
    same('a named pipe is ignored', await Activity.readBusyUntil(folder, now, cancellable), now + 90000);

    const target = GLib.build_filenamev([root, 'target']);
    const link = GLib.build_filenamev([root, 'link']);
    GLib.mkdir_with_parents(target, 0o700);
    write(`${target}/old.json`, '{"busyUntil":8000}');
    write(`${target}/fresh.json`, '{"busyUntil":4000}');
    run_command(['touch', '-d', '2 days ago', `${target}/old.json`]);
    run_command(['ln', '-s', target, link]);
    same('marks behind a link are read', await Activity.readBusyUntil(link, now, cancellable), 4000);
    check('nothing is removed behind a link', GLib.file_test(`${target}/old.json`, GLib.FileTest.EXISTS));

    run_command(['rm', '-rf', root]);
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
