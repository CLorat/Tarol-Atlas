/**
 * The interfaces as a table (D-121, D-122): their columns and the commands that own them, on the shared rules of
 * `table/engine.ts`. A row is edited in the interface's own values, its two ends as one value each (a device, an
 * application, a data store or an external system, as the model's four fields per end allow exactly one): the name by
 * *Rename*, the ends by *Reconnect*, the owner by *Change owner*, everything else by *Change*. A new row is *Add an
 * interface* once name, ends, purpose, data and owner are in.
 */
import type { InterfaceDetails, InterfacesRow } from './api';
import {
    choiceCell,
    multiCell,
    multiText,
    nameOf,
    plainColumn,
    textCell,
    type ColumnSpec,
    type Option,
    type Parsed,
    type TableSpec,
    type Values,
} from './table/engine';

/** One end of an interface: a component in Atlas by its id, or an external system by its name. */
export interface End {
    readonly kind: 'device' | 'application' | 'dataStore' | 'external';
    readonly value: string;
}

/** What names in the cells are matched against. */
export interface Names {
    readonly components: readonly (Option & { readonly kind: Exclude<End['kind'], 'external'> })[];
    readonly categories: readonly Option[];
    readonly teams: readonly Option[];
    readonly roles: readonly Option[];
    readonly kinds: readonly Option[];
    readonly frequencies: readonly Option[];
    /** What a choice offers: only what is in use (the server refuses the others too). */
    readonly activeCategories: readonly Option[];
    readonly activeTeams: readonly Option[];
    readonly activeRoles: readonly Option[];
    /** The text an external end is written with (`External`). */
    readonly external: string;
}

/** An end from the model's four fields; `null` when none is set. */
export function endOf(
    device: string | null,
    application: string | null,
    dataStore: string | null,
    external: string | null,
): End | null {
    if (device) return { kind: 'device', value: device };
    if (application) return { kind: 'application', value: application };
    if (dataStore) return { kind: 'dataStore', value: dataStore };
    if (external) return { kind: 'external', value: external };
    return null;
}

/** The model's four fields of an end (`fromDevice`, …, `fromExternal`), exactly one set when there is an end. */
export function endFields(side: 'from' | 'to', end: End | null): Record<string, string | null> {
    const pick = (kind: End['kind']): string | null => (end?.kind === kind ? end.value : null);
    return {
        [`${side}Device`]: pick('device'),
        [`${side}Application`]: pick('application'),
        [`${side}DataStore`]: pick('dataStore'),
        [`${side}External`]: pick('external'),
    };
}

/** The prefix an external end is written with in a cell (`External: Customer portal`), so a copied cell pastes back. */
export const externalPrefix = /^external\s*:\s*/i;

const fold = (s: string): string => s.trim().toLocaleLowerCase();

/** An end by a component's name, or as `External: …`. */
export function parseEnd(text: string, names: Names): Parsed {
    const t = text.trim();
    if (!t) return { ok: false, code: 'table.required' };
    if (externalPrefix.test(t)) {
        const external = t.replace(externalPrefix, '').trim();
        return external
            ? { ok: true, value: { kind: 'external', value: external } satisfies End }
            : { ok: false, code: 'table.required' };
    }
    const found = names.components.filter((c) => fold(c.name) === fold(t));
    if (found.length === 1 && found[0])
        return { ok: true, value: { kind: found[0].kind, value: found[0].id } satisfies End };
    return { ok: false, code: found.length > 1 ? 'table.ambiguous' : 'table.noComponent' };
}

function endText(end: unknown, names: Names): string {
    const e = end as End | null;
    if (!e) return '';
    if (e.kind === 'external') return `${names.external}: ${e.value}`;
    return nameOf(names.components, e.value);
}

const text = (
    key: string,
    label: string,
    required: boolean,
    extra: Partial<ColumnSpec<Names>> = {},
): ColumnSpec<Names> => ({
    key,
    label,
    editor: 'text',
    text: (v) => {
        const value = v[key];
        return typeof value === 'string' ? value : '';
    },
    parse: textCell(required),
    ...extra,
});

const choice = (
    key: string,
    label: string,
    all: (n: Names) => readonly Option[],
    offered: (n: Names) => readonly Option[],
    required: boolean,
): ColumnSpec<Names> => ({
    key,
    label,
    editor: 'choice',
    empty: !required,
    options: offered,
    text: (v, n) => nameOf(all(n), v[key]),
    parse: (t, n) => choiceCell(required, all(n), t),
});

const end = (key: 'from' | 'to', label: string): ColumnSpec<Names> => ({
    key,
    label,
    editor: 'lookup',
    width: '10rem',
    options: (n) => n.components,
    text: (v, n) => endText(v[key], n),
    parse: parseEnd,
});

/** The table's columns, in order. */
export const columns: readonly ColumnSpec<Names>[] = [
    text('name', 'table.column.name', true, { width: '10rem' }),
    choice(
        'kind',
        'table.column.kind',
        (n) => n.kinds,
        (n) => n.kinds,
        true,
    ),
    end('from', 'table.column.from'),
    end('to', 'table.column.to'),
    text('protocol', 'table.column.protocol', false),
    text('ports', 'table.column.ports', false),
    text('purpose', 'table.column.purpose', true, { width: '16rem', wrap: true }),
    {
        key: 'data',
        label: 'table.column.data',
        editor: 'multi',
        wrap: true,
        options: (n) => n.activeCategories,
        text: (v, n) => multiText(n.categories, v['data']),
        parse: (t, n) => multiCell(n.categories, t),
    },
    choice(
        'performedBy',
        'table.column.performedBy',
        (n) => n.teams,
        (n) => n.activeTeams,
        false,
    ),
    choice(
        'performedByRole',
        'table.column.performedByRole',
        (n) => n.roles,
        (n) => n.activeRoles,
        false,
    ),
    choice(
        'frequency',
        'table.column.frequency',
        (n) => n.frequencies,
        (n) => n.frequencies,
        false,
    ),
    choice(
        'owner',
        'table.column.owner',
        (n) => n.teams,
        (n) => n.activeTeams,
        true,
    ),
];

const pick = (values: Values, keys: readonly string[]): Record<string, unknown> =>
    Object.fromEntries(keys.map((k) => [k, values[k]]));

const changeColumns = ['kind', 'protocol', 'ports', 'purpose', 'data', 'performedBy', 'performedByRole', 'frequency'];

/** The interfaces table. */
export const spec: TableSpec<Names> = {
    columns,
    blank: {
        name: '',
        kind: 'Automatic',
        from: null,
        to: null,
        protocol: null,
        ports: null,
        purpose: '',
        data: [],
        performedBy: null,
        performedByRole: null,
        frequency: null,
        owner: null,
    },
    commands: [
        { request: 'renameInterface', columns: ['name'], body: (v) => pick(v, ['name']) },
        { request: 'changeInterface', columns: changeColumns, body: (v) => pick(v, changeColumns) },
        // Reconnect sends both ends as the model's four fields each, the unchanged end as it is
        {
            request: 'reconnectInterface',
            columns: ['from', 'to'],
            body: (v) => ({ ...endFields('from', v['from'] as End | null), ...endFields('to', v['to'] as End | null) }),
        },
        { request: 'changeInterfaceOwner', columns: ['owner'], body: (v) => pick(v, ['owner']) },
    ],
    create: {
        request: 'addInterface',
        columns: columns.map((c) => c.key),
        body: (v) => ({
            ...pick(v, ['name', 'kind', 'protocol', 'ports', 'purpose', 'data', 'performedBy', 'performedByRole']),
            ...endFields('from', v['from'] as End | null),
            ...endFields('to', v['to'] as End | null),
            frequency: v['frequency'],
            owner: v['owner'],
        }),
    },
    aggregate: { id: 'interface', view: 'interfaceDetails', retire: 'retireInterface', route: '/interfaces' },
    ofView: (v) => valuesOfView(v as unknown as InterfaceDetails),
    missing: (v) => {
        const out: string[] = [];
        if (!(v['name'] as string).trim()) out.push('name');
        if (!v['from']) out.push('from');
        if (!v['to']) out.push('to');
        if (!(v['purpose'] as string).trim()) out.push('purpose');
        if ((v['data'] as readonly string[]).length === 0) out.push('data');
        if (!v['owner']) out.push('owner');
        return out;
    },
    columnOf: (path) => {
        const field = path.replace(/\[.*$/, '');
        if (/^from(Device|Application|DataStore|External)$/.test(field)) return 'from';
        if (/^to(Device|Application|DataStore|External)$/.test(field)) return 'to';
        return plainColumn(spec, path);
    },
};

/** A list row's values. */
export function valuesOfRow(r: InterfacesRow): Values {
    return {
        name: r.name,
        kind: r.kind,
        from: endOf(r.fromDevice, r.fromApplication, r.fromDataStore, r.fromExternal),
        to: endOf(r.toDevice, r.toApplication, r.toDataStore, r.toExternal),
        protocol: r.protocol,
        ports: r.ports,
        purpose: r.purpose,
        data: r.data,
        performedBy: r.performedBy,
        performedByRole: r.performedByRole,
        frequency: r.frequency,
        owner: r.owner,
    };
}

/** A view's values: what an edit starts from (fresher than the list, and with its version). */
export function valuesOfView(v: InterfaceDetails): Values {
    return valuesOfRow({ ...v, dataCategoriesInterfacesWhere: true });
}
