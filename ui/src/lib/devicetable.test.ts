import { describe, expect, it } from 'vitest';
import { spec, type Names } from './devicetable';
import { pasteRows, plan, type Values } from './table/engine';

const names: Names = {
    systems: [{ id: 'mon', name: 'Temperature monitoring' }],
    kinds: [
        { id: 'Sensor', name: 'Sensor' },
        { id: 'Scale', name: 'Scale' },
    ],
    makers: [{ id: 'testo', name: 'Testo' }],
    spaces: [{ id: 'cold1', name: 'Cold store 1' }],
    segments: [{ id: 'ot', name: 'HAM-OT' }],
    teams: [{ id: 'wh', name: 'Warehousing' }],
    activeSystems: [],
    activeMakers: [],
    activeSpaces: [],
    activeSegments: [],
    activeTeams: [],
};
const base: Values = {
    ...spec.blank,
    name: 'Cold store 1 sensor 1',
    system: 'mon',
    model: 'T-1',
    owner: 'wh',
    vendor: 'Noted',
    description: 'Measures the cold store.',
};

describe('the commands a changed device cell sends', () => {
    it('sends Change with kind, model and where, and the maker as noted and description as they are', () => {
        expect(plan(spec, base, { space: 'cold1' }).map((p) => [p.request, p.body])).toEqual([
            [
                'changeDevice',
                {
                    kind: 'Sensor',
                    model: 'T-1',
                    space: 'cold1',
                    vendor: 'Noted',
                    description: 'Measures the cold store.',
                },
            ],
        ]);
    });

    it('sets the manufacturer and the segments by their own commands, and keeps the system', () => {
        expect(plan(spec, base, { maker: 'testo', segments: ['ot'], system: 'other' }).map((p) => p.request)).toEqual([
            'setDeviceMaker',
            'assignDeviceSegments',
        ]);
    });
});

describe('a new device', () => {
    it('needs a name, a system and an owner; manufacturer and segments follow its Add', () => {
        expect(spec.missing(spec.blank)).toEqual(['name', 'system', 'owner']);
        const values: Values = {
            ...spec.blank,
            name: 'Scale 2',
            system: 'mon',
            kind: 'Scale',
            owner: 'wh',
            maker: 'testo',
            segments: ['ot'],
        };
        const created = { ...spec.blank, ...Object.fromEntries(spec.create.columns.map((c) => [c, values[c]])) };
        expect(plan(spec, created, values).map((p) => p.request)).toEqual(['setDeviceMaker', 'assignDeviceSegments']);
    });

    it('is pasted by names', () => {
        const [row] = pasteRows(
            spec,
            [['Scale 2', 'Temperature monitoring', 'Scale', 'Testo', 'X1', 'Cold store 1', 'HAM-OT', 'Warehousing']],
            'name',
            names,
        );
        expect(row?.errors).toEqual({});
        expect(row?.draft).toMatchObject({
            system: 'mon',
            kind: 'Scale',
            maker: 'testo',
            space: 'cold1',
            segments: ['ot'],
            owner: 'wh',
        });
    });
});
