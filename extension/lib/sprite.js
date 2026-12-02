const SHAPE = /M(-?\d+) (-?\d+)h(\d+)v(\d+)h-\d+z/g;
const COLORS = [
    [217, 119, 87],
    [178, 98, 71],
    [17, 17, 17],
    [168, 168, 168],
];

export const CENTER_ROW = 49;

export function parseShape(shape) {
    const rects = [];
    for (const [, x, y, width, height] of shape.matchAll(SHAPE)) {
        rects.push({x: Number(x), y: Number(y), width: Number(width), height: Number(height)});
    }
    return rects;
}

export function parseFrames(frames) {
    const parsed = [];
    for (const frame of frames) {
        const shapes = [];
        for (const shape of frame) {
            shapes.push(parseShape(shape));
        }
        parsed.push(shapes);
    }
    return parsed;
}

export function boundsOf(frames) {
    let left = Infinity;
    let top = Infinity;
    let right = -Infinity;
    let bottom = -Infinity;
    for (const frame of frames) {
        for (const shape of frame) {
            for (const rect of shape) {
                left = Math.min(left, rect.x);
                top = Math.min(top, rect.y);
                right = Math.max(right, rect.x + rect.width);
                bottom = Math.max(bottom, rect.y + rect.height);
            }
        }
    }
    return {x: left, y: top, width: right - left, height: bottom - top};
}

export function paintFrame(context, frame, bounds, width, height) {
    const scale = width / bounds.width;
    const offsetY = height / 2 - CENTER_ROW * scale;
    for (let index = 0; index < frame.length; index++) {
        const [red, green, blue] = COLORS[index];
        for (const rect of frame[index]) {
            context.rectangle(
                (rect.x - bounds.x) * scale,
                offsetY + rect.y * scale,
                rect.width * scale,
                rect.height * scale);
        }
        context.setSourceRGBA(red / 255, green / 255, blue / 255, 1);
        context.fill();
    }
}
