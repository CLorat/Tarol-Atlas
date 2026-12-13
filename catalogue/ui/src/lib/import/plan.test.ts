import { describe, expect, it } from 'vitest';
import type { PeopleRow } from '../api';
import { component, emptySnapshot, host, system, team } from '../fixture';
import type { Snapshot } from '../landscape';
import { parseCsv } from './csv';
import { de } from '../tarol/messages';
import {
    fieldsOf,
    germanChoices,
    germanFields,
    guessMapping,
    importKinds,
    planImport,
    readChoice,
    type ImportKind,
} from './plan';

const person = (id: string, name: string, more: Partial<PeopleRow> = {}): PeopleRow => ({
    id,
    name,
    mail: null,
    phone: null,
    identityProvider: null,
    login: null,
    state: 'Active',
    ...more,
});

// Payments owns the ERP (live, all needs normal); an old ERP was retired; web-01 runs the ERP's web app; Anna left.
const snapshot: Snapshot = {
    ...emptySnapshot,
    teams: [team('payments', 'Payments'), team('old', 'Old team', { state: 'Disbanded' })],
    people: [
        person('tobias', 'Tobias Lang', { mail: 'tobias@example.com' }),
        person('anna', 'Anna Berg', { state: 'Left' }),
    ],
    systems: [
        system('erp', 'ERP', 'Live', {
            team: 'payments',
            confidentiality: 'Normal',
            integrity: 'Normal',
            availability: 'Normal',
        }),
        system('erp-old', 'Old ERP', 'Retired'),
    ],
    hosts: [host('web-01')],
    components: [{ ...component('erp-ui', 'erp', 'Webapp'), host: 'web-01' }],
};

const plan = (kind: ImportKind, csv: string) => {
    const table = parseCsv(csv);
    return planImport(kind, table, guessMapping(kind, table.headers), snapshot);
};

describe('mapping columns', () => {
    it('takes a column by the field, its English or German label or an alias, each column once', () => {
        expect(guessMapping('systems', ['Anwendung', 'Owner', 'Beschreibung', 'C', 'Umgebung'])).toEqual({
            name: 0,
            team: 1,
            description: 2,
            confidentiality: 3, // C, I, A: the usual short headers
            integrity: null,
            availability: null,
            environment: 4,
        });
        expect(guessMapping('hosts', ['Hostname', 'Type', 'hostname'])).toMatchObject({ name: 0, kind: 1 });
    });
});

describe("the model's German labels", () => {
    it('are the ones the import reads, for every field and choice it offers', () => {
        const aggregate = {
            people: 'Person',
            teams: 'Team',
            systems: 'SoftwareSystem',
            components: 'Component',
            hosts: 'Host',
        };
        for (const kind of importKinds) {
            for (const f of fieldsOf(kind)) {
                const label = de[`field.${aggregate[kind]}.${f.key}`];
                if (label) expect(germanFields[f.key] ?? []).toContain(label);
                if (f.type.kind === 'choice') {
                    for (const v of f.type.values) expect(germanChoices[v]).toBe(de[`enum.${f.type.enum}.${v}`]);
                }
            }
        }
    });
});

describe('reading a choice', () => {
    it("reads a member's name, its English or German label or an alias, any case and spacing", () => {
        const need = {
            kind: 'choice',
            enum: 'ProtectionNeed',
            values: ['Normal', 'High', 'VeryHigh'],
            aliases: { '3': 'VeryHigh' },
        } as const;
        expect(['VeryHigh', 'very high', 'Very_High', 'Sehr hoch', '3'].map((c) => readChoice(need, c))).toEqual([
            'VeryHigh',
            'VeryHigh',
            'VeryHigh',
            'VeryHigh',
            'VeryHigh',
        ]);
        expect(readChoice(need, 'extreme')).toBeNull();
    });
});

describe('planning a file', () => {
    it('matches a line to an item in use by its name; new, changed field by field, unchanged', () => {
        const p = plan(
            'systems',
            'name,team,confidentiality,integrity,availability,environment\n' +
                'erp,,high,,,\n' + // the ERP, one need raised; empty cells keep what is there
                'ERP-x,Payments,normal,normal,normal,prod\n' + // new
                'Old ERP,Payments,normal,normal,normal,prod\n', // the retired one's name is free again: new
        );
        expect(p.lines.map((l) => [l.status, l.name, l.id ?? null])).toEqual([
            ['changed', 'erp', 'erp'],
            ['new', 'ERP-x', null],
            ['new', 'Old ERP', null],
        ]);
        expect(p.lines[0]?.changes).toEqual([{ field: 'confidentiality', from: 'Normal', to: 'High' }]);
        // what the preview showed, for apply to check it still holds (D-71)
        expect(p.lines[0]?.expected).toEqual({ confidentiality: 'Normal' });
        expect(p.lines[1]?.expected).toBeUndefined();
        expect(p.lines[1]?.values).toEqual({
            name: 'ERP-x',
            team: 'payments',
            confidentiality: 'Normal',
            integrity: 'Normal',
            availability: 'Normal',
            environment: 'Production',
        });
        expect(p.counts).toEqual({ new: 2, changed: 1, unchanged: 0, error: 0 });
        expect(plan('systems', 'name,team\nERP,payments').lines[0]?.status).toBe('unchanged');
    });

    it("says what is wrong per cell: the backend's rules, no such choice, no such item, a new item's required field", () => {
        const p = plan('systems', 'name,team,confidentiality,environment\nShop,Old team,extreme,prod\n');
        expect(p.lines[0]?.status).toBe('error');
        expect(p.lines[0]?.errors).toEqual([
            { field: 'team', code: 'reference', value: 'Old team' }, // disbanded: not one to own anything
            { field: 'confidentiality', code: 'choice', value: 'extreme' },
            { field: 'integrity', code: 'Required' },
            { field: 'availability', code: 'Required' },
        ]);
        expect(plan('people', 'name,mail\nJo,not-a-mail').lines[0]?.errors).toEqual([
            { field: 'mail', code: 'Email', value: 'not-a-mail' },
        ]);
        expect(plan('hosts', 'name,kind\nweb 01,Virtual').lines[0]?.errors).toEqual([
            { field: 'name', code: 'Pattern', value: 'web 01' },
        ]);
        expect(plan('hosts', 'kind\nVirtual').lines[0]?.errors).toEqual([{ field: 'name', code: 'Required' }]);
    });

    it('refuses the second line that names an item already named', () => {
        const p = plan('people', 'name\nJo Weber\njo weber\n');
        expect(p.lines.map((l) => l.status)).toEqual(['new', 'error']);
        expect(p.lines[1]?.errors).toEqual([{ field: null, code: 'duplicate' }]);
    });

    it("reads a team's members as names in one cell; someone who left is no one to add", () => {
        const p = plan('teams', 'name,members\nPayments,"Tobias Lang; tobias lang"\nOps,Anna Berg\n');
        expect(p.lines[0]?.status).toBe('changed');
        expect(p.lines[0]?.changes).toEqual([{ field: 'members', from: '', to: 'tobias' }]);
        expect(p.lines[1]?.errors).toEqual([{ field: 'members', code: 'reference', value: 'Anna Berg' }]);
    });

    it('matches a component by its system and name, and a host by its name', () => {
        const p = plan(
            'components',
            'system,component,kind,server\nERP,erp-ui,,\nERP,erp-api,Service,web-01\nShop,api,Service,\n',
        );
        expect(p.lines.map((l) => [l.status, l.name])).toEqual([
            ['unchanged', 'ERP/erp-ui'],
            ['new', 'ERP/erp-api'],
            ['error', '/api'],
        ]);
        expect(p.lines[2]?.errors).toEqual([{ field: 'system', code: 'reference', value: 'Shop' }]);
        expect(plan('hosts', 'name,kind\nWEB-01,Physical').lines[0]?.changes).toEqual([
            { field: 'kind', from: 'Virtual', to: 'Physical' },
        ]);
    });

    it("compares a matched item's description with its details, once read; before that it counts as a change", () => {
        const table = parseCsv('name,description\nERP,The ERP\nweb-x,new\n');
        const mapping = guessMapping('systems', table.headers);
        const before = planImport('systems', table, mapping, snapshot);
        expect(before.lines[0]?.changes).toEqual([{ field: 'description', from: '?', to: 'The ERP' }]);
        const same = planImport('systems', table, mapping, snapshot, { descriptions: new Map([['erp', 'The ERP']]) });
        expect(same.lines[0]?.status).toBe('unchanged');
        const other = planImport('systems', table, mapping, snapshot, { descriptions: new Map([['erp', null]]) });
        expect(other.lines[0]?.changes).toEqual([{ field: 'description', from: '', to: 'The ERP' }]);
    });

    it("takes values read from an item's details over the list's, for an item changed since the lists were read", () => {
        const table = parseCsv('name,team\nERP,Payments\n'); // the list says Payments already
        const mapping = guessMapping('systems', table.headers);
        const p = planImport('systems', table, mapping, snapshot, { fresher: new Map([['erp', { team: 'old' }]]) });
        expect(p.lines[0]?.expected).toEqual({ team: 'old' });
    });
});
