/**
 * The hosts as a table (D-127, the owner: "do hosts and devices as tables too"): their columns and the commands that own
 * them, on the shared rules of `table/engine.ts`. The name by *Rename*; the type by *Set the type*; the operating system by
 * *Change* (with the description as the view has it); runs on, where and provider together by *Move* (with the region as
 * the view has it), so the model's rules per kind decide (a virtual machine runs on a host, a cloud instance stands nowhere);
 * segments, IP address and owner by their own commands. The kind can't change (no command). A new row is *Add a host* once
 * name, kind and owner are in; type, segments and IP address follow as their own commands.
 */
import type { HostDetails, HostTableRow } from './api';
import {
    choiceColumn,
    lookupColumn,
    multiColumn,
    pick,
    plainColumn,
    textColumn,
    type ColumnSpec,
    type Option,
    type TableSpec,
    type Values,
} from './table/engine';

/** What names in the cells are matched against: all of each list, and what is in use (what a choice offers). */
export interface Names {
    readonly kinds: readonly Option[];
    readonly types: readonly Option[];
    readonly systems: readonly Option[];
    readonly hosts: readonly Option[];
    readonly spaces: readonly Option[];
    readonly vendors: readonly Option[];
    readonly segments: readonly Option[];
    readonly teams: readonly Option[];
    readonly activeTypes: readonly Option[];
    readonly activeSystems: readonly Option[];
    readonly activeHosts: readonly Option[];
    readonly activeSpaces: readonly Option[];
    readonly activeVendors: readonly Option[];
    readonly activeSegments: readonly Option[];
    readonly activeTeams: readonly Option[];
}

/** The table's columns, in order. */
export const columns: readonly ColumnSpec<Names>[] = [
    textColumn<Names>('name', 'field.Host.name', true, { width: '10rem' }),
    // no command changes a host's kind: fixed once added
    choiceColumn<Names>(
        'kind',
        'field.Host.kind',
        (n) => n.kinds,
        (n) => n.kinds,
        true,
        { fixed: true },
    ),
    // a type of another kind is refused at the cell (HostTypeBehaviour); once set it can't be emptied (the input is required)
    choiceColumn<Names>(
        'type',
        'field.Host.type',
        (n) => n.types,
        (n) => n.activeTypes,
        false,
    ),
    lookupColumn<Names>(
        'operatingSystem',
        'field.Host.operatingSystem',
        (n) => n.systems,
        (n) => n.activeSystems,
        false,
    ),
    lookupColumn<Names>(
        'runsOn',
        'field.Host.runsOn',
        (n) => n.hosts,
        (n) => n.activeHosts,
        false,
    ),
    lookupColumn<Names>(
        'space',
        'field.Host.space',
        (n) => n.spaces,
        (n) => n.activeSpaces,
        false,
    ),
    lookupColumn<Names>(
        'provider',
        'field.Host.provider',
        (n) => n.vendors,
        (n) => n.activeVendors,
        false,
    ),
    multiColumn<Names>(
        'segments',
        'field.Host.segments',
        (n) => n.segments,
        (n) => n.activeSegments,
    ),
    textColumn<Names>('address', 'field.Host.address', false),
    choiceColumn<Names>(
        'owner',
        'table.column.owner',
        (n) => n.teams,
        (n) => n.activeTeams,
        true,
    ),
];

const move = ['runsOn', 'space', 'provider'];

/** The hosts table. */
export const spec: TableSpec<Names> = {
    columns,
    blank: {
        name: '',
        kind: 'Physical',
        type: null,
        operatingSystem: null,
        runsOn: null,
        space: null,
        provider: null,
        segments: [],
        address: null,
        owner: null,
        // not columns: Change and Move send them as the view has them
        description: null,
        region: null,
    },
    commands: [
        { request: 'renameHost', columns: ['name'], body: (v) => pick(v, ['name']) },
        { request: 'setHostType', columns: ['type'], body: (v) => pick(v, ['type']) },
        {
            request: 'changeHost',
            columns: ['operatingSystem'],
            body: (v) => pick(v, ['operatingSystem', 'description']),
        },
        { request: 'moveHost', columns: move, body: (v) => pick(v, [...move, 'region']) },
        { request: 'assignHostSegments', columns: ['segments'], body: (v) => pick(v, ['segments']) },
        { request: 'setHostAddress', columns: ['address'], body: (v) => pick(v, ['address']) },
        { request: 'changeHostOwner', columns: ['owner'], body: (v) => pick(v, ['owner']) },
    ],
    create: {
        request: 'addHost',
        columns: ['name', 'kind', 'operatingSystem', 'runsOn', 'space', 'provider', 'owner'],
        body: (v) =>
            pick(v, [
                'name',
                'kind',
                'operatingSystem',
                'runsOn',
                'space',
                'provider',
                'region',
                'owner',
                'description',
            ]),
    },
    aggregate: { id: 'host', view: 'hostDetails', retire: 'retireHost', route: '/hosts' },
    ofView: (v) => valuesOfView(v as unknown as HostDetails),
    missing: (v) => {
        const out: string[] = [];
        if (!(v['name'] as string).trim()) out.push('name');
        if (!v['owner']) out.push('owner');
        return out;
    },
    columnOf: (path) => plainColumn(spec, path),
};

/** A list row's values (the description and the region come from the view when an edit starts). */
export function valuesOfRow(r: HostTableRow): Values {
    return {
        name: r.name,
        kind: r.kind,
        type: r.type,
        operatingSystem: r.operatingSystem,
        runsOn: r.runsOn,
        space: r.space,
        provider: r.provider,
        segments: r.segments,
        address: r.address,
        owner: r.owner,
        description: null,
        region: null,
    };
}

/** A view's values: what an edit starts from, with what *Change* and *Move* send besides the cells. */
export function valuesOfView(v: HostDetails): Values {
    return { ...valuesOfRow(v), description: v.description, region: v.region };
}
