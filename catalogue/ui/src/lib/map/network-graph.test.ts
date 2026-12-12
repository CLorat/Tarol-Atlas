import ELK from 'elkjs/lib/elk.bundled.js';
import { describe, expect, it } from 'vitest';
import { component, host, hostId, link, offered, segment, system } from '../fixture';
import type { Snapshot } from '../landscape';
import { layOut } from './elk-layout';
import { networkGraph, NO_SEGMENT } from './network-graph';

const on = (c: ReturnType<typeof component>, h: string): ReturnType<typeof component> => ({ ...c, host: hostId(h) });
const inside = (h: ReturnType<typeof host>, x: string | null): ReturnType<typeof host> => ({ ...h, segment: x });
// web (DMZ) → api (internal) → db (restricted); a batch job beside the api; a cache in another internal segment; a scanner
// in no segment calls the api
const snapshot: Snapshot = {
    systems: [system('shop', 'Webshop')],
    components: [
        on(component('web', 'shop', 'Webapp'), 'web-01'),
        on(component('api', 'shop', 'Service'), 'app-01'),
        on(component('batch', 'shop', 'Service'), 'app-01'),
        on(component('db', 'shop', 'Database'), 'db-01'),
        on(component('scan', 'shop', 'Service'), 'scan-01'),
        on(component('cache', 'shop', 'Service'), 'app-02'),
        on(component('old', 'shop', 'Service', [], 'Decommissioned'), 'web-01'),
    ],
    frameworks: [],
    interfaces: [offered('api'), offered('db', 'sql')],
    links: [
        link('web', 'api', 'Calls'),
        link('api', 'db', 'Reads', 'Active', 'sql'),
        link('batch', 'db', 'Writes', 'Active', 'sql'),
        link('db', 'web', 'Calls'),
        link('batch', 'api', 'Calls'),
        link('scan', 'api', 'Calls'),
        link('old', 'api', 'Calls'),
        link('api', 'cache', 'Calls'),
    ],
    accounts: [],
    certificates: [],
    vendors: [],
    hosts: [
        inside(host('web-01'), 'dmz'),
        inside(host('app-01'), 'app'),
        inside(host('db-01'), 'data'),
        inside(host('scan-01'), null),
        inside(host('app-02'), 'app2'),
        inside(host('gone-01', null, 'Decommissioned'), 'dmz'),
    ],
    sites: [],
    siteConnections: [],
    segments: [
        segment('data', 'Restricted', { vlan: 130 }),
        segment('app', 'Internal'),
        segment('dmz', 'Dmz', { cidrs: ['10.10.110.0/24'] }),
        segment('old', 'Untrusted', { state: 'Retired' }),
        segment('empty', 'Internal'),
        segment('app2', 'Internal'),
    ],
};

describe('the network view', () => {
    const g = networkGraph(snapshot);

    it('draws the active segments lowest trust first, each with its active hosts, and the hosts in none apart', () => {
        expect(g.systems.map((x) => [x.id, x.components.map((h) => h.id)])).toEqual([
            ['dmz', ['web-01']],
            ['app', ['app-01']],
            ['app2', ['app-02']],
            ['empty', []],
            ['data', ['db-01']],
            [NO_SEGMENT, ['scan-01']],
        ]);
        expect(g.systems.find((x) => x.id === 'app')?.components[0]?.components).toEqual([
            'Webshop/api',
            'Webshop/batch',
        ]);
    });

    it('draws one arrow per pair of hosts, and marks the arrows into higher trust', () => {
        expect(g.arrows.map((a) => [a.id, a.links.length, a.crossing])).toEqual([
            ['app-01>app-02', 1, 'level'],
            ['app-01>db-01', 2, 'up'],
            ['db-01>web-01', 1, 'down'],
            ['scan-01>app-01', 1, 'level'],
            ['web-01>app-01', 1, 'up'],
        ]);
    });

    it('lays out with ELK', async () => {
        const p = await layOut(g, new ELK());
        expect(p.boxes.get('dmz')).toBeDefined();
        expect(p.boxes.get('db-01')).toBeDefined();
        expect(p.paths.get('web-01>app-01')).toMatch(/^M/);
    });
});
