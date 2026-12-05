import { describe, expect, it } from 'vitest';
import type { Analysis, Location, LocationLevel } from '../model/types';
import { buildTree } from './graph';
import { locationCollapsed, locationPath, locationView, UNPLACED } from './locations';
import fixture from './layout.fixture.json';

// tests/fixtures/layout/model.atlas: web and pick run on host; db, mon, legacy, lonely stand alone
const loc = (id: string, level: LocationLevel, parent?: string): Location => ({
    id,
    name: id.toUpperCase(),
    level,
    ...(parent ? { parent } : {}),
    source: { file: 'locations/fra.atlas', line: 1, column: 1 },
});
const placed = (): Analysis => {
    const a = structuredClone(fixture) as unknown as Analysis;
    a.landscape.locations = [
        loc('fra', 'site'),
        loc('fra-a', 'building', 'fra'),
        loc('fra-a0', 'floor', 'fra-a'),
        loc('sr1', 'room', 'fra-a0'),
        loc('r01', 'rack', 'sr1'),
    ];
    for (const e of a.landscape.elements) {
        if (e.id === 'host') e.location = 'r01';
        if (e.id === 'db') e.location = 'sr1';
        if (e.id === 'mon') e.kind = 'camera'; // physical, but nowhere
    }
    return a;
};

describe('locations view', () => {
    it('puts hardware into its location and what runs on it inside it', () => {
        const v = locationView(placed(), 'rack');
        const tree = buildTree(v);
        expect(tree.get('host')?.parent).toBe('r01');
        expect(tree.get('web')?.parent).toBe('host');
        expect(tree.get('db')?.parent).toBe('sr1');
        expect(tree.get('r01')?.parent).toBe('sr1');
        expect(tree.get('fra-a')?.parent).toBe('fra');
        // physical without a location → its own box; logical without one → left out
        expect(tree.get('mon')?.parent).toBe(UNPLACED);
        expect(tree.has('lonely')).toBe(false);
    });

    it('leaves out locations with no hardware in them', () => {
        const a = placed();
        a.landscape.locations = [...(a.landscape.locations ?? []), loc('empty', 'room', 'fra-a0'), loc('hq', 'site')];
        const ids = locationView(a, 'rack').landscape.zones.map((z) => z.id);
        expect(ids).toContain('fra-a0');
        expect(ids).not.toContain('empty');
        expect(ids).not.toContain('hq');
    });

    it('down to a level: deeper locations are left out, their hardware moves up', () => {
        const v = locationView(placed(), 'building');
        expect(v.landscape.zones.map((z) => z.id).filter((z) => z !== UNPLACED)).toEqual(['fra', 'fra-a']);
        const tree = buildTree(v);
        expect(tree.get('host')?.parent).toBe('fra-a');
        expect(tree.get('db')?.parent).toBe('fra-a');
        const site = buildTree(locationView(placed(), 'site'));
        expect(site.get('host')?.parent).toBe('fra');
    });

    it('folds in what runs on the hardware by default', () => {
        expect([...locationCollapsed(locationView(placed(), 'rack'))]).toEqual(['host']);
    });

    it('the path of an element, inherited from what it runs on', () => {
        expect(locationPath(placed(), 'web').map((l) => l.id)).toEqual(['fra', 'fra-a', 'fra-a0', 'sr1', 'r01']);
        expect(locationPath(placed(), 'lonely')).toEqual([]);
    });
});
