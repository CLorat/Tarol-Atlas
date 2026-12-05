import { describe, expect, it } from 'vitest';
import { component, link, system } from './fixture';
import { systemMap } from './graph';
import type { Snapshot } from './landscape';

const s: Snapshot = {
    systems: [system('shop', 'Webshop'), system('erp', 'ERP'), system('hub', 'Hub'), system('dwh', 'Reporting')],
    components: [
        component('web', 'shop', 'Webapp'),
        component('api', 'erp', 'Service'),
        component('db', 'erp', 'Database'),
        component('bus', 'hub', 'Queue'),
        component('etl', 'dwh', 'Service'),
        component('gone', 'dwh', 'Service', [], 'Decommissioned'),
    ],
    frameworks: [],
    links: [
        link('web', 'api', 'Calls'),
        link('web', 'bus', 'Publishes'),
        link('api', 'bus', 'Consumes'),
        link('api', 'db', 'ReadsWrites'),
        link('etl', 'db', 'Reads'),
        link('etl', 'api', 'Calls', 'Removed'),
        link('gone', 'bus', 'Consumes'),
    ],
};

describe('system map', () => {
    it('joins component links into one edge per pair of systems, active only, none inside a system', () => {
        expect(
            systemMap(s).edges.map((e) => [e.source, e.target, e.links.map((l) => `${l.source}>${l.target}`)]),
        ).toEqual([
            ['erp', 'hub', ['api>bus']],
            ['dwh', 'erp', ['etl>db']],
            ['shop', 'erp', ['web>api']],
            ['shop', 'hub', ['web>bus']],
        ]);
    });

    it('puts who needs left of what it needs, on the longest path', () => {
        const m = systemMap(s);
        expect(Object.fromEntries(m.nodes.map((n) => [n.name, [n.layer, n.row]]))).toEqual({
            ERP: [1, 0],
            Hub: [2, 0],
            Reporting: [0, 0],
            Webshop: [0, 1],
        });
        expect([m.layers, m.rows]).toEqual([3, 2]);
    });

    it('survives a cycle', () => {
        const cyclic = { ...s, links: [...s.links, link('bus', 'web', 'Calls')] };
        const m = systemMap(cyclic);
        expect(m.nodes.every((n) => n.layer >= 0 && n.layer < m.layers)).toBe(true);
        expect(m.edges).toHaveLength(5);
    });
});
