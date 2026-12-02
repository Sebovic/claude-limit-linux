import GLib from 'gi://GLib';
import System from 'system';

import * as Usage from '../extension/lib/usage.js';

let passed = 0;
const failures = [];
const tests = [];

function test(name, body) {
    tests.push({name, body});
}

function assertEqual(actual, expected) {
    const actualText = JSON.stringify(actual);
    const expectedText = JSON.stringify(expected);
    if (actualText !== expectedText) {
        throw new Error(`expected ${expectedText}, got ${actualText}`);
    }
}

const NOW = Date.parse('2026-11-30T11:30:00Z');
const UTC = GLib.TimeZone.new_utc();

const SAMPLE = {
    measuredAt: NOW,
    rateLimits: [
        {kind: 'five_hour', percentUsed: 19, resetsAt: '2026-11-30T17:00:00.000Z'},
        {kind: 'seven_day', percentUsed: 42.5, resetsAt: '2026-12-05T05:00:00.000Z'},
        {kind: 'spend_limit', percentUsed: 3},
    ],
};

function temporaryFile(text) {
    const folder = GLib.Dir.make_tmp('claude-usage-XXXXXX');
    const path = GLib.build_filenamev([folder, 'limits.json']);
    GLib.file_set_contents(path, text);
    return path;
}

test('parseReading keeps the five hour and weekly windows', () => {
    assertEqual(Usage.parseReading(JSON.stringify(SAMPLE)), {
        fiveHour: {percent: 19, resetsAt: Date.parse('2026-11-30T17:00:00Z')},
        weekly: {percent: 42.5, resetsAt: Date.parse('2026-12-05T05:00:00Z')},
    });
});

test('parseReading accepts a single window without a reset time', () => {
    const text = JSON.stringify({rateLimits: [{kind: 'seven_day', percentUsed: 7}]});
    assertEqual(Usage.parseReading(text), {fiveHour: null, weekly: {percent: 7, resetsAt: null}});
});

test('parseReading returns null for broken or foreign content', () => {
    assertEqual(Usage.parseReading(''), null);
    assertEqual(Usage.parseReading('{"rateLimits":'), null);
    assertEqual(Usage.parseReading('null'), null);
    assertEqual(Usage.parseReading('{"rateLimits":{}}'), null);
    assertEqual(Usage.parseReading('{"rateLimits":[]}'), null);
    assertEqual(Usage.parseReading('{"rateLimits":[null,{"kind":"five_hour"}]}'), null);
});

test('levelFor switches at 70 and 90 percent', () => {
    assertEqual(Usage.levelFor(69.4), 'normal');
    assertEqual(Usage.levelFor(69.5), 'warning');
    assertEqual(Usage.levelFor(89.4), 'warning');
    assertEqual(Usage.levelFor(90), 'critical');
});

test('formatPercent rounds and handles missing windows', () => {
    assertEqual(Usage.formatPercent({percent: 42.5, resetsAt: null}), '43%');
    assertEqual(Usage.formatPercent(null), '—');
});

test('isOutdated is true once the reset time has passed', () => {
    assertEqual(Usage.isOutdated({percent: 1, resetsAt: NOW + 1}, NOW), false);
    assertEqual(Usage.isOutdated({percent: 1, resetsAt: NOW}, NOW), true);
    assertEqual(Usage.isOutdated({percent: 1, resetsAt: null}, NOW), false);
});

test('ringFraction clamps the percentage between zero and one', () => {
    assertEqual(Usage.ringFraction({percent: 42, resetsAt: null}, NOW), 0.42);
    assertEqual(Usage.ringFraction({percent: 140, resetsAt: null}, NOW), 1);
    assertEqual(Usage.ringFraction({percent: -1, resetsAt: null}, NOW), 0);
});

test('ringFraction is empty without data or after the reset', () => {
    assertEqual(Usage.ringFraction(null, NOW), 0);
    assertEqual(Usage.ringFraction({percent: 42, resetsAt: NOW - 1}, NOW), 0);
});

test('formatReset shows only the time within a day', () => {
    const resetsAt = Date.parse('2026-11-30T18:00:00Z');
    assertEqual(Usage.formatReset(resetsAt, NOW, UTC), 'Resets at 6:00 PM');
});

test('formatReset adds the day when the reset is further away', () => {
    const resetsAt = Date.parse('2026-12-05T06:00:00Z');
    assertEqual(Usage.formatReset(resetsAt, NOW, UTC), 'Resets Sat 6:00 AM');
});

test('formatReset writes midnight and noon as twelve', () => {
    assertEqual(Usage.formatReset(Date.parse('2026-12-01T00:00:00Z'), NOW, UTC), 'Resets at 12:00 AM');
    assertEqual(Usage.formatReset(Date.parse('2026-11-30T12:00:00Z'), NOW, UTC), 'Resets at 12:00 PM');
});

test('formatReset rounds to the nearest minute', () => {
    const resetsAt = Date.parse('2026-11-30T17:59:59.700Z');
    assertEqual(Usage.formatReset(resetsAt, NOW, UTC), 'Resets at 6:00 PM');
});

test('every error code has a message', () => {
    assertEqual(Usage.errorMessage('no-data'), 'Send a message in Claude Code to load limits');
    assertEqual(Usage.errorMessage('bad-data'), 'Unknown data format');
});

test('dataPath points into the user state folder', () => {
    const expected = GLib.build_filenamev([GLib.get_user_state_dir(), 'claude-usage', 'limits.json']);
    assertEqual(Usage.dataPath(), expected);
});

test('readUsage reads the file written by the mod', async () => {
    const result = await Usage.readUsage(temporaryFile(JSON.stringify(SAMPLE)), null);
    assertEqual(result.error, null);
    assertEqual(result.usage.fiveHour.percent, 19);
});

test('readUsage reports a missing file', async () => {
    const result = await Usage.readUsage('/nonexistent/limits.json', null);
    assertEqual(result, {error: 'no-data', usage: null});
});

test('readUsage reports a file it cannot understand', async () => {
    const result = await Usage.readUsage(temporaryFile('half a fi'), null);
    assertEqual(result, {error: 'bad-data', usage: null});
});

test('nextReset picks the nearest reset that is still ahead', () => {
    const usage = {
        fiveHour: {percent: 1, resetsAt: NOW + 5000},
        weekly: {percent: 2, resetsAt: NOW + 9000},
    };
    assertEqual(Usage.nextReset(usage, NOW), NOW + 5000);
    assertEqual(Usage.nextReset(usage, NOW + 5000), NOW + 9000);
});

test('nextReset returns null when no reset is ahead', () => {
    const past = {
        fiveHour: {percent: 1, resetsAt: null},
        weekly: {percent: 2, resetsAt: NOW - 1},
    };
    assertEqual(Usage.nextReset(null, NOW), null);
    assertEqual(Usage.nextReset({fiveHour: null, weekly: null}, NOW), null);
    assertEqual(Usage.nextReset(past, NOW), null);
});

function readingOf(percentUsed, resetsAt) {
    return JSON.stringify({rateLimits: [{kind: 'five_hour', percentUsed, resetsAt}]});
}

test('parseReading keeps the percentage between zero and a hundred', () => {
    assertEqual(Usage.parseReading(readingOf(140)).fiveHour.percent, 100);
    assertEqual(Usage.parseReading(readingOf(-5)).fiveHour.percent, 0);
});

test('parseReading ignores a percentage that is not finite', () => {
    assertEqual(Usage.parseReading('{"rateLimits":[{"kind":"five_hour","percentUsed":1e999}]}'), null);
});

test('parseReading drops a reset time that cannot be shown', () => {
    assertEqual(Usage.parseReading(readingOf(1, '+010000-01-01T00:00:00Z')).fiveHour.resetsAt, null);
    assertEqual(Usage.parseReading(readingOf(1, '0000-01-01T00:00:00Z')).fiveHour.resetsAt, null);
});

test('readUsage refuses a file that is far too big', async () => {
    const text = JSON.stringify(SAMPLE) + ' '.repeat(70000);
    const result = await Usage.readUsage(temporaryFile(text), null);
    assertEqual(result, {error: 'bad-data', usage: null});
});

test('readUsage refuses something that is not a regular file', async () => {
    const result = await Usage.readUsage(GLib.Dir.make_tmp('claude-usage-XXXXXX'), null);
    assertEqual(result, {error: 'bad-data', usage: null});
});

test('readUsage does not wait on a named pipe', async () => {
    const folder = GLib.Dir.make_tmp('claude-usage-XXXXXX');
    const path = GLib.build_filenamev([folder, 'limits.json']);
    GLib.spawn_sync(null, ['mkfifo', path], null, GLib.SpawnFlags.SEARCH_PATH, null);
    const result = await Usage.readUsage(path, null);
    assertEqual(result, {error: 'bad-data', usage: null});
});

const loop = new GLib.MainLoop(null, false);

async function run() {
    for (const {name, body} of tests) {
        try {
            await body();
            passed += 1;
        } catch (error) {
            failures.push(`${name}: ${error.message}`);
        }
    }
    for (const failure of failures) {
        printerr(`FAIL ${failure}`);
    }
    print(`${passed}/${tests.length} passed`);
    loop.quit();
}

run();
loop.run();

if (failures.length > 0) {
    System.exit(1);
}
