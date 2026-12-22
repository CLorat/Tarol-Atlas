import { describe, expect, it } from 'vitest';
import type { InterfacesRow } from './api';
import { spec, valuesOfRow, type Names } from './interfacetable';
import { changed, parseTsv, pasteRows, place, plan, type Values } from './table/engine';

const names: Names = {
    components: [
        { id: 'tms', name: 'TMS core', kind: 'application' },
        { id: 'db', name: 'TMS database', kind: 'dataStore' },
        { id: 'scale', name: 'Pallet scale', kind: 'device' },
        { id: 'twin1', name: 'Twin', kind: 'device' },
        { id: 'twin2', name: 'Twin', kind: 'application' },
    ],
    categories: [
        { id: 'orders', name: 'Orders and tours' },
        { id: 'weights', name: 'Weights' },
    ],
    teams: [
        { id: 'it', name: 'IT' },
        { id: 'wh', name: 'Warehousing' },
    ],
    roles: [{ id: 'dispatcher', name: 'Dispatcher' }],
    kinds: [
        { id: 'Automatic', name: 'Automatic' },
        { id: 'Email', name: 'E-mail' },
    ],
    frequencies: [{ id: 'Daily', name: 'Daily' }],
    activeCategories: [],
    activeTeams: [],
    activeRoles: [],
    external: 'External',
};

const base: Values = {
    ...spec.blank,
    name: 'TMS core to its database',
    from: { kind: 'application', value: 'tms' },
    to: { kind: 'dataStore', value: 'db' },
    protocol: 'PostgreSQL',
    ports: '5432/tcp',
    purpose: 'Orders',
    data: ['orders'],
    owner: 'it',
};
const column = (key: string) => spec.columns.find((c) => c.key === key) ?? spec.columns[0]!;
const parse = (key: string, text: string) => column(key).parse(text, names);
const text = (key: string, values: Values) => column(key).text(values, names);

describe('the commands a changed cell sends', () => {
    it('sends Change with the row’s other values as they are, so a cell is one event', () => {
        expect(plan(spec, base, { ports: '5433/tcp' }).map(({ request, body }) => ({ request, body }))).toEqual([
            {
                request: 'changeInterface',
                body: {
                    kind: 'Automatic',
                    protocol: 'PostgreSQL',
                    ports: '5433/tcp',
                    purpose: 'Orders',
                    data: ['orders'],
                    performedBy: null,
                    performedByRole: null,
                    frequency: null,
                },
            },
        ]);
    });

    it('renames by Rename and hands over by Change owner, each its own command', () => {
        expect(plan(spec, base, { name: 'TMS to DB', owner: 'wh' }).map((p) => p.request)).toEqual([
            'renameInterface',
            'changeInterfaceOwner',
        ]);
    });

    it('sends nothing for a cell set to what it was, also data in another order', () => {
        expect(
            plan(spec, { ...base, data: ['orders', 'weights'] }, { data: ['weights', 'orders'], ports: '5432/tcp' }),
        ).toEqual([]);
        expect(changed(spec, base, { name: base['name'] })).toEqual([]);
    });

    it('sends a draft of several cells as one Change (a manual interface with its performer and frequency)', () => {
        const [only] = plan(spec, base, { kind: 'Email', performedBy: 'wh', frequency: 'Daily' });
        expect(only?.body).toMatchObject({ kind: 'Email', performedBy: 'wh', frequency: 'Daily' });
    });

    it('reconnects by Reconnect with both ends, each in exactly one of its four fields', () => {
        expect(
            plan(spec, base, { from: { kind: 'device', value: 'scale' } }).map(({ request, body }) => ({
                request,
                body,
            })),
        ).toEqual([
            {
                request: 'reconnectInterface',
                body: {
                    fromDevice: 'scale',
                    fromApplication: null,
                    fromDataStore: null,
                    fromExternal: null,
                    toDevice: null,
                    toApplication: null,
                    toDataStore: 'db',
                    toExternal: null,
                },
            },
        ]);
        expect(plan(spec, base, { to: { kind: 'dataStore', value: 'db' } })).toEqual([]);
    });
});

describe('a new row', () => {
    it('is sent once its required cells are filled', () => {
        expect(spec.missing(spec.blank)).toEqual(['name', 'from', 'to', 'purpose', 'data', 'owner']);
        expect(spec.missing(base)).toEqual([]);
    });

    it('is sent as Add an interface with each end in exactly one of its four fields', () => {
        const body = spec.create.body({ ...base, to: { kind: 'external', value: 'Customer portal' } });
        expect(body).toMatchObject({
            fromDevice: null,
            fromApplication: 'tms',
            fromDataStore: null,
            fromExternal: null,
            toDataStore: null,
            toExternal: 'Customer portal',
            owner: 'it',
        });
    });
});

describe('where a refusal shows', () => {
    const errorFields = { addInterface: { 'Interface.InterfaceNameTaken': 'name' } };

    it('puts a field error at its column, an end’s four fields at one', () => {
        expect(
            place(spec, { kind: 'invalid', errors: { performedBy: ['Interface.NoPerformer'] } }, 'changeInterface', {}),
        ).toEqual({
            cells: { performedBy: 'Interface.NoPerformer' },
        });
        expect(spec.columnOf('fromDevice')).toBe('from');
        expect(spec.columnOf('toExternal')).toBe('to');
        expect(spec.columnOf('data[1]')).toBe('data');
    });

    it('puts a coded refusal at the input the model maps it to, else on the row', () => {
        expect(
            place(spec, { kind: 'error', code: 'Interface.InterfaceNameTaken' }, 'addInterface', errorFields),
        ).toEqual({
            cells: { name: 'Interface.InterfaceNameTaken' },
        });
        expect(place(spec, { kind: 'error', code: 'Stream.VersionConflict' }, 'changeInterface', errorFields)).toEqual({
            cells: {},
            row: 'Stream.VersionConflict',
        });
    });
});

describe('pasting', () => {
    it('reads a spreadsheet’s range: tabs, line breaks, quoted cells', () => {
        expect(parseTsv('a\tb\r\nc\t"d\te\n""f"""\n')).toEqual([
            ['a', 'b'],
            ['c', 'd\te\n"f"'],
        ]);
        expect(parseTsv('one')).toEqual([['one']]);
        expect(parseTsv('a\t\n')).toEqual([['a', '']]);
    });

    it('matches names, kinds by their text, data by ;, and an end as a component or External: …', () => {
        expect(parse('kind', 'e-mail')).toEqual({ ok: true, value: 'Email' });
        expect(parse('data', 'Weights; orders and tours')).toEqual({ ok: true, value: ['weights', 'orders'] });
        expect(parse('from', 'pallet scale')).toEqual({ ok: true, value: { kind: 'device', value: 'scale' } });
        expect(parse('to', 'External: Customer portal')).toEqual({
            ok: true,
            value: { kind: 'external', value: 'Customer portal' },
        });
        expect(parse('protocol', '  ')).toEqual({ ok: true, value: null });
    });

    it('refuses a name that matches nothing or several, and an empty required cell', () => {
        expect(parse('from', 'Customer portal')).toEqual({ ok: false, code: 'table.noComponent' });
        expect(parse('to', 'Twin')).toEqual({ ok: false, code: 'table.ambiguous' });
        expect(parse('owner', 'Sales')).toEqual({ ok: false, code: 'table.unknown' });
        expect(parse('name', '')).toEqual({ ok: false, code: 'table.required' });
    });

    it('lays pasted cells onto the columns from the cell pasted into', () => {
        const [row] = pasteRows(spec, [['HTTPS', '443/tcp', 'Tours', 'Nope']], 'protocol', names);
        expect(row?.draft).toEqual({ protocol: 'HTTPS', ports: '443/tcp', purpose: 'Tours' });
        expect(row?.errors).toEqual({ data: 'table.unknown' });
    });

    it('shows a cell as it pastes back', () => {
        const values: Values = { ...base, to: { kind: 'external', value: 'Portal' } };
        for (const key of ['kind', 'from', 'to', 'data', 'owner', 'ports']) {
            expect(parse(key, text(key, values))).toEqual({ ok: true, value: values[key] });
        }
    });
});

describe('a list row', () => {
    it('gives its ends as one value each', () => {
        const row = {
            id: '1',
            name: 'Scale to WMS',
            kind: 'Automatic',
            fromDevice: 'scale',
            fromApplication: null,
            fromDataStore: null,
            fromExternal: null,
            toDevice: null,
            toApplication: null,
            toDataStore: null,
            toExternal: 'WMS cloud',
            protocol: 'HTTPS',
            ports: null,
            purpose: 'Weights',
            data: ['weights'],
            performedBy: null,
            performedByRole: null,
            frequency: null,
            owner: 'wh',
            state: 'Active',
            dataCategoriesInterfacesWhere: true,
        } satisfies InterfacesRow;
        expect(valuesOfRow(row)).toMatchObject({
            from: { kind: 'device', value: 'scale' },
            to: { kind: 'external', value: 'WMS cloud' },
        });
    });
});
