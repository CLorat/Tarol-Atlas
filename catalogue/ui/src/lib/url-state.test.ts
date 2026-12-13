import { listRows } from '@clorat/tarol-components';
import type { Translate } from '@clorat/tarol-design';
import { describe, expect, it } from 'vitest';
import { component, system } from './fixture';
import type { Snapshot } from './landscape';
import { definitions, type ListDefinition } from './lists';
import {
    initialState,
    isolationOf,
    isolationQuery,
    mapViewOf,
    readState,
    reserved,
    shownList,
    withoutIsolation,
    withoutShow,
    withMapView,
    writeState,
    type ListState,
} from './url-state';

const t: Translate = Object.assign((id: string) => id, { has: () => true });
const lists = definitions(t, '2026-12-11');
const components = lists.components as unknown as ListDefinition<unknown>;
const snapshot: Snapshot = {
    teams: [],
    people: [],
    reviewCampaigns: [],
    interfaces: [],
    systems: [system('shop', 'Webshop'), system('erp', 'ERP'), system('old', 'Intranet', 'Retired')],
    components: [
        component('web', 'shop', 'Webapp'),
        component('db', 'shop', 'Database'),
        component('core', 'erp', 'Service'),
        component('files', 'erp', 'Share'),
    ],
    frameworks: [],
    links: [],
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

describe('a list in the URL', () => {
    it('reads back what it wrote', () => {
        const state: ListState = {
            chosen: { kind: 'Database', system: 'Webshop' },
            search: 'night ly',
            sort: 'name',
            direction: 'descending',
            tab: 'live',
        };
        const query = writeState(components, state);
        expect(query).toBe(
            '?list=components&system=Webshop&kind=Database&q=night+ly&sort=name&dir=descending&tab=live',
        );
        expect(readState(query, components)).toEqual({
            ...state,
            chosen: { kind: ['Database'], system: ['Webshop'] },
        });
    });

    it("writes a filter's several values as repeated keys, so a value may hold a comma", () => {
        const state: ListState = { ...initialState, chosen: { kind: ['Database', 'Share'], system: ['Shop, B2B'] } };
        const query = writeState(components, state);
        expect(query).toBe('?list=components&system=Shop%2C+B2B&kind=Database&kind=Share');
        expect(readState(query, components).chosen).toEqual(state.chosen);
        expect(readState('?list=components&kind=Share&kind=Share', components).chosen).toEqual({ kind: ['Share'] });
    });

    it('writes nothing for the initial state, and "show" names the list even then', () => {
        expect(writeState(components, initialState)).toBe('');
        expect(writeState(components, { ...initialState, search: '  ' })).toBe('');
        expect(writeState(components, initialState, true)).toBe('?list=components&show=map');
        expect(shownList('?list=components&show=map')).toBe('components');
        expect(shownList('?list=components')).toBeUndefined();
        expect(withoutShow('?list=components&kind=Database&show=map')).toBe('?list=components&kind=Database');
        expect(withoutShow('?list=components&show=map')).toBe('?list=components');
    });

    it("starts from the defaults on another list's query, and ignores what isn't a filter", () => {
        expect(readState('?list=systems&state=Live', components)).toEqual(initialState);
        expect(readState('', components)).toEqual(initialState);
        expect(readState('?list=components&nope=1&dir=sideways', components)).toEqual(initialState);
    });

    it("uses no filter's key for its own names", () => {
        const keys = Object.values(lists).flatMap((l: ListDefinition<unknown>) => l.filters.map((f) => f.key));
        expect(keys.filter((k) => reserved.includes(k))).toEqual([]);
    });
});

// tarol-components' rule (listRows) over the catalogue's lists, as the list and the map use it
describe('the rows a list keeps', () => {
    const rows = components.rows(snapshot);
    const kept = (state: Partial<ListState>, tabs = []): string[] =>
        listRows(rows, components.columns, components.filters, { ...initialState, ...state }, tabs).map((r) =>
            components.rowKey(r),
        );

    it('keeps every row without a choice', () => {
        expect(kept({})).toHaveLength(4);
    });
    it('keeps a row with any chosen value of a filter, and with one of every filter`s', () => {
        expect(kept({ chosen: { kind: ['Database', 'Share'] } })).toEqual(['db', 'files']);
        expect(kept({ chosen: { kind: ['Database', 'Share'], system: ['ERP'] } })).toEqual(['files']);
        expect(kept({ chosen: { kind: [] } })).toHaveLength(4);
    });
    it('keeps the rows with every chosen value and the search text in a column', () => {
        expect(kept({ chosen: { system: 'ERP' } })).toEqual(['core', 'files']);
        expect(kept({ chosen: { system: 'ERP', kind: 'Share' } })).toEqual(['files']);
        expect(kept({ chosen: { system: null } })).toHaveLength(4);
        expect(kept({ search: 'WEBSHOP' })).toEqual(['web', 'db']);
    });
    it("keeps a tab's values and ignores a chosen value of the filter it fixes", () => {
        const tabs = [{ key: 'stores', label: 'x', query: { kind: ['Database', 'Share'] } }];
        expect(kept({ tab: 'stores', chosen: { kind: 'Webapp' } }, tabs as never)).toEqual(['db', 'files']);
    });
});

describe("the map's isolation in the URL (V3)", () => {
    it('reads a box, the direction and the hops, all of them as Infinity', () => {
        expect(isolationOf(isolationQuery('db', 'neededBy', Infinity))).toEqual({
            id: 'db',
            hops: Infinity,
            direction: 'neededBy',
        });
        expect(isolationOf('?isolate=db&follow=needs&hops=2')).toEqual({ id: 'db', hops: 2, direction: 'needs' });
    });
    it('falls back to one link either way, and to nothing without a box', () => {
        expect(isolationOf('?isolate=db&follow=sideways&hops=9')).toEqual({ id: 'db', hops: 1, direction: 'both' });
        expect(isolationOf('?follow=needs')).toBeUndefined();
    });
    it("forgets the isolation and keeps a list's state", () => {
        expect(withoutIsolation('?list=components&kind=Database&isolate=db&follow=needs&hops=all')).toBe(
            '?list=components&kind=Database',
        );
        expect(withoutIsolation('?isolate=db')).toBe('');
    });
});

describe("the map's view", () => {
    it('is the network view only when the query says so, and leaves the rest of the query alone', () => {
        expect(mapViewOf('')).toBe('systems');
        expect(mapViewOf('?view=network&list=hosts')).toBe('network');
        expect(withMapView('?list=hosts', 'network')).toBe('?list=hosts&view=network');
        expect(withMapView('?view=network', 'systems')).toBe('');
    });
});
