import { describe, expect, it } from 'vitest';
import type { Analysis } from '../model/types';
import { appList, appReport } from './apps';
import fixture from './layout.fixture.json';

// tests/fixtures/layout/model.atlas: shop = web + db, wms = pick + db (db shared), web runs on host, mon → web monitoring
const a = fixture as unknown as Analysis;

describe('app page', () => {
    it('lists the systems by name', () => {
        expect(appList(a).map((s) => s.id)).toEqual(['old', 'shop', 'wms']);
    });

    it('has the parts, where they run, and every connection by direction', () => {
        const r = appReport(a, 'shop')!;
        expect(r.parts.map((p) => p.element.id)).toEqual(['web', 'db']);
        expect(r.parts.find((p) => p.element.id === 'web')!.runsOn.map((e) => e.id)).toEqual(['host']);
        expect(r.internal.map((x) => x.connection.id)).toEqual(['web->db#1']);
        // pick (wms) → db (shared with shop): incoming from the shop's point of view
        expect(r.incoming.map((x) => [x.connection.id, x.part, x.other, x.otherSystems])).toEqual([
            ['pick->db#2', 'db', 'pick', ['wms']],
            ['mon->web#3', 'web', 'mon', []],
        ]);
        expect(r.outgoing).toEqual([]);
        expect(r.incoming[0]!.filtered).toBe(true);
        expect(r.incoming[0]!.rules).toEqual([]);
    });

    it('has the findings about its parts and connections, not about others', () => {
        const r = appReport(a, 'wms')!;
        expect(r.findings.length).toBeGreaterThan(0);
        expect(r.findings.every((f) => f.refs.some((x) => ['pick', 'db', 'pick->db#2', 'web->db#1'].includes(x)))).toBe(
            true,
        );
        expect(r.findings.some((f) => f.refs.includes('mon->web#3'))).toBe(false);
    });

    it('is null for an unknown system', () => {
        expect(appReport(a, 'nope')).toBeNull();
    });
});
