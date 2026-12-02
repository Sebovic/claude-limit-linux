import Clutter from 'gi://Clutter';
import St from 'gi://St';

const THICKNESS = 0.18;
const TRACK_ALPHA = 0.28;
const FULL_TURN = 2 * Math.PI;
const TOP = -Math.PI / 2;

export class Ring {
    constructor() {
        this._fraction = 0;
        this._level = '';
        this.actor = new St.DrawingArea({y_align: Clutter.ActorAlign.CENTER});
        this.actor.connect('repaint', () => this._draw());
        this.show(0, 'normal');
    }

    show(fraction, level) {
        if (fraction === this._fraction && level === this._level) {
            return;
        }
        this._fraction = fraction;
        this._level = level;
        this.actor.style_class = `claude-usage-ring claude-usage-ring-${level}`;
        this.actor.queue_repaint();
    }

    _draw() {
        const context = this.actor.get_context();
        const [width, height] = this.actor.get_surface_size();
        const color = this.actor.get_theme_node().get_foreground_color();
        const size = Math.min(width, height);
        const lineWidth = size * THICKNESS;
        const radius = (size - lineWidth) / 2;
        const red = color.red / 255;
        const green = color.green / 255;
        const blue = color.blue / 255;

        context.setLineWidth(lineWidth);
        context.setSourceRGBA(red, green, blue, TRACK_ALPHA);
        context.arc(width / 2, height / 2, radius, 0, FULL_TURN);
        context.stroke();

        if (this._fraction > 0) {
            context.setSourceRGBA(red, green, blue, 1);
            context.arc(width / 2, height / 2, radius, TOP, TOP + this._fraction * FULL_TURN);
            context.stroke();
        }
        context.$dispose();
    }
}
