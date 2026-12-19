import { describe, expect, it } from 'vitest';
import { singlePoints, type SpofInput } from './spof';

type Wan = SpofInput['wanLinks'][number];
const wan = (id: string, site: string, router: string | null, state: Wan['state'] = 'Active'): Wan => ({
    id,
    name: id,
    site,
    router,
    state,
});

const sites = [
    { id: 'ham', name: 'HAM' },
    { id: 'ham2', name: 'HAM-2' },
    { id: 'bre', name: 'BRE' },
    { id: 'fra', name: 'FRA' },
];
const equipment: SpofInput['equipment'] = [
    { id: 'fw', name: 'ham-fw-01', redundantWith: null, state: 'InUse' },
    { id: 'r1', name: 'bre-rt-01', redundantWith: 'r2', state: 'InUse' },
    { id: 'r2', name: 'bre-rt-02', redundantWith: null, state: 'InUse' },
];

describe('single points of failure', () => {
    it('names a site with one WAN link, and one whose links all end at one device without a partner', () => {
        const found = singlePoints({
            wanLinks: [
                wan('HAM fibre', 'ham', 'fw'),
                wan('HAM LTE', 'ham', 'fw'),
                wan('HAM-2 fibre', 'ham2', null),
                wan('BRE fibre', 'bre', 'r1'),
                wan('BRE LTE', 'bre', 'r1'),
                wan('FRA old', 'fra', 'fw', 'Retired'),
            ],
            segments: [],
            equipment,
            sites,
        });
        expect(found).toEqual([
            { kind: 'wan-one-device', site: { id: 'ham', name: 'HAM' }, device: { id: 'fw', name: 'ham-fw-01' } },
            { kind: 'single-wan', site: { id: 'ham2', name: 'HAM-2' }, link: 'HAM-2 fibre' },
        ]);
    });

    it('names a device that routes segments alone, not one with a partner (recorded on either of the two)', () => {
        const found = singlePoints({
            wanLinks: [],
            segments: [
                { id: 's1', name: 'HAM-SRV', routedBy: 'fw', state: 'Active' },
                { id: 's2', name: 'HAM-MGMT', routedBy: 'fw', state: 'Active' },
                { id: 's3', name: 'BRE-OFFICE', routedBy: 'r2', state: 'Active' },
                { id: 's4', name: 'HAM-OLD', routedBy: 'fw', state: 'Retired' },
            ],
            equipment,
            sites,
        });
        expect(found).toEqual([
            { kind: 'routes-alone', device: { id: 'fw', name: 'ham-fw-01' }, segments: ['HAM-MGMT', 'HAM-SRV'] },
        ]);
    });
});
