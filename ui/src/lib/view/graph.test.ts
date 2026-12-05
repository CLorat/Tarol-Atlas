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
