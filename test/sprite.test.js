import Cairo from 'cairo';
import GdkPixbuf from 'gi://GdkPixbuf';
import GLib from 'gi://GLib';
import System from 'system';

import {FRAMES} from '../extension/lib/frames.js';
import * as Sprite from '../extension/lib/sprite.js';

const WIDTH = 32;
const HEIGHT = 30;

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

function render(frame, bounds) {
    const path = GLib.build_filenamev([GLib.Dir.make_tmp('claude-sprite-XXXXXX'), 'frame.png']);
    const surface = new Cairo.ImageSurface(Cairo.Format.ARGB32, WIDTH, HEIGHT);
    const context = new Cairo.Context(surface);
    Sprite.paintFrame(context, frame, bounds, WIDTH, HEIGHT);
    context.$dispose();
    surface.writeToPNG(path);
    return GdkPixbuf.Pixbuf.new_from_file(path);
}

function pixel(image, x, y) {
    const bytes = image.get_pixels();
    const start = y * image.get_rowstride() + x * image.get_n_channels();
    return Array.from(bytes.slice(start, start + 4));
}

function run() {
    same('a shape is split into rectangles', Sprite.parseShape('M1 2h3v1h-3zM4 5h2v1h-2z'), [
        {x: 1, y: 2, width: 3, height: 1},
        {x: 4, y: 5, width: 2, height: 1},
    ]);
    same('an empty shape has no rectangles', Sprite.parseShape(''), []);

    same('there are 33 frames', FRAMES.length, 33);
    let complete = true;
    for (const frame of FRAMES) {
        if (frame.length !== 4) {
            complete = false;
        }
        for (const shape of frame) {
            let rebuilt = '';
            for (const {x, y, width, height} of Sprite.parseShape(shape)) {
                rebuilt += `M${x} ${y}h${width}v${height}h-${width}z`;
            }
            if (rebuilt !== shape) {
                complete = false;
            }
        }
    }
    check('every shape of every frame is read completely', complete);

    const frames = Sprite.parseFrames(FRAMES);
    same('bounds cover all frames', Sprite.boundsOf(frames), {x: 6, y: 30, width: 42, height: 29});

    const image = render(frames[0], Sprite.boundsOf(frames));
    same('the body is orange in the middle', pixel(image, 11, 15), [217, 119, 87, 255]);
    same('the corner stays transparent', pixel(image, WIDTH - 1, 0), [0, 0, 0, 0]);

    let insideAll = true;
    for (const frame of frames) {
        for (const shape of frame) {
            for (const rect of shape) {
                const top = HEIGHT / 2 + (rect.y - Sprite.CENTER_ROW) * (WIDTH / 42);
                const bottom = top + rect.height * (WIDTH / 42);
                if (top < 0 || bottom > HEIGHT) {
                    insideAll = false;
                }
            }
        }
    }
    check('no frame is cut off vertically', insideAll);
}

try {
    run();
} catch (error) {
    failures.push(`crashed: ${error.message}`);
}
for (const failure of failures) {
    printerr(`FAIL ${failure}`);
}
print(`${checks - failures.length}/${checks} passed`);
if (failures.length > 0) {
    System.exit(1);
}
