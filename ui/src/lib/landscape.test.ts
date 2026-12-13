import { describe, expect, it } from 'vitest';
import type { BusinessAreasRow, BusinessProcessesRow, IssuesRow } from './api';
import { businessToDos, landscape } from './landscape';

const area = (
    name: string,
    kind: BusinessAreasRow['kind'],
    processes = 1,
    state: BusinessAreasRow['state'] = 'Active',
): BusinessAreasRow => ({ id: name, name, kind, owner: name, head: null, state, ownerName: name, processes });
const process = (
    name: string,
    area: string,
    state: BusinessProcessesRow['state'] = 'Active',
): BusinessProcessesRow => ({
    id: name,
    name,
    area,
    owner: area,
    sites: [],
    regimes: [],
    state,
    businessAreasProcessesWhere: state !== 'Retired',
    regimesProcessesWhere: state !== 'Retired',
    retireBusinessAreaNoActiveProcessesWhere: state !== 'Retired',
});
const issue = (title: string, reviewOn: string | null, state: IssuesRow['state'] = 'Open'): IssuesRow => ({
    id: title,
    title,
    kind: 'External',
    owner: 'c',
    areas: [],
    sites: [],
    reviewOn,
    state,
});

describe('landscape', () => {
    it('puts the active areas in their band by name, each with its active processes by name', () => {
        const map = landscape(
            [
                area('Warehousing', 'Core'),
                area('Transport', 'Core'),
                area('IT', 'Supporting'),
                area('Old', 'Core', 0, 'Retired'),
            ],
            [
                process('Line haul', 'Transport'),
                process('Dispatch', 'Transport'),
                process('Gone', 'Transport', 'Retired'),
            ],
        );
        expect(map.Core.map((a) => a.name)).toEqual(['Transport', 'Warehousing']);
        expect(map.Core[0]?.processes.map((p) => p.name)).toEqual(['Dispatch', 'Line haul']);
        expect(map.Supporting.map((a) => a.name)).toEqual(['IT']);
        expect(map.Management).toEqual([]);
    });
});

describe('business to-dos', () => {
    it('lists open issues due for review on or before today, the oldest first', () => {
        const d = businessToDos(
            [],
            [
                issue('Later', '2026-12-14'),
                issue('Today', '2026-12-13'),
                issue('Past', '2026-01-01'),
                issue('Closed', '2026-01-01', 'Closed'),
                issue('Never', null),
            ],
            '2026-12-13',
        );
        expect(d.issuesDue.map((i) => i.title)).toEqual(['Past', 'Today']);
        expect(d.issuesWithoutReview.map((i) => i.title)).toEqual(['Never']);
    });

    it('lists active core areas without active processes', () => {
        const d = businessToDos(
            [
                area('Transport', 'Core', 2),
                area('Warehousing', 'Core', 0),
                area('IT', 'Supporting', 0),
                area('Old', 'Core', 0, 'Retired'),
            ],
            [],
            '2026-12-13',
        );
        expect(d.coreAreasWithoutProcesses.map((a) => a.name)).toEqual(['Warehousing']);
    });
});
