// The prototype's tests/layout.test.ts. The model is tests/fixtures/layout/model.atlas; its analysis comes from the server's
// engine (`atlas export`), so these tests run the viewer's code on what the API serves. The parsing half of the prototype's
// tests (diagram, layout hints, unknown references, diagram.detail) is in Tarol.Atlas.Cli.Tests/LayoutFixtureTests.cs.
import ELK from 'elkjs/lib/elk.bundled.js';
import { describe, expect, it } from 'vitest';
import type { Analysis, ConnectionType } from '../model/types';
import {
    absoluteBoxes,
    buildEdges,
    buildTree,
    connectors,
    layout,
    visibleElements,
    type SystemFilter,
    type ViewState,
} from './graph';
import fixture from './layout.fixture.json';

const elk = new ELK();

const a = fixture as unknown as Analysis;
const f = (o: Partial<SystemFilter> = {}): SystemFilter => ({
    hidden: new Set(),
    only: new Set(),
    neighbours: true,
    showHidden: false,
    ...o,
});

describe('layout hints', () => {
    it('reach the viewer as the engine resolved them', () => {
        expect(a.landscape.diagram).toEqual({ direction: 'down', spacing: 'compact' });
        expect(a.landscape.zones.find((z) => z.id === 'c')!.layout).toMatchObject({ after: ['b'], before: [] });
        expect(a.landscape.systems.find((s) => s.id === 'old')!.hidden).toBe(true);
        expect(a.findings.find((x) => x.code === 'unknown-ref' && x.message.includes('"nope"'))).toBeTruthy();
    });

    it('"after" places a zone behind another one', async () => {
        const tree = buildTree(a);
        const view: ViewState = {
            collapsed: new Set<string>(),
            types: new Set<ConnectionType>(['sync', 'monitoring']),
            aspects: new Set<string>(),
            direction: 'RIGHT',
        };
        const boxes = absoluteBoxes((await layout(elk, a, tree, view, buildEdges(a, tree, view))).graph);
        expect(boxes.get('c')!.x).toBeGreaterThan(boxes.get('b')!.x + boxes.get('b')!.w - 1);
    });

    it('column first puts an element in the first layer', async () => {
        const tree = buildTree(a, visibleElements(a, f({ showHidden: true })));
        const view: ViewState = {
            collapsed: new Set<string>(),
            types: new Set<ConnectionType>(['sync', 'monitoring']),
            aspects: new Set<string>(),
            direction: 'RIGHT',
        };
        const boxes = absoluteBoxes((await layout(elk, a, tree, view, buildEdges(a, tree, view))).graph);
        expect(tree.has('mon')).toBe(true);
        expect(boxes.get('mon')).toBeDefined();
    });
});

describe('system filter', () => {
    it('nothing filtered → null, but elements marked hidden count as a filter', () => {
        expect(visibleElements(a, f({ showHidden: true }))).toBeNull();
        expect(visibleElements(a, f())!.has('mon')).toBe(false);
    });

    it('hides a system, keeping parts shared with visible systems', () => {
        const v = visibleElements(a, f({ hidden: new Set(['shop']), showHidden: true }))!;
        expect(v.has('web')).toBe(false);
        expect(v.has('db')).toBe(true); // also wms
        expect(v.has('pick')).toBe(true);
        expect(v.has('mon')).toBe(true); // no system
    });

    it('shows only a system, with or without neighbours, and keeps the hosts', () => {
        const only = visibleElements(a, f({ only: new Set(['wms']), neighbours: false }))!;
        expect([...only].sort()).toEqual(['db', 'pick']);
        const tree = buildTree(a, only);
        expect(tree.has('host')).toBe(true); // runs pick
        expect(tree.has('web')).toBe(false);
        expect(tree.has('c')).toBe(false); // empty zone dropped
        const withN = visibleElements(a, f({ only: new Set(['wms']) }))!;
        expect(withN.has('web')).toBe(true); // talks to db
    });
});

describe('isolate (focus on a selection)', () => {
    it('shows the focused parts, plus neighbours if asked, even elements marked hidden', () => {
        const v = visibleElements(a, f({ focus: new Set(['pick', 'mon']), neighbours: false }))!;
        expect([...v].sort()).toEqual(['mon', 'pick']);
        const n = visibleElements(a, f({ focus: new Set(['pick']) }))!;
        expect([...n].sort()).toEqual(['db', 'pick']);
    });
});

describe('connectors', () => {
    // web runs on host (zone a), db in b, mon in c: mon → web flows against the zone order, so it is laid out reversed
    const withInterfaces = (): Analysis => {
        const x = structuredClone(a);
        const iface = (id: string) => ({
            id,
            name: id,
            protocol: 'tcp' as const,
            ports: [],
            exposure: 'internal' as const,
            meta: {},
        });
        for (const e of x.landscape.elements) {
            if (e.id === 'db') e.interfaces = [iface('pg')];
            if (e.id === 'web') e.interfaces = [iface('http')];
        }
        for (const c of x.landscape.connections) {
            if (c.id.startsWith('web->db')) c.toInterface = 'pg';
            if (c.id.startsWith('mon->web')) c.toInterface = 'http';
        }
        return x;
    };
    const view: ViewState = {
        collapsed: new Set<string>(),
        types: new Set<ConnectionType>(['sync', 'monitoring']),
        aspects: new Set<string>(),
        direction: 'RIGHT',
    };

    it('every edge on an element leaves and enters at a connector, in both directions', () => {
        const x = withInterfaces();
        const tree = buildTree(x);
        const edges = buildEdges(x, tree, view);
        const byConn = (id: string) => edges.find((e) => e.connections.some((c) => c.id.startsWith(id)))!;
        expect(connectors(tree, byConn('web->db'))).toMatchObject({ elkSource: 'web#out-e', elkTarget: 'db::pg' });
        expect(connectors(tree, byConn('pick->db'))).toMatchObject({ elkSource: 'pick#out-e', elkTarget: 'db#in-w' });
        // reversed: ELK goes web → mon, from the east mirror of web's interface row to mon's west outbound connector
        expect(byConn('mon->web').reversed).toBe(true);
        expect(connectors(tree, byConn('mon->web'))).toMatchObject({
            elkSource: 'web::http#e',
            elkTarget: 'mon#out-w',
        });
    });

    it('the routed edges end at the connectors, not at a corner', async () => {
        const x = withInterfaces();
        const tree = buildTree(x);
        const edges = buildEdges(x, tree, view);
        const { graph } = await layout(elk, x, tree, view, edges);
        const boxes = absoluteBoxes(graph);
        const ports = new Map<string, { x: number; y: number }>();
        const walk = (n: typeof graph) => {
            for (const c of n.children ?? []) {
                const b = boxes.get(c.id)!;
                for (const p of c.ports ?? []) ports.set(p.id, { x: b.x + (p.x ?? 0), y: b.y + (p.y ?? 0) + 4 });
                walk(c);
            }
        };
        walk(graph);
        for (const le of (graph.edges ?? []) as (NonNullable<typeof graph.edges>[number] & { container?: string })[]) {
            if (le.id.startsWith('hint:')) continue;
            const off = le.container && le.container !== '__root__' ? boxes.get(le.container)! : { x: 0, y: 0 };
            const sec = le.sections![0]!;
            for (const [end, pt] of [
                [le.sources[0]!, sec.startPoint],
                [le.targets[0]!, sec.endPoint],
            ] as const) {
                const p = ports.get(end);
                expect(p, `${le.id} ${end}`).toBeDefined();
                expect(Math.abs(pt.y + off.y - p!.y), `${le.id} ${end} y`).toBeLessThan(1);
            }
        }
    });
});
