import { graphLayout } from '@clorat/tarol-components';
import { describe, expect, it } from 'vitest';
import { component, link, system } from './fixture';
import { systemMap } from './graph';
import type { Snapshot } from './landscape';

const s: Snapshot = {
    interfaces: [],
    reported: [],
    accounts: [],
    certificates: [],
    vendors: [],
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

    it('lays out who needs left of what it needs, on the longest path (graphLayout over the nodes by name)', () => {
        const m = systemMap(s);
        expect(m.nodes.map((n) => [n.name, n.components])).toEqual([
            ['ERP', 2],
            ['Hub', 1],
            ['Reporting', 1],
            ['Webshop', 1],
        ]);
        const placed = graphLayout(
            m.nodes.map((n) => n.id),
            m.edges,
        );
        expect(Object.fromEntries(placed.nodes.map((n) => [n.key, n.layer]))).toEqual({
            dwh: 0,
            shop: 0,
            erp: 1,
            hub: 2,
        });
        expect([placed.layers, placed.rows, placed.crossings]).toEqual([3, 2, 0]);
    });

    it('survives a cycle', () => {
        const cyclic = { ...s, links: [...s.links, link('bus', 'web', 'Calls')] };
        const m = systemMap(cyclic);
        expect(m.edges).toHaveLength(5);
        const placed = graphLayout(
            m.nodes.map((n) => n.id),
            m.edges,
        );
        // hub -> shop closes two cycles; the walk starts at ERP (first by name) and meets them at Webshop's edges, which
        // are drawn back below the boxes
        expect(placed.edges.filter((e) => e.back).map((e) => `${e.source}>${e.target}`)).toEqual([
            'shop>erp',
            'shop>hub',
        ]);
    });
});
