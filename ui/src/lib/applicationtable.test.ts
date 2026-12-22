import { describe, expect, it } from 'vitest';
import { spec, type Names } from './applicationtable';
import { plan, pasteRows, type Values } from './table/engine';

const names: Names = {
    systems: [{ id: 'tms', name: 'TMS' }],
    makers: [{ id: 'sap', name: 'SAP' }],
    hosts: [
        { id: 'h1', name: 'ham-app-01' },
        { id: 'h2', name: 'ham-app-02' },
    ],
    frameworks: [{ id: 'dotnet', name: '.NET 8' }],
    characteristics: [{ id: 'internet', name: 'Internet-facing' }],
    teams: [{ id: 'it', name: 'IT' }],
    activeSystems: [],
    activeMakers: [],
    activeHosts: [],
    activeFrameworks: [],
    activeCharacteristics: [],
    activeTeams: [],
};

// as the view gives it when an edit starts: the maker as noted and the description too
const base: Values = {
    ...spec.blank,
    name: 'TMS core',
    system: 'tms',
    release: '4.2',
    hosts: ['h1'],
    owner: 'it',
    vendor: 'Noted vendor',
    description: 'Tours and orders.',
};

describe('the commands a changed application cell sends', () => {
    it('sends Change with the maker as noted and the description as they are, so only the release changes', () => {
        expect(plan(spec, base, { release: '4.3' }).map(({ request, body }) => ({ request, body }))).toEqual([
            {
                request: 'changeApplication',
                body: { vendor: 'Noted vendor', release: '4.3', description: 'Tours and orders.' },
            },
        ]);
    });

    it('assigns hosts, frameworks and characteristics each by its own command, and sets the manufacturer', () => {
        expect(
            plan(spec, base, { hosts: ['h1', 'h2'], frameworks: ['dotnet'], maker: 'sap' }).map((p) => [
                p.request,
                p.body,
            ]),
        ).toEqual([
            ['setApplicationMaker', { maker: 'sap' }],
            ['assignApplicationHosts', { hosts: ['h1', 'h2'] }],
            ['assignApplicationFrameworks', { frameworks: ['dotnet'] }],
        ]);
    });

    it('keeps the system: no command moves an application', () => {
        expect(spec.columns.find((c) => c.key === 'system')?.fixed).toBe(true);
        expect(plan(spec, base, { system: 'other' })).toEqual([]);
    });
});

describe('a new application', () => {
    it('needs a name, a system and an owner', () => {
        expect(spec.missing(spec.blank)).toEqual(['name', 'system', 'owner']);
    });

    it('is added with what Add takes; the manufacturer and hosts follow as their own commands', () => {
        const values: Values = { ...spec.blank, name: 'WMS', system: 'tms', owner: 'it', maker: 'sap', hosts: ['h2'] };
        expect(spec.create.body(values)).toEqual({
            system: 'tms',
            name: 'WMS',
            vendor: null,
            release: null,
            owner: 'it',
            description: null,
        });
        const created = { ...spec.blank, ...Object.fromEntries(spec.create.columns.map((c) => [c, values[c]])) };
        expect(plan(spec, created, values).map((p) => p.request)).toEqual([
            'setApplicationMaker',
            'assignApplicationHosts',
        ]);
    });

    it('is pasted by names: system, manufacturer, hosts separated by ;', () => {
        const [row] = pasteRows(
            spec,
            [['WMS', 'TMS', 'SAP', '2.0', 'ham-app-01; ham-app-02', '', '', 'IT']],
            'name',
            names,
        );
        expect(row?.errors).toEqual({});
        expect(row?.draft).toMatchObject({
            name: 'WMS',
            system: 'tms',
            maker: 'sap',
            release: '2.0',
            hosts: ['h1', 'h2'],
            owner: 'it',
        });
    });
});
