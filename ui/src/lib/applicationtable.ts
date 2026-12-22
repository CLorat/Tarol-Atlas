/**
 * The applications as a table (D-123, the owner's T-2): their columns and the commands that own them, on the shared rules
 * of `table/engine.ts`. The name by *Rename*, the release by *Change* (with the maker as noted and the description as the
 * view has them), the manufacturer by *Manufacturer*, hosts, frameworks and characteristics by their *Assign*, the owner by
 * *Change owner*. The technical system it is part of can't change (no command). A new row is *Add an application* once
 * name, system and owner are in; manufacturer, hosts, frameworks and characteristics follow as their own commands.
 */
import type { ApplicationDetails, ApplicationsRow } from './api';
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
    readonly makers: readonly Option[];
    readonly hosts: readonly Option[];
    readonly frameworks: readonly Option[];
    readonly characteristics: readonly Option[];
    readonly teams: readonly Option[];
    readonly activeSystems: readonly Option[];
    readonly activeMakers: readonly Option[];
    readonly activeHosts: readonly Option[];
    readonly activeFrameworks: readonly Option[];
    readonly activeCharacteristics: readonly Option[];
    readonly activeTeams: readonly Option[];
}

/** The table's columns, in order. */
export const columns: readonly ColumnSpec<Names>[] = [
    textColumn<Names>('name', 'field.Application.name', true, { width: '12rem' }),
    // no command moves an application to another system: fixed once added
    lookupColumn<Names>(
        'system',
        'field.Application.system',
        (n) => n.systems,
        (n) => n.activeSystems,
        true,
        {
            fixed: true,
            width: '10rem',
        },
    ),
    choiceColumn<Names>(
        'maker',
        'field.Application.maker',
        (n) => n.makers,
        (n) => n.activeMakers,
        false,
    ),
    textColumn<Names>('release', 'field.Application.release', false),
    multiColumn<Names>(
        'hosts',
        'field.Application.hosts',
        (n) => n.hosts,
        (n) => n.activeHosts,
    ),
    multiColumn<Names>(
        'frameworks',
        'field.Application.frameworks',
        (n) => n.frameworks,
        (n) => n.activeFrameworks,
    ),
    multiColumn<Names>(
        'characteristics',
        'field.Application.characteristics',
        (n) => n.characteristics,
        (n) => n.activeCharacteristics,
    ),
    choiceColumn<Names>(
        'owner',
        'table.column.owner',
        (n) => n.teams,
        (n) => n.activeTeams,
        true,
    ),
];

/** The applications table. */
export const spec: TableSpec<Names> = {
    columns,
    blank: {
        name: '',
        system: null,
        maker: null,
        release: null,
        hosts: [],
        frameworks: [],
        characteristics: [],
        owner: null,
        // not columns: Change sends them as the view has them
        vendor: null,
        description: null,
    },
    commands: [
        { request: 'renameApplication', columns: ['name'], body: (v) => pick(v, ['name']) },
        {
            request: 'changeApplication',
            columns: ['release'],
            body: (v) => pick(v, ['vendor', 'release', 'description']),
        },
        { request: 'setApplicationMaker', columns: ['maker'], body: (v) => pick(v, ['maker']) },
        { request: 'assignApplicationHosts', columns: ['hosts'], body: (v) => pick(v, ['hosts']) },
        { request: 'assignApplicationFrameworks', columns: ['frameworks'], body: (v) => pick(v, ['frameworks']) },
        {
            request: 'assignApplicationCharacteristics',
            columns: ['characteristics'],
            body: (v) => pick(v, ['characteristics']),
        },
        { request: 'changeApplicationOwner', columns: ['owner'], body: (v) => pick(v, ['owner']) },
    ],
    create: {
        request: 'addApplication',
        columns: ['name', 'system', 'release', 'owner'],
        body: (v) => pick(v, ['system', 'name', 'vendor', 'release', 'owner', 'description']),
    },
    aggregate: { id: 'application', view: 'applicationDetails', retire: 'retireApplication', route: '/applications' },
    ofView: (v) => valuesOfView(v as unknown as ApplicationDetails),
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
export function valuesOfRow(r: ApplicationsRow): Values {
    return {
        name: r.name,
        system: r.system,
        maker: r.maker,
        release: r.release,
        hosts: r.hosts,
        frameworks: r.frameworks,
        characteristics: r.characteristics,
        owner: r.owner,
        vendor: null,
        description: null,
    };
}

/** A view's values: what an edit starts from, with what *Change* sends besides the release. */
export function valuesOfView(v: ApplicationDetails): Values {
    return {
        name: v.name,
        system: v.system,
        maker: v.maker,
        release: v.release,
        hosts: v.hosts,
        frameworks: v.frameworks,
        characteristics: v.characteristics,
        owner: v.owner,
        vendor: v.vendor,
        description: v.description,
    };
}
