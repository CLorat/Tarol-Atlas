import ELK from 'elkjs/lib/elk.bundled.js';
import { describe, expect, it } from 'vitest';
import { component, inPart, link, subsystem, system } from '../fixture';
import type { Snapshot } from '../landscape';
import { layOut, LARGE_ARROWS, toElk } from './elk-layout';
import { coreGroup, emptyView, landscapeGraph, neighbourhood, type MapView } from './landscape-graph';

// shop: web -> api -> db, api -> core (erp); erp: core -> files; old: retired, nothing active
const snapshot: Snapshot = {
    teams: [],
    people: [],
    reviewCampaigns: [],
    interfaces: [],
    systems: [system('shop', 'Webshop'), system('erp', 'ERP'), system('old', 'Intranet', 'Retired')],
    components: [
        component('web', 'shop', 'Webapp'),
        component('api', 'shop', 'Service'),
        component('db', 'shop', 'Database'),
        component('core', 'erp', 'Service'),
        component('files', 'erp', 'Share'),
        component('portal', 'old', 'Webapp', [], 'Decommissioned'),
    ],
    frameworks: [],
    links: [
        link('web', 'api', 'Calls'),
        link('api', 'db', 'ReadsWrites'),
        link('api', 'core', 'Calls'),
        link('core', 'files', 'Mounts'),
        link('portal', 'core', 'Calls', 'Removed'),
        link('web', 'core', 'Calls', 'New'),
    ],
    accounts: [],
    certificates: [],
    vendors: [],
    sites: [],
    siteConnections: [],
    clientNetworks: [],
    identityProviders: [],
    signIns: [],
    maintenanceWindows: [],
    notes: [],
    backups: [],
    regimes: [],
    networkDevices: [],
    deviceConnections: [],
    wirelessNetworks: [],
    haGroups: [],
    devices: [],
    subsystems: [],
    retentions: [],
    segments: [],
    hosts: [],
};
const view = (v: Partial<MapView>): MapView => ({ ...emptyView, ...v });
const boxes = (v: Partial<MapView> = {}) =>
    landscapeGraph(snapshot, view(v)).systems.map(
        (x) => `${x.name}:${x.collapsed ? '+' : x.components.map((c) => c.id).join(',')}`,
    );
const arrows = (v: Partial<MapView> = {}) => landscapeGraph(snapshot, view(v)).arrows.map((a) => a.id);

describe('the landscape map', () => {
    it('draws every system with its active components, an arrow per active link between them', () => {
        expect(boxes()).toEqual(['ERP:core,files', 'Intranet:', 'Webshop:api,db,web']);
        expect(arrows()).toEqual(['api>core', 'api>db', 'core>files', 'web>api']);
        expect(landscapeGraph(snapshot).systems.find((x) => x.id === 'old')?.total).toBe(0);
    });

    it('hides systems, or shows only some (only wins)', () => {
        expect(boxes({ hidden: new Set(['erp']) })).toEqual(['Intranet:', 'Webshop:api,db,web']);
        expect(arrows({ hidden: new Set(['erp']) })).toEqual(['api>db', 'web>api']);
        expect(boxes({ only: new Set(['erp']), hidden: new Set(['erp']) })).toEqual(['ERP:core,files']);
    });

    it('collapses a system into one box and merges its arrows', () => {
        expect(boxes({ collapsed: new Set(['shop']) })).toEqual(['ERP:core,files', 'Intranet:', 'Webshop:+']);
        const g = landscapeGraph(snapshot, view({ collapsed: new Set(['shop']) }));
        // web>api and api>db are inside it; api>core is the system's
        expect(g.arrows.map((a) => a.id)).toEqual(['core>files', 'shop>core']);
        expect(g.arrows[1]?.links).toEqual([{ id: 'api>core', source: 'api', target: 'core', kind: 'Calls' }]);
    });

    it('isolates a box and what is within n links of it, either way', () => {
        expect(boxes({ isolate: { id: 'db', hops: 1 } })).toEqual(['Webshop:api,db']);
        expect(boxes({ isolate: { id: 'db', hops: 2 } })).toEqual(['ERP:core', 'Webshop:api,db,web']);
        expect(boxes({ isolate: { id: 'erp', hops: 0 } })).toEqual(['ERP:core,files']);
        expect(boxes({ isolate: { id: 'old', hops: 1 } })).toEqual(['Intranet:']);
        // isolation wins over hidden
        expect(boxes({ isolate: { id: 'db', hops: 1 }, hidden: new Set(['shop']) })).toEqual(['Webshop:api,db']);
        expect(neighbourhood([], [], 'x', 3)).toEqual(new Set());
    });

    it('follows what a box needs, or what needs it, transitively (V3)', () => {
        // web -> api -> db, api -> core -> files
        expect(boxes({ isolate: { id: 'api', hops: Infinity, direction: 'needs' } })).toEqual([
            'ERP:core,files',
            'Webshop:api,db',
        ]);
        expect(boxes({ isolate: { id: 'files', hops: Infinity, direction: 'neededBy' } })).toEqual([
            'ERP:core,files',
            'Webshop:api,web',
        ]);
        expect(boxes({ isolate: { id: 'files', hops: 1, direction: 'neededBy' } })).toEqual(['ERP:core,files']);
        expect(arrows({ isolate: { id: 'db', hops: Infinity, direction: 'neededBy' } })).toEqual(['api>db', 'web>api']);
    });
});

describe('its layout', () => {
    const elk = new ELK();
    it('nests the components in their systems and routes every arrow', async () => {
        const g = landscapeGraph(snapshot);
        const p = await layOut(g, elk);
        for (const x of g.systems) {
            const s = p.boxes.get(x.id);
            expect(s).toBeDefined();
            for (const c of x.components) {
                const b = p.boxes.get(c.id);
                expect(b && s && b.x >= s.x && b.y >= s.y && b.x + b.w <= s.x + s.w && b.y + b.h <= s.y + s.h).toBe(
                    true,
                );
            }
        }
        expect([...p.paths.keys()].sort()).toEqual(g.arrows.map((a) => a.id).sort());
        for (const d of p.paths.values()) expect(d).toMatch(/^M[\d.]+,[\d.]+( L[\d.]+,[\d.]+)+$/);
        // left to right: who calls left of what it calls
        expect(p.boxes.get('web')?.x).toBeLessThan(p.boxes.get('api')?.x ?? 0);
    });

    it('takes the fast settings above the threshold only', () => {
        const g = landscapeGraph(snapshot);
        expect(toElk(g).layoutOptions?.['elk.layered.nodePlacement.strategy']).toBe('NETWORK_SIMPLEX');
        const many = {
            ...g,
            arrows: Array.from({ length: LARGE_ARROWS + 1 }, (_, i) => ({ ...g.arrows[0]!, id: `a${String(i)}` })),
        };
        expect(toElk(many).layoutOptions?.['elk.layered.nodePlacement.strategy']).toBe('BRANDES_KOEPF');
    });
});

// the Webshop split (D-69): web and api in Checkout, db in the core; the ERP isn't split
describe('subsystems on the map', () => {
    const split: Snapshot = {
        ...snapshot,
        subsystems: [subsystem('checkout', 'shop', 'Checkout'), subsystem('empty', 'shop', 'Accounts')],
        components: snapshot.components.map((c) => (c.id === 'web' || c.id === 'api' ? inPart(c, 'checkout') : c)),
    };
    const graph = (v: Partial<MapView> = {}) => landscapeGraph(split, view(v));
    const parts = (v: Partial<MapView> = {}) =>
        (graph(v).systems.find((x) => x.id === 'shop')?.groups ?? []).map(
            (g) => `${g.name}:${g.collapsed ? `+${String(g.total)}` : g.components.map((c) => c.id).join(',')}`,
        );

    it("draws a split system's subsystems as boxes inside it, the core last, an empty subsystem left out", () => {
        expect(parts()).toEqual(['Checkout:api,web', '(core):db']);
        expect(graph().systems.find((x) => x.id === 'erp')?.groups).toBeUndefined();
        // a link between two parts of one system is drawn: api (Checkout) reads and writes db (core)
        expect(graph().arrows.map((a) => a.id)).toContain('api>db');
    });

    it('collapses a subsystem into one box: its arrows merge, the links inside it are not drawn', () => {
        expect(parts({ collapsed: new Set(['checkout']) })).toEqual(['Checkout:+2', '(core):db']);
        const arrows = graph({ collapsed: new Set(['checkout']) }).arrows.map((a) => a.id);
        // web>api is inside Checkout; api>db and api>core leave it
        expect(arrows).toEqual(['checkout>core', 'checkout>db', 'core>files']);
        // the core collapses the same way
        expect(parts({ collapsed: new Set([coreGroup('shop')]) })).toEqual(['Checkout:api,web', '(core):+1']);
        // a collapsed system wins over its subsystems
        expect(
            graph({ collapsed: new Set(['shop', 'checkout']) }).systems.find((x) => x.id === 'shop')?.groups,
        ).toBeUndefined();
    });

    it('isolates a subsystem and what is within n links of it', () => {
        expect(parts({ isolate: { id: 'checkout', hops: 0 } })).toEqual(['Checkout:api,web']);
        // one hop: what Checkout needs and what needs it, the core's db and the ERP's core
        expect(graph({ isolate: { id: 'checkout', hops: 1 } }).systems.map((x) => x.name)).toEqual(['ERP', 'Webshop']);
        expect(parts({ isolate: { id: 'checkout', hops: 1 } })).toEqual(['Checkout:api,web', '(core):db']);
    });

    it('lays a subsystem out as a container inside its system, a collapsed one as a box', async () => {
        const elk = toElk(graph({ collapsed: new Set([coreGroup('shop')]) }));
        const shop = elk.children?.find((n) => n.id === 'shop');
        expect(shop?.children?.map((n) => n.id)).toEqual(['checkout', coreGroup('shop')]);
        expect(shop?.children?.[0]?.children?.map((n) => n.id)).toEqual(['api', 'web']);
        expect(shop?.children?.[1]?.children).toBeUndefined();
        const placed = await layOut(graph(), new ELK());
        const outer = placed.boxes.get('shop');
        const inner = placed.boxes.get('checkout');
        const box = placed.boxes.get('api');
        // nested: the component inside its subsystem, the subsystem inside its system
        expect(outer && inner && box).toBeTruthy();
        if (outer && inner && box) {
            expect(inner.x).toBeGreaterThanOrEqual(outer.x);
            expect(inner.y + inner.h).toBeLessThanOrEqual(outer.y + outer.h);
            expect(box.x).toBeGreaterThanOrEqual(inner.x);
            expect(box.y + box.h).toBeLessThanOrEqual(inner.y + inner.h);
        }
    });
});
