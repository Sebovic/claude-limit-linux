import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import System from 'system';

import {ResetAlarm} from '../extension/lib/alarm.js';

const BUS_WAIT_MS = 300;
const RESET_MS = 1000;
const LATER_RESET_MS = 2500;
const FAR_RESET_MS = 60000;
const TWO_MONTHS_MS = 60 * 24 * 60 * 60 * 1000;

function wait(milliseconds) {
    return new Promise(resolve => {
        GLib.timeout_add(GLib.PRIORITY_DEFAULT, milliseconds, () => {
            resolve();
            return GLib.SOURCE_REMOVE;
        });
    });
}

function usageResettingIn(first, second) {
    const now = Date.now();
    const usage = {fiveHour: {percent: 1, resetsAt: now + first}, weekly: null};
    if (second !== undefined) {
        usage.weekly = {percent: 2, resetsAt: now + second};
    }
    return usage;
}

function emitSleep(connection, isStarting) {
    connection.emit_signal(
        null,
        '/org/freedesktop/login1',
        'org.freedesktop.login1.Manager',
        'PrepareForSleep',
        new GLib.Variant('(b)', [isStarting]));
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
    const connection = Gio.DBus.session;
    const owner = Gio.bus_own_name_on_connection(
        connection, 'org.freedesktop.login1', Gio.BusNameOwnerFlags.DO_NOT_QUEUE, null, null);
    await wait(BUS_WAIT_MS);

    const calls = [];
    const alarm = new ResetAlarm(() => {
        calls.push(Date.now());
    }, connection);
    alarm.start();
    await wait(BUS_WAIT_MS);

    alarm.schedule(null);
    await wait(BUS_WAIT_MS);
    check('nothing rings without data', calls.length === 0);

    const single = usageResettingIn(RESET_MS);
    alarm.schedule(single);
    await wait(RESET_MS / 2);
    check('nothing rings before the reset', calls.length === 0);
    await wait(RESET_MS);
    check('the alarm rings once at the reset', calls.length === 1);
    check('the alarm rings after the reset time', calls[0] >= single.fiveHour.resetsAt);
    check('the alarm rings within a quarter second', calls[0] - single.fiveHour.resetsAt < 250);

    calls.length = 0;
    alarm.schedule(usageResettingIn(RESET_MS, LATER_RESET_MS));
    await wait(LATER_RESET_MS + RESET_MS);
    check('the alarm moves on to the next reset', calls.length === 2);

    calls.length = 0;
    alarm.schedule(usageResettingIn(RESET_MS));
    alarm.schedule(usageResettingIn(FAR_RESET_MS));
    await wait(RESET_MS * 2);
    check('new data replaces the old alarm', calls.length === 0);

    emitSleep(connection, true);
    await wait(BUS_WAIT_MS);
    check('going to sleep rings nothing', calls.length === 0);

    emitSleep(connection, false);
    await wait(BUS_WAIT_MS);
    check('waking up rings once', calls.length === 1);

    calls.length = 0;
    alarm.schedule(usageResettingIn(RESET_MS));
    alarm.stop();
    emitSleep(connection, false);
    await wait(RESET_MS * 2);
    check('nothing rings after stop', calls.length === 0);

    calls.length = 0;
    let isRefused = false;
    try {
        alarm.schedule(usageResettingIn(TWO_MONTHS_MS));
    } catch (error) {
        isRefused = true;
    }
    await wait(BUS_WAIT_MS);
    check('a reset two months ahead is accepted', !isRefused);
    check('a reset two months ahead rings nothing yet', calls.length === 0);
    alarm.stop();

    Gio.bus_unown_name(owner);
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
