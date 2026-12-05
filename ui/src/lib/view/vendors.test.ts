import { describe, expect, it } from 'vitest';
import type { Analysis, Finding, Landscape, Vendor } from '../model/types';
import { focusTargets } from './focus';
import { vendorFindings, vendorsOf } from './vendors';

const vendor = (id: string, more: Partial<Vendor> = {}): Vendor => ({
    id,
    name: id.toUpperCase(),
    roles: [],
    certifications: [],
    links: {},
    meta: {},
    systems: [],
    elements: [],
    source: { file: 'vendors/' + id + '.atlas', line: 1, column: 1 },
    ...more,
});
const finding = (code: string, refs: string[], accepted = false): Finding => ({
    severity: 'warning',
    code,
    message: `vendor ${refs[0] ?? ''} …`,
    refs,
    accepted,
});
const analysis = (vendors: Vendor[], findings: Finding[]): Analysis =>
    ({
        landscape: {
            vendors,
            systems: [{ id: 's', name: 'S', members: ['a', 'b'] }],
            elements: [],
        } as unknown as Landscape,
        findings,
    }) as Analysis;

describe('vendors', () => {
    it('groups the vendor findings by the vendor, their first ref, and leaves out accepted ones', () => {
        const a = analysis(
            [vendor('v'), vendor('w')],
            [
                finding('contract-notice', ['v']),
                finding('vendor-without-dpa', ['v', 'x']),
                finding('contract-expired', ['w'], true),
                finding('saas-without-vendor', ['v']),
                finding('cia-zone', ['w']),
            ],
        );
        const by = vendorFindings(a);
        expect(by.get('v')?.map((f) => f.code)).toEqual(['contract-notice', 'vendor-without-dpa']);
        expect(by.has('w')).toBe(false);
    });

    it('names the vendor and the support of an item, by name', () => {
        const a = analysis([vendor('v'), vendor('w')], []);
        expect(vendorsOf(a, { vendor: 'v', supportBy: ['w', 'gone'] })).toEqual([
            { role: 'Vendor', id: 'v', name: 'V' },
            { role: 'Support', id: 'w', name: 'W' },
            { role: 'Support', id: 'gone', name: 'gone' },
        ]);
        expect(vendorsOf(a, {})).toEqual([]);
    });

    it('a vendor focus highlights its elements and the members of its systems', () => {
        const a = analysis([vendor('v', { systems: ['s'], elements: ['c', 'a'] })], []);
        expect(focusTargets(a, 'vendor:v')).toEqual({ members: ['c', 'a', 'b'], systems: ['s'] });
        expect(focusTargets(a, 'vendor:nobody')).toEqual({ members: [], systems: [] });
    });
});
