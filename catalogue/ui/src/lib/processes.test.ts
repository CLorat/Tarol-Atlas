import { describe, expect, it } from 'vitest';
import type { ProcessesRow } from './api';
import { subsystem, system } from './fixture';
import type { Snapshot } from './landscape';
import { processRows } from './processes';

const process = (uses: ProcessesRow['uses']): ProcessesRow => ({
    id: 'otc',
    name: 'Order to cash',
    team: null,
    hours: '24x7',
    confidentiality: 'High',
    integrity: 'High',
    availability: 'VeryHigh',
    recoveryTime: 'Hour1',
    recoveryPoint: null,
    uses,
    state: 'Active',
    systems: uses.map((u) => u.system),
});

describe('business processes (D-78)', () => {
    it('names what a process runs on: a system, or "System / Subsystem"; needed first', () => {
        const s = {
            systems: [system('erp', 'ERP'), system('crm', 'CRM'), system('shop', 'Webshop')],
            subsystems: [subsystem('fin', 'erp', 'Finance')],
            teams: [],
            processes: [
                process([
                    { system: 'crm', subsystem: null, reliance: 'Helpful' },
                    { system: 'shop', subsystem: null, reliance: 'Needed' },
                    { system: 'erp', subsystem: 'fin', reliance: 'Needed' },
                ]),
            ],
        } as unknown as Snapshot;
        const [row] = processRows(s);
        expect(row?.runsOn.map((p) => `${p.label}:${p.reliance}`)).toEqual([
            'ERP / Finance:Needed',
            'Webshop:Needed',
            'CRM:Helpful',
        ]);
        expect(row?.systems).toEqual(['CRM', 'ERP', 'Webshop']);
    });
});
