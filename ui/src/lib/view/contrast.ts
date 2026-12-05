// Text in a status colour must stay readable (WCAG 2.1 AA: 4.5:1 for normal text). The palette's colours are made for
// strokes and fills; as text on white (or as the background of white text) some are too light, e.g. amber #d97706
// (3.2:1). `readable` darkens such a colour just enough, so it keeps its hue and the diagram's colours stay as they are.

const channel = (v: number): number => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};

function rgb(hex: string): [number, number, number] | undefined {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
    if (!m?.[1]) return undefined;
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const luminance = ([r, g, b]: [number, number, number]): number =>
    0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);

/** Contrast ratio between two `#rrggbb` colours (1 to 21). */
export function contrast(a: string, b: string): number {
    const x = rgb(a);
    const y = rgb(b);
    if (!x || !y) return 21;
    const [hi, lo] = [luminance(x), luminance(y)].sort((p, q) => q - p) as [number, number];
    return (hi + 0.05) / (lo + 0.05);
}

const cache = new Map<string, string>();

/** The colour, darkened in small steps until it has 4.5:1 against white; unchanged if it already has. */
export function readable(hex: string): string {
    const known = cache.get(hex);
    if (known) return known;
    let c = rgb(hex);
    let out = hex;
    for (let i = 0; c && contrast(out, '#ffffff') < 4.5 && i < 40; i++) {
        c = [Math.round(c[0] * 0.94), Math.round(c[1] * 0.94), Math.round(c[2] * 0.94)];
        out = `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
    }
    cache.set(hex, out);
    return out;
}
