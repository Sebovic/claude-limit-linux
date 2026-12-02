import St from 'gi://St';

const TRACK_GRAY = 0.5;
const TRACK_ALPHA = 0.35;

export class Bar {
    constructor(fraction, level) {
        this._fraction = fraction;
        this.actor = new St.DrawingArea({
            style_class: `claude-usage-bar claude-usage-bar-${level}`,
            x_expand: true,
        });
        this.actor.connect('repaint', () => this._draw());
    }

    _draw() {
        const context = this.actor.get_context();
        const [width, height] = this.actor.get_surface_size();
        const color = this.actor.get_theme_node().get_foreground_color();

        context.setSourceRGBA(TRACK_GRAY, TRACK_GRAY, TRACK_GRAY, TRACK_ALPHA);
        this._addCapsule(context, width, height);
        context.fill();

        if (this._fraction > 0) {
            context.setSourceRGBA(color.red / 255, color.green / 255, color.blue / 255, 1);
            this._addCapsule(context, Math.max(width * this._fraction, height), height);
            context.fill();
        }
        context.$dispose();
    }

    _addCapsule(context, width, height) {
        const radius = height / 2;
        context.newSubPath();
        context.arc(radius, radius, radius, Math.PI / 2, 3 * Math.PI / 2);
        context.arc(width - radius, radius, radius, -Math.PI / 2, Math.PI / 2);
        context.closePath();
    }
}
