import { describe, expect, it } from 'vitest';
import { drawWindow, meets, type Rect } from './scene';

describe('what is drawn', () => {
    it('covers the visible part of the world and a margin around it', () => {
        // a 1000 × 600 viewport at zoom 1, panned so world (2000, 1000) is at its top left
        const w = drawWindow(-2000, -1000, 1, 1000, 600);
        expect(w[0]).toBeLessThanOrEqual(2000 - 300);
        expect(w[1]).toBeLessThanOrEqual(1000 - 300);
        expect(w[2]).toBeGreaterThanOrEqual(3000 + 300);
        expect(w[3]).toBeGreaterThanOrEqual(1600 + 300);
    });
    it('gives the same window for a small pan, so nothing is redrawn', () => {
        expect(drawWindow(-2000, -1000, 1, 1000, 600)).toEqual(drawWindow(-2030, -1015, 1, 1000, 600));
    });
    it('reaches further when zoomed out, and leaves far away nodes out', () => {
        const near = drawWindow(0, 0, 1, 1000, 600),
            far = drawWindow(0, 0, 0.2, 1000, 600);
        expect(far[2] - far[0]).toBeGreaterThan(near[2] - near[0]);
        const away: Rect = [20000, 20000, 20200, 20060];
        expect(meets(away, near)).toBe(false);
        expect(meets([900, 500, 1100, 560], near)).toBe(true);
    });
});
