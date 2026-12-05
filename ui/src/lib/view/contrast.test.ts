import { describe, expect, it } from 'vitest';
import { contrast, readable } from './contrast';
import { CIA_COLOR, RISK_COLOR } from './governance';
import { SEVERITY_COLOR } from './theme';

describe('readable', () => {
    it('darkens the palette colours that are too light for text to at least 4.5:1, and keeps the others', () => {
        expect(contrast('#d97706', '#ffffff')).toBeLessThan(4.5);
        for (const c of [...Object.values(SEVERITY_COLOR), ...Object.values(CIA_COLOR), ...Object.values(RISK_COLOR)]) {
            expect(contrast(readable(c), '#ffffff')).toBeGreaterThanOrEqual(4.5);
        }
        expect(readable('#dc2626')).toBe('#dc2626');
        expect(readable('#0f172a')).toBe('#0f172a');
    });

    it('leaves what is not #rrggbb alone', () => {
        expect(readable('red')).toBe('red');
    });
});
