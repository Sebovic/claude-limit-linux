import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

import {FRAMES} from './frames.js';
import * as Sprite from './sprite.js';

const FRAME_MS = 100;

export class Mascot {
    constructor(idleIcon) {
        this._frames = Sprite.parseFrames(FRAMES);
        this._bounds = Sprite.boundsOf(this._frames);
        this._frame = 0;
        this._busyUntil = 0;
        this._timerId = 0;
        this._idleIcon = idleIcon;
        this._canvas = new St.DrawingArea({
            style_class: 'claude-usage-mascot',
            y_align: Clutter.ActorAlign.CENTER,
            visible: false,
        });
        this._canvas.connect('repaint', () => this._draw());
        this.actor = new St.BoxLayout();
        this.actor.add_child(idleIcon);
        this.actor.add_child(this._canvas);
    }

    workUntil(busyUntil) {
        this._busyUntil = busyUntil;
        if (busyUntil <= Date.now()) {
            this.stop();
            this._showWork(false);
            return;
        }
        if (this._timerId !== 0) {
            return;
        }
        this._frame = 0;
        this._showWork(true);
        this._canvas.queue_repaint();
        this._timerId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, FRAME_MS, () => this._tick());
    }

    stop() {
        if (this._timerId !== 0) {
            GLib.source_remove(this._timerId);
            this._timerId = 0;
        }
    }

    _tick() {
        if (Date.now() >= this._busyUntil) {
            this._timerId = 0;
            this._showWork(false);
            return GLib.SOURCE_REMOVE;
        }
        this._frame = (this._frame + 1) % this._frames.length;
        this._canvas.queue_repaint();
        return GLib.SOURCE_CONTINUE;
    }

    _showWork(isWorking) {
        this._idleIcon.visible = !isWorking;
        this._canvas.visible = isWorking;
    }

    _draw() {
        const context = this._canvas.get_context();
        const [width, height] = this._canvas.get_surface_size();
        Sprite.paintFrame(context, this._frames[this._frame], this._bounds, width, height);
        context.$dispose();
    }
}
