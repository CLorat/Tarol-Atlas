import { describe, expect, it } from 'vitest';
import type { BusinessAreasRow, BusinessDomainsRow, BusinessProcessesRow } from './api';
import { businessToDos, landscape } from './landscape';

const domain = (name: string, state: BusinessDomainsRow['state'] = 'Active'): BusinessDomainsRow => ({
    id: name,
    name,
    state,
});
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
    state,
    businessDomainsProcessesWhere: state !== 'Retired',
    businessAreasProcessesWhere: state !== 'Retired',
    regimesProcessesWhere: state !== 'Retired',
    retireBusinessAreaNoActiveProcessesWhere: state !== 'Retired',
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
});
