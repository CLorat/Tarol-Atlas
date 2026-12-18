import { describe, expect, it } from 'vitest';
import type { BusinessAreasRow, BusinessDomainsRow, BusinessProcessesRow } from './api';
import { businessToDos, landscape } from './landscape';

const domain = (
    name: string,
    state: BusinessDomainsRow['state'] = 'Active',
    parent: string | null = null,
): BusinessDomainsRow => ({
    id: name,
    name,
    parent,
    state,
    retireBusinessDomainNoActiveSubdomainsWhere: state !== 'Retired',
});
const sub = (name: string, parent: string): BusinessDomainsRow => domain(name, 'Active', parent);
const area = (name: string): BusinessAreasRow => ({
    id: name,
    name,
    domains: [],
    owner: name,
    state: 'Active',
    ownerName: name,
});
const process = (
    name: string,
    kind: BusinessProcessesRow['kind'],
    domains: string[],
    state: BusinessProcessesRow['state'] = 'Active',
): BusinessProcessesRow => ({
    id: name,
    name,
    kind,
    domains,
    area: 'Transport',
    owner: 'Transport',
    sites: [],
    regimes: [],
    deliversTo: [],
    state,
    businessDomainsProcessesWhere: state !== 'Retired',
    businessAreasProcessesWhere: state !== 'Retired',
    regimesProcessesWhere: state !== 'Retired',
    retireBusinessAreaNoActiveProcessesWhere: state !== 'Retired',
    spaceTypeNeedsSitesWhere: state === 'Active',
});
describe('landscape', () => {
    it('puts the value-creating processes in one pillar per active domain, the others in their band, each by name', () => {
        const map = landscape(
            [domain('Warehousing'), domain('Transport'), domain('Old', 'Retired')],
            [area('Transport')],
            [
                process('Line haul', 'ValueCreating', ['Transport']),
                process('Dangerous goods', 'ValueCreating', ['Transport']),
                process('Inbound', 'ValueCreating', ['Warehousing']),
                process('Dispatch', 'Management', ['Transport']),
                process('IT operations', 'Supporting', ['Warehousing', 'Transport', 'Old']),
                process('Gone', 'ValueCreating', ['Transport'], 'Retired'),
            ],
        );
        expect(map.pillars.map((d) => d.name)).toEqual(['Transport', 'Warehousing']);
        expect(map.pillars[0]?.processes.map((p) => p.name)).toEqual(['Dangerous goods', 'Line haul']);
        expect(map.pillars[1]?.processes.map((p) => p.name)).toEqual(['Inbound']);
        expect(map.Management.map((p) => [p.name, p.area, p.domains])).toEqual([
            ['Dispatch', 'Transport', ['Transport']],
        ]);
        expect(map.Supporting[0]?.domains).toEqual(['Transport', 'Warehousing']);
    });

    it("groups the subdomains inside their domain's pillar, each with its own processes (D-25)", () => {
        const map = landscape(
            [
                domain('Transport'),
                sub('Line haul', 'Transport'),
                sub('Distribution', 'Transport'),
                domain('Warehousing'),
            ],
            [],
            [
                process('Dispatch planning', 'ValueCreating', ['Transport']),
                process('Night trunking', 'ValueCreating', ['Line haul']),
                process('Shop deliveries', 'ValueCreating', ['Distribution']),
            ],
        );
        expect(map.pillars.map((d) => d.name)).toEqual(['Transport', 'Warehousing']);
        expect(map.pillars[0]?.processes.map((p) => p.name)).toEqual(['Dispatch planning']);
        expect(map.pillars[0]?.subdomains.map((s) => [s.name, s.processes.map((p) => p.name)])).toEqual([
            ['Distribution', ['Shop deliveries']],
            ['Line haul', ['Night trunking']],
        ]);
        expect(map.pillars[1]?.subdomains).toEqual([]);
    });
});

describe('business to-dos', () => {
    it('lists active domains without an active value-creating process', () => {
        const d = businessToDos(
            [domain('Transport'), domain('Warehousing'), domain('Old', 'Retired')],
            [
                process('Line haul', 'ValueCreating', ['Transport']),
                process('Inventory control', 'Supporting', ['Warehousing']),
                process('Gone', 'ValueCreating', ['Warehousing'], 'Retired'),
            ],
        );
        expect(d.domainsWithoutValueProcesses.map((a) => a.name)).toEqual(['Warehousing']);
    });

    it("counts a subdomain's value-creating processes toward its domain, not the other way round (D-25)", () => {
        const d = businessToDos(
            [domain('Transport'), sub('Line haul', 'Transport'), sub('Distribution', 'Transport')],
            [process('Night trunking', 'ValueCreating', ['Line haul'])],
        );
        expect(d.domainsWithoutValueProcesses.map((a) => a.name)).toEqual(['Distribution']);
    });
});
