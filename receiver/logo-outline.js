// Copyright 2026 Sergiu Alexandrescu
// The app's logo outline on the cast receiver (owner, 2026-12-14: station logos get the same outline on every
// platform). A port of RoRadio 2.x's LogoTone (which plate a logo needs) and LogoOutline (the logo's own shape grown
// by a plate band whose outer part is a keyline), in the same proportions and colours: the band is 3 DIP of the app's
// 80 DIP tile cell (62 DIP of logo), its outer 2 DIP the keyline. A logo with a transparent shape gets it; a logo that
// reads on either plate (the app's theme background) or fills its own opaque rectangle gets none. Drawn on a canvas
// from the trimmed alpha shape (an exact distance transform), never a CSS drop-shadow chain, so it matches the app's
// pixels. Loaded by receiver/index.html before receiver.js.
(function logoOutline() {
'use strict';

/** The grey levels of the light and dark plates (LogoTone.LightPlate / DarkPlate) and their keylines. */
const GREYS = { darkKeyline: 0x4A, darkPlate: 0x26, lightKeyline: 0xB8, lightPlate: 0xE6 };
/** An [r, g, b] grey. */
const grey = (level) => [level, level, level];
/** The plates and their keylines (LogoOutline.LightKeyline / DarkKeyline: the darker on light, the lighter on dark). */
const PLATES = {
    dark: { keyline: grey(GREYS.darkKeyline), plate: grey(GREYS.darkPlate) },
    light: { keyline: grey(GREYS.lightKeyline), plate: grey(GREYS.lightPlate) },
};
/** Both sides of a picture, and the halves of a parabola's crossing. */
const TWO = 2;
/** LogoTone: a pixel is seen at WCAG's 3:1, a tie there is decided at 2:1, and one plate must show 2 % more. */
const TONE = { clearlyBetter: 0.02, faint: 2, half: 0.5, maxShown: 0.97, minShown: 0.01, visible: 3 };
/** LogoOutline: the band in DIP (LogoTone.PlateMargin), its keyline, and the logo's 62 DIP within the 80 DIP cell. */
const BAND = { keyline: 2, margin: 3, shown: 62 };
/** Pixels at least this opaque are the logo's shape; at least `plate` opaque, the plate goes under them. */
const ALPHA = { full: 255, plate: 16, shape: 128 };
/** A logo with this share of its edge pixels opaque fills its own rectangle (LogoOutline.OpaqueEdgeShare). */
const OPAQUE_EDGE_SHARE = 0.95;
/** The longest side the tone is measured at (LogoTone), and the most the outline is built at (sharp on a 1080p TV). */
const SIZE = { built: 512, measured: 64 };
/** One RGBA pixel's bytes. */
const RGBA = 4;
/** WCAG 2.x relative luminance. */
const WCAG = { blue: 0.0722, channel: 255, flare: 0.05, gamma: 2.4, green: 0.7152, knee: 0.04045, offset: 0.055 };
Object.assign(WCAG, { red: 0.2126, scale: 1.055, slope: 12.92 });
/** Far: the distance transform's value for a pixel not yet reached. */
const FAR = 1e20;

/** The linear light of one sRGB channel value, 0-255. */
function linear(value) {
    const channel = value / WCAG.channel;
    return channel <= WCAG.knee ? channel / WCAG.slope : ((channel + WCAG.offset) / WCAG.scale) ** WCAG.gamma;
}

/** WCAG 2 relative luminance of an [r, g, b] colour. */
const luminance = ([red, green, blue]) => WCAG.red * linear(red) + WCAG.green * linear(green) + WCAG.blue * linear(blue);

/** The WCAG 2 contrast ratio of two colours. */
function contrast(first, second) {
    const [high, low] = [luminance(first), luminance(second)].sort((one, two) => two - one);
    return (high + WCAG.flare) / (low + WCAG.flare);
}

/** One pixel blended over a plate, as LogoTone.IsVisible sees it. */
const over = (pixel, plate) => plate.map((behind, channel) => pixel[channel] * pixel.alpha + behind * (1 - pixel.alpha));

/** Adds one shown pixel to the counts: whether it is seen on each plate at 3:1 and at 2:1. */
function count(counts, pixel) {
    const [light, dark] = [PLATES.light.plate, PLATES.dark.plate].map((plate) => contrast(over(pixel, plate), plate));
    counts.shown += 1;
    counts.onLight += Number(light >= TONE.visible);
    counts.onDark += Number(dark >= TONE.visible);
    counts.faintLight += Number(light >= TONE.faint);
    counts.faintDark += Number(dark >= TONE.faint);
}

/** Counts, over a logo's shown pixels (at least half opaque), those seen on each plate at 3:1 and at 2:1. */
function toneCounts(data) {
    const counts = { faintDark: 0, faintLight: 0, onDark: 0, onLight: 0, shown: 0 };
    for (let index = 0; index < data.length; index += RGBA) {
        const pixel = Object.assign([...data.slice(index, index + RGBA - 1)], { alpha: data[index + RGBA - 1] / ALPHA.full });
        if (pixel.alpha >= TONE.half) {
            count(counts, pixel);
        }
    }

    return counts;
}

/** LogoTone.Analyze over RGBA bytes: 'light', 'dark', or '' for the theme's background (no outline). */
function tone(data) {
    const pixels = data.length / RGBA;
    const counts = toneCounts(data);
    if (counts.shown === 0 || counts.shown <Math.floor(pixels * TONE.minShown) || counts.shown > pixels * TONE.maxShown) {
        return '';
    }

    let difference = (counts.onLight - counts.onDark) / counts.shown;
    if (Math.abs(difference) < TONE.clearlyBetter) {
        difference = (counts.faintLight - counts.faintDark) / counts.shown;
    }

    if (Math.abs(difference) < TONE.clearlyBetter) {
        return '';
    }

    return difference > 0 ? 'light' : 'dark';
}

/** The alpha of pixel (x, y) of a picture {data, width}. */
const alphaAt = (picture, column, row) => picture.data[(row * picture.width + column) * RGBA + RGBA - 1];

/** LogoOutline.HasTransparentShape: more than 5 % of the edge pixels are see-through. */
function hasTransparentShape(picture) {
    let [edge, clear] = [0, 0];
    for (let row = 0; row < picture.height; row += 1) {
        const step = row === 0 || row === picture.height - 1 ? 1 : Math.max(1, picture.width - 1);
        for (let column = 0; column < picture.width; column += step) {
            edge += 1;
            clear += Number(alphaAt(picture, column, row) < ALPHA.shape);
        }
    }

    return clear > edge * (1 - OPAQUE_EDGE_SHARE);
}

/** The bounding box {left, top, width, height} of a picture's shape (pixels at least half opaque). */
function shapeBox(picture) {
    const box = { bottom: -1, left: picture.width, right: -1, top: picture.height };
    for (let row = 0; row < picture.height; row += 1) {
        for (let column = 0; column < picture.width; column += 1) {
            if (alphaAt(picture, column, row) >= ALPHA.shape) {
                Object.assign(box, { bottom: row, left: Math.min(box.left, column), right: Math.max(box.right, column) });
                box.top = Math.min(box.top, row);
            }
        }
    }

    return { height: box.bottom - box.top + 1, left: box.left, top: box.top, width: box.right - box.left + 1 };
}

/** The lower envelope of the parabolas rooted at each sample of a line (Felzenszwalb's exact transform). */
function envelope(line) {
    const hull = [0];
    const bounds = [-Infinity, Infinity];
    const cross = (from, to) => (line[from] + from * from - (line[to] + to * to)) / (TWO * (from - to));
    for (let sample = 1; sample < line.length; sample += 1) {
        while (cross(sample, hull[hull.length - 1]) <= bounds[hull.length - 1]) {
            hull.pop();
            bounds.pop();
        }

        bounds.splice(hull.length, 1, cross(sample, hull[hull.length - 1]), Infinity);
        hull.push(sample);
    }

    return { bounds, hull };
}

/** The 1-D squared distance transform of one line, from its lower envelope. */
function transform(line) {
    const { bounds, hull } = envelope(line);
    let part = 0;
    return line.map((ignored, sample) => {
        while (bounds[part + 1] < sample) {
            part += 1;
        }

        return (sample - hull[part]) ** TWO + line[hull[part]];
    });
}

/** Each pixel's squared distance to the nearest shape pixel: a column pass, then a row pass. */
function squaredDistances(shape, width, height) {
    const grid = shape.map((inside) => (inside ? 0 : FAR));
    for (let column = 0; column < width; column += 1) {
        const done = transform(Array.from({ length: height }, (ignored, row) => grid[row * width + column]));
        done.forEach((value, row) => {
            grid[row * width + column] = value;
        });
    }

    for (let row = 0; row < height; row += 1) {
        grid.splice(row * width, width, ...transform(grid.slice(row * width, (row + 1) * width)));
    }

    return grid;
}

/** The margin in the picture's pixels that shows as the band's 3 DIP once fitted to 62 DIP: m / (longest + 2m). */
const marginPixels = (box) => BAND.margin * Math.max(box.width, box.height) / (BAND.shown - TWO * BAND.margin);

/** The shape mask of the trimmed logo, padded by `pad` on each side (pixels the plate goes under). */
function padMask(picture, box, pad) {
    const width = box.width + TWO * pad;
    const height = box.height + TWO * pad;
    const mask = Array.from({ length: width * height }, (ignored, index) => {
        const column = index % width - pad;
        const row = Math.floor(index / width) - pad;
        const inside = column >= 0 && row >= 0 && column < box.width && row < box.height;
        return inside && alphaAt(picture, box.left + column, box.top + row) >= ALPHA.plate;
    });
    return { height, mask, width };
}

/** One output pixel: the logo's straight-alpha pixel over the plate band (LogoOutline.Compose, unpremultiplied). */
function composePixel(logo, distance, band) {
    const alpha = logo[RGBA - 1] / ALPHA.full;
    const cover = Math.min(1, Math.max(0, band.margin + TONE.half - distance));
    const edge = Math.min(1, Math.max(0, distance - (band.margin - band.keyline) + TONE.half));
    const under = cover * (1 - alpha);
    const total = alpha + under;
    const colour = band.colours.plate.map((plate, channel) => {
        const behind = plate * (1 - edge) + band.colours.keyline[channel] * edge;
        return total > 0 ? Math.min(ALPHA.full, Math.round((logo[channel] * alpha + behind * under) / total)) : 0;
    });
    return [...colour, Math.round(total * ALPHA.full)];
}

/**
 * LogoOutline.Compose: the trimmed logo drawn over a plate that follows its shape, grown by the band, the band's
 * outer part the keyline; returns RGBA bytes and the padded size.
 */
function compose(picture, colours) {
    const box = shapeBox(picture);
    const margin = marginPixels(box);
    const pad = Math.ceil(margin) + 1;
    const padded = padMask(picture, box, pad);
    const distances = squaredDistances(padded.mask, padded.width, padded.height);
    const band = { colours, keyline: margin * BAND.keyline / BAND.margin, margin };
    const none = [0, 0, 0, 0];
    const data = distances.flatMap((squared, index) => {
        const column = index % padded.width - pad;
        const row = Math.floor(index / padded.width) - pad;
        const inside = column >= 0 && row >= 0 && column < box.width && row < box.height;
        const at = ((box.top + row) * picture.width + box.left + column) * RGBA;
        return composePixel(inside ? picture.data.slice(at, at + RGBA) : none, Math.sqrt(squared), band);
    });
    return { data, height: padded.height, width: padded.width };
}

/** A picture drawn at most `longest` px on its longest side: {data, width, height}; throws for a tainted canvas. */
function read(image, longest) {
    const scale = Math.min(1, longest / Math.max(image.naturalWidth, image.naturalHeight));
    const width = Math.max(1, Math.round(image.naturalWidth * scale));
    const height = Math.max(1, Math.round(image.naturalHeight * scale));
    const canvas = Object.assign(document.createElement('canvas'), { height, width });
    const context2d = canvas.getContext('2d');
    context2d.drawImage(image, 0, 0, width, height);
    return { data: context2d.getImageData(0, 0, width, height).data, height, width };
}

/** RGBA bytes as a PNG data url, through a canvas of their size. */
function toUrl({ data, height, width }) {
    const canvas = Object.assign(document.createElement('canvas'), { height, width });
    const context2d = canvas.getContext('2d');
    const pixels = context2d.createImageData(width, height);
    pixels.data.set(data);
    context2d.putImageData(pixels, 0, 0);
    return canvas.toDataURL('image/png');
}

/**
 * The outlined logo for a loaded picture as a PNG data url, or '' when it gets none: it reads on either plate, fills
 * its own rectangle, has nothing opaque, or comes from a host without CORS (its canvas cannot be read).
 */
function outline(image) {
    try {
        const plate = tone(read(image, SIZE.measured).data);
        const picture = plate ? read(image, SIZE.built) : null;
        // A plate means some of the logo is at least half opaque, so its shape is never empty here.
        if (!picture || !hasTransparentShape(picture)) {
            return '';
        }

        return toUrl(compose(picture, PLATES[plate]));
    } catch {
        return '';
    }
}

window.logoOutline = { BAND, PLATES, outline, tone };
}());
