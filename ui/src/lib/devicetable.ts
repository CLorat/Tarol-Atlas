/**
 * The devices as a table (D-126, the owner: "do hosts and devices as tables too"): their columns and the commands that own
 * them, on the shared rules of `table/engine.ts`. The name by *Rename*; kind, model and where it is together by *Change*
 * (with the maker as noted and the description as the view has them); the manufacturer by *Manufacturer*; the segments by
 * *Segments*; the owner by *Change owner*. The technical system it is part of can't change (no command). A new row is *Add
 * a device* once name, system, kind and owner are in; manufacturer and segments follow as their own commands.
 */
import type { DeviceDetails, DevicesRow } from './api';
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
    readonly systems: readonly Option[];
    readonly kinds: readonly Option[];
    readonly makers: readonly Option[];
    readonly spaces: readonly Option[];
    readonly segments: readonly Option[];
    readonly teams: readonly Option[];
    readonly activeSystems: readonly Option[];
    readonly activeMakers: readonly Option[];
    readonly activeSpaces: readonly Option[];
    readonly activeSegments: readonly Option[];
    readonly activeTeams: readonly Option[];
}

/** The table's columns, in order. */
export const columns: readonly ColumnSpec<Names>[] = [
    textColumn<Names>('name', 'field.Device.name', true, { width: '12rem' }),
    // no command moves a device to another system: fixed once added
    lookupColumn<Names>(
        'system',
        'field.Device.system',
        (n) => n.systems,
        (n) => n.activeSystems,
        true,
        {
            fixed: true,
            width: '10rem',
        },
    ),
    choiceColumn<Names>(
        'kind',
        'field.Device.kind',
        (n) => n.kinds,
        (n) => n.kinds,
        true,
    ),
    choiceColumn<Names>(
        'maker',
        'field.Device.maker',
        (n) => n.makers,
        (n) => n.activeMakers,
        false,
    ),
    textColumn<Names>('model', 'field.Device.model', false),
    lookupColumn<Names>(
        'space',
        'field.Device.space',
        (n) => n.spaces,
        (n) => n.activeSpaces,
        false,
        { width: '10rem' },
    ),
    multiColumn<Names>(
        'segments',
        'field.Device.segments',
        (n) => n.segments,
        (n) => n.activeSegments,
    ),
    choiceColumn<Names>(
        'owner',
        'table.column.owner',
        (n) => n.teams,
        (n) => n.activeTeams,
        true,
    ),
];

const change = ['kind', 'model', 'space'];

/** The devices table. */
export const spec: TableSpec<Names> = {
    columns,
    blank: {
        name: '',
        system: null,
        kind: 'Sensor',
        maker: null,
        model: null,
        space: null,
        segments: [],
        owner: null,
        // not columns: Change sends them as the view has them
        vendor: null,
        description: null,
    },
    commands: [
        { request: 'renameDevice', columns: ['name'], body: (v) => pick(v, ['name']) },
        { request: 'changeDevice', columns: change, body: (v) => pick(v, [...change, 'vendor', 'description']) },
        { request: 'setDeviceMaker', columns: ['maker'], body: (v) => pick(v, ['maker']) },
        { request: 'assignDeviceSegments', columns: ['segments'], body: (v) => pick(v, ['segments']) },
        { request: 'changeDeviceOwner', columns: ['owner'], body: (v) => pick(v, ['owner']) },
    ],
    create: {
        request: 'addDevice',
        columns: ['name', 'system', 'kind', 'model', 'space', 'owner'],
        body: (v) => pick(v, ['system', 'name', 'kind', 'vendor', 'model', 'space', 'owner', 'description']),
    },
    aggregate: { id: 'device', view: 'deviceDetails', retire: 'retireDevice', route: '/devices' },
    ofView: (v) => valuesOfView(v as unknown as DeviceDetails),
    missing: (v) => {
        const out: string[] = [];
        if (!(v['name'] as string).trim()) out.push('name');
        if (!v['system']) out.push('system');
        if (!v['owner']) out.push('owner');
        return out;
    },
    columnOf: (path) => plainColumn(spec, path),
};

/** A list row's values (the maker as noted and the description come from the view when an edit starts). */
export function valuesOfRow(r: DevicesRow): Values {
    return {
        name: r.name,
        system: r.system,
        kind: r.kind,
        maker: r.maker,
        model: r.model,
        space: r.space,
        segments: r.segments,
        owner: r.owner,
        vendor: null,
        description: null,
    };
}

/** A view's values: what an edit starts from, with what *Change* sends besides kind, model and where. */
export function valuesOfView(v: DeviceDetails): Values {
    return { ...valuesOfRow({ ...v, makersDevicesWhere: true }), vendor: v.vendor, description: v.description };
}
