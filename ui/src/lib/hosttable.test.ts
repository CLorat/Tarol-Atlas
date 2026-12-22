import { describe, expect, it } from 'vitest';
import { spec, type Names } from './hosttable';
import { pasteRows, place, plan, type Values } from './table/engine';

const names: Names = {
    kinds: [
        { id: 'Physical', name: 'Physical server' },
        { id: 'Virtual', name: 'Virtual machine' },
    ],
    types: [{ id: 'esx', name: 'ESXi host' }],
    systems: [{ id: 'rhel9', name: 'RHEL 9' }],
    hosts: [{ id: 'esx1', name: 'ham-esx-01' }],
    spaces: [{ id: 'rack1', name: 'Rack 1' }],
    vendors: [{ id: 'aws', name: 'AWS' }],
    segments: [{ id: 'srv', name: 'HAM-SRV' }],
    teams: [{ id: 'it', name: 'IT' }],
    activeTypes: [],
    activeSystems: [],
    activeHosts: [],
    activeSpaces: [],
    activeVendors: [],
    activeSegments: [],
    activeTeams: [],
};
const base: Values = {
    ...spec.blank,
    name: 'tms-app-01',
    kind: 'Virtual',
    operatingSystem: 'rhel9',
    runsOn: 'esx1',
    owner: 'it',
    description: 'TMS application server.',
    region: null,
};

describe('the commands a changed host cell sends', () => {
    it('moves by Move with runs on, where and provider together, and the region as it is', () => {
        expect(plan(spec, base, { runsOn: null, provider: 'aws' }).map((p) => [p.request, p.body])).toEqual([
            ['moveHost', { runsOn: null, space: null, provider: 'aws', region: null }],
        ]);
    });

    it('changes the operating system by Change with the description as it is', () => {
        expect(plan(spec, base, { operatingSystem: null }).map((p) => [p.request, p.body])).toEqual([
            ['changeHost', { operatingSystem: null, description: 'TMS application server.' }],
        ]);
    });

    it('sets the type, segments and address by their own commands, and keeps the kind', () => {
        expect(
            plan(spec, base, { type: 'esx', segments: ['srv'], address: '10.10.20.11', kind: 'Physical' }).map(
                (p) => p.request,
            ),
        ).toEqual(['setHostType', 'assignHostSegments', 'setHostAddress']);
    });

    it('puts a refusal of the rules per kind at the cell it names', () => {
        expect(place(spec, { kind: 'invalid', errors: { runsOn: ['Host.VirtualNeedsHost'] } }, 'moveHost', {})).toEqual(
            {
                cells: { runsOn: 'Host.VirtualNeedsHost' },
            },
        );
    });
});

describe('a new host', () => {
    it('needs a name and an owner; type, segments and address follow its Add', () => {
        expect(spec.missing(spec.blank)).toEqual(['name', 'owner']);
        const values: Values = {
            ...spec.blank,
            name: 'wms-app-02',
            owner: 'it',
            type: 'esx',
            segments: ['srv'],
            address: '10.1.1.1',
        };
        const created = { ...spec.blank, ...Object.fromEntries(spec.create.columns.map((c) => [c, values[c]])) };
        expect(plan(spec, created, values).map((p) => p.request)).toEqual([
            'setHostType',
            'assignHostSegments',
            'setHostAddress',
        ]);
    });

    it('is pasted by names', () => {
        const [row] = pasteRows(
            spec,
            [['wms-app-02', 'Virtual machine', '', 'RHEL 9', 'ham-esx-01', '', '', 'HAM-SRV', '10.10.20.12', 'IT']],
            'name',
            names,
        );
        expect(row?.errors).toEqual({});
        expect(row?.draft).toMatchObject({
            kind: 'Virtual',
            operatingSystem: 'rhel9',
            runsOn: 'esx1',
            segments: ['srv'],
            owner: 'it',
        });
    });
});
