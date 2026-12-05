// The lists: columns, filters and default sort over the derived rows (landscape.ts) and the links as the server lists them.
import type { Translate } from '@clorat/tarol-design';
import {
    componentRows,
    majorRows,
    storeRows,
    systemRows,
    type ComponentRow,
    type Protection,
    type MajorRow,
    type Neighbour,
    type Snapshot,
    type StoreRow,
    type Support,
    type SystemRow,
} from './landscape';
import type { LinksRow, ProtectionNeed } from './api';
import type { TableColumn, TableFilter, Tone } from './table';

/** A list screen: its rows from the snapshot and how they are shown. */
export interface ListDefinition<T> {
    readonly key: string;
    readonly title: string;
    readonly rows: (s: Snapshot) => T[];
    readonly columns: readonly TableColumn<T>[];
    readonly filters: readonly TableFilter<T>[];
    readonly sort: string;
    readonly rowKey: (row: T) => string;
}

type Dimension = 'confidentiality' | 'integrity' | 'availability';
const needRank: Record<ProtectionNeed, number> = { Normal: 1, High: 2, VeryHigh: 3 };
const needTone: Record<ProtectionNeed, Tone | undefined> = { Normal: undefined, High: 'warn', VeryHigh: 'bad' };
const lifecycle = ['Planned', 'Live', 'Retiring', 'Retired'] as const;
const supportOrder: readonly Support[] = ['ended', 'ending', 'unknown', 'supported'];
const supportTone: Record<Support, Tone> = { ended: 'bad', ending: 'warn', unknown: 'muted', supported: 'ok' };
const list = (values: readonly string[]): string => values.join(', ');

/** A link with the system of its source, for the link to the system's page. */
export interface LinkRow extends LinksRow {
    readonly sourceSystemId: string;
}

/** The lists. */
export interface Lists {
    readonly systems: ListDefinition<SystemRow>;
    readonly components: ListDefinition<ComponentRow>;
    readonly majors: ListDefinition<MajorRow>;
    readonly stores: ListDefinition<StoreRow>;
    readonly links: ListDefinition<LinkRow>;
}

/** The links: the names of both ends are the list's copied columns (sourceSystem, sourceName, …: Tarol-Language D-34). */
export function linkRows(s: Snapshot): LinkRow[] {
    const systemOf = new Map(s.components.map((c) => [c.id, c.system]));
    return s.links.map((l) => ({ ...l, sourceSystemId: systemOf.get(l.source) ?? '' }));
}

/** The lists with the app's texts; `today` (ISO date) decides a major's support. */
export function definitions(t: Translate, today: string): Lists {
    const neighbours = (ns: readonly Neighbour[]): string =>
        list(ns.map((n) => `${n.label} (${t(`enum.LinkKind.${n.kind}`)})`));
    const need = (n: string): string => t(`enum.ProtectionNeed.${n}`);
    // a protection need as a column (sorted highest first, high and very high marked) and as a filter
    const needColumn = <R>(key: string, header: string, get: (r: R) => ProtectionNeed): TableColumn<R> => ({
        key,
        header,
        text: (r) => need(get(r)),
        sortBy: (r) => needRank[get(r)],
        sortFirst: 'descending',
        tone: (r) => needTone[get(r)],
    });
    const needFilter = <R>(key: string, label: string, get: (r: R) => ProtectionNeed): TableFilter<R> => ({
        key,
        label,
        values: (r) => [get(r)],
        textOf: need,
    });
    const kind = (k: string): string => t(`enum.ComponentKind.${k}`);
    // a component's need: the effective value, marked when its own assessment set it (D-9, D-10)
    interface Protected {
        readonly protection: Protection;
    }
    const protectedNeed = <R extends Protected>(key: Dimension): TableColumn<R> => ({
        key,
        header: t(`col.${key}`),
        text: (r) =>
            r.protection[key].local
                ? t('need.local', { need: need(r.protection[key].need) })
                : need(r.protection[key].need),
        sortBy: (r) => needRank[r.protection[key].need],
        sortFirst: 'descending',
        tone: (r) => needTone[r.protection[key].need],
    });
    const isAssessed = (r: Protected): boolean =>
        [r.protection.confidentiality, r.protection.integrity, r.protection.availability].some((n) => n.local);
    const protectionColumns = <R extends Protected>(): TableColumn<R>[] => [
        protectedNeed<R>('confidentiality'),
        protectedNeed<R>('integrity'),
        protectedNeed<R>('availability'),
        {
            key: 'served',
            header: t('col.servedSystems'),
            text: (r) => list(r.protection.servedSystems),
            wrap: true,
            sortBy: (r) => r.protection.servedSystems.length,
            sortFirst: 'descending',
        },
        { key: 'reason', header: t('col.assessment'), text: (r) => r.protection.reason ?? '', wrap: true },
    ];
    const protectionFilters = <R extends Protected>(): TableFilter<R>[] => [
        ...(['confidentiality', 'integrity', 'availability'] as const).map((d) =>
            needFilter<R>(d, t(`col.${d}`), (r) => r.protection[d].need),
        ),
        {
            key: 'assessment',
            label: t('col.assessment'),
            values: (r) => [isAssessed(r) ? 'local' : 'inherited'],
            textOf: (v) => t(`assessment.${v}`),
        },
        { key: 'served', label: t('col.servedSystems'), values: (r) => r.protection.servedSystems },
    ];

    const systems: ListDefinition<SystemRow> = {
        key: 'systems',
        title: t('list.systems'),
        rows: systemRows,
        sort: 'name',
        rowKey: (r) => r.id,
        columns: [
            {
                key: 'name',
                header: t('col.name'),
                text: (r) => r.name,
                sortBy: (r) => r.name,
                href: (r) => `#/systems/${r.id}`,
            },
            { key: 'owner', header: t('col.owner'), text: (r) => r.owner, sortBy: (r) => r.owner },
            needColumn<SystemRow>('confidentiality', t('col.confidentiality'), (r) => r.confidentiality),
            needColumn<SystemRow>('integrity', t('col.integrity'), (r) => r.integrity),
            needColumn<SystemRow>('availability', t('col.availability'), (r) => r.availability),
            {
                key: 'state',
                header: t('col.lifecycle'),
                text: (r) => t(`state.SoftwareSystem.${r.state}`),
                sortBy: (r) => String(lifecycle.indexOf(r.state)),
                tone: (r) => (r.state === 'Retired' ? 'muted' : r.state === 'Retiring' ? 'warn' : undefined),
            },
            {
                key: 'components',
                header: t('col.components'),
                text: (r) => String(r.components),
                sortBy: (r) => r.components,
                sortFirst: 'descending',
                align: 'end',
            },
            { key: 'frameworks', header: t('col.frameworks'), text: (r) => list(r.frameworks), wrap: true },
        ],
        filters: [
            needFilter<SystemRow>('confidentiality', t('col.confidentiality'), (r) => r.confidentiality),
            needFilter<SystemRow>('integrity', t('col.integrity'), (r) => r.integrity),
            needFilter<SystemRow>('availability', t('col.availability'), (r) => r.availability),
            {
                key: 'state',
                label: t('col.lifecycle'),
                values: (r) => [r.state],
                textOf: (v) => t(`state.SoftwareSystem.${v}`),
            },
            { key: 'owner', label: t('col.owner'), values: (r) => (r.owner ? [r.owner] : []) },
            { key: 'framework', label: t('col.frameworks'), values: (r) => r.frameworks },
        ],
    };

    const components: ListDefinition<ComponentRow> = {
        key: 'components',
        title: t('list.components'),
        rows: componentRows,
        sort: 'system',
        rowKey: (r) => r.id,
        columns: [
            {
                key: 'system',
                header: t('col.system'),
                text: (r) => r.system,
                sortBy: (r) => `${r.system}/${r.name}`,
                href: (r) => `#/systems/${r.systemId}`,
            },
            { key: 'name', header: t('col.name'), text: (r) => r.name, sortBy: (r) => r.name },
            { key: 'kind', header: t('col.kind'), text: (r) => kind(r.kind), sortBy: (r) => kind(r.kind) },
            {
                key: 'state',
                header: t('col.state'),
                text: (r) => t(`state.Component.${r.state}`),
                sortBy: (r) => r.state,
                tone: (r) => (r.state === 'Decommissioned' ? 'muted' : undefined),
            },
            // the systems it serves and its assessment's reason: on the component's detail (step 4), the list stays readable
            ...protectionColumns<ComponentRow>().slice(0, 3),
            { key: 'frameworks', header: t('col.frameworks'), text: (r) => list(r.frameworks), wrap: true },
            {
                key: 'needs',
                header: t('col.needs'),
                text: (r) => neighbours(r.needs),
                wrap: true,
                sortBy: (r) => r.needs.length,
                sortFirst: 'descending',
            },
            {
                key: 'neededBy',
                header: t('col.neededBy'),
                text: (r) => neighbours(r.neededBy),
                wrap: true,
                sortBy: (r) => r.neededBy.length,
                sortFirst: 'descending',
            },
        ],
        filters: [
            { key: 'system', label: t('col.system'), values: (r) => [r.system] },
            { key: 'kind', label: t('col.kind'), values: (r) => [r.kind], textOf: kind },
            { key: 'state', label: t('col.state'), values: (r) => [r.state], textOf: (v) => t(`state.Component.${v}`) },
            ...protectionFilters<ComponentRow>(),
            { key: 'framework', label: t('col.frameworks'), values: (r) => r.frameworks },
        ],
    };

    const majors: ListDefinition<MajorRow> = {
        key: 'majors',
        title: t('list.majors'),
        rows: (s) => majorRows(s, today),
        sort: 'support',
        rowKey: (r) => r.id,
        columns: [
            {
                key: 'framework',
                header: t('col.framework'),
                text: (r) => r.framework,
                sortBy: (r) => `${r.framework} ${r.major}`,
            },
            { key: 'major', header: t('col.major'), text: (r) => r.major },
            { key: 'category', header: t('col.category'), text: (r) => t(`enum.FrameworkCategory.${r.category}`) },
            {
                key: 'endOfSupport',
                header: t('col.endOfSupport'),
                text: (r) => r.endOfSupport ?? '',
                sortBy: (r) => r.endOfSupport ?? '9999',
            },
            {
                key: 'support',
                header: t('col.support'),
                text: (r) => t(`support.${r.support}`),
                sortBy: (r) => `${String(supportOrder.indexOf(r.support))} ${r.endOfSupport ?? ''} ${r.framework}`,
                tone: (r) => supportTone[r.support],
            },
            {
                key: 'count',
                header: t('col.components'),
                text: (r) => String(r.usedBy.length),
                sortBy: (r) => r.usedBy.length,
                sortFirst: 'descending',
                align: 'end',
            },
            { key: 'usedBy', header: t('col.usedBy'), text: (r) => list(r.usedBy), wrap: true },
            { key: 'systems', header: t('col.systems'), text: (r) => list(r.systems), wrap: true },
        ],
        filters: [
            { key: 'framework', label: t('col.framework'), values: (r) => [r.framework] },
            {
                key: 'category',
                label: t('col.category'),
                values: (r) => [r.category],
                textOf: (v) => t(`enum.FrameworkCategory.${v}`),
            },
            { key: 'support', label: t('col.support'), values: (r) => [r.support], textOf: (v) => t(`support.${v}`) },
            { key: 'system', label: t('col.systems'), values: (r) => r.systems },
        ],
    };

    const stores: ListDefinition<StoreRow> = {
        key: 'stores',
        title: t('list.stores'),
        rows: storeRows,
        sort: 'confidentiality',
        rowKey: (r) => r.id,
        columns: [
            { key: 'system', header: t('col.system'), text: (r) => r.system, sortBy: (r) => `${r.system}/${r.name}` },
            { key: 'name', header: t('col.name'), text: (r) => r.name, sortBy: (r) => r.name },
            { key: 'kind', header: t('col.kind'), text: (r) => kind(r.kind), sortBy: (r) => kind(r.kind) },
            ...protectionColumns<StoreRow>(),
            { key: 'engine', header: t('col.engine'), text: (r) => list(r.engine), wrap: true },
            {
                key: 'users',
                header: t('col.users'),
                text: (r) => neighbours(r.users),
                wrap: true,
                sortBy: (r) => r.users.length,
                sortFirst: 'descending',
            },
        ],
        filters: [
            { key: 'kind', label: t('col.kind'), values: (r) => [r.kind], textOf: kind },
            ...protectionFilters<StoreRow>(),
            { key: 'engine', label: t('col.engine'), values: (r) => r.engine },
        ],
    };

    // the links as a firewall reads them: who reaches what, on which port and transport, and how it authenticates
    const end = (system: string | undefined, name: string | undefined): string => `${system ?? ''}/${name ?? ''}`;
    const endpoint = (r: LinkRow): string =>
        r.port === null ? '' : `${r.transport ? t(`enum.Transport.${r.transport}`) : ''} ${String(r.port)}`.trim();
    const auth = (v: string): string => t(`enum.Authentication.${v}`);
    const links: ListDefinition<LinkRow> = {
        key: 'links',
        title: t('list.links'),
        rows: linkRows,
        sort: 'source',
        rowKey: (r) => r.id,
        columns: [
            {
                key: 'source',
                header: t('col.source'),
                text: (r) => end(r.sourceSystem, r.sourceName),
                sortBy: (r) => `${end(r.sourceSystem, r.sourceName)} ${end(r.targetSystem, r.targetName)}`,
                href: (r) => `#/systems/${r.sourceSystemId}`,
            },
            { key: 'kind', header: t('col.kind'), text: (r) => t(`enum.LinkKind.${r.kind}`) },
            {
                key: 'target',
                header: t('col.target'),
                text: (r) => end(r.targetSystem, r.targetName),
                sortBy: (r) => end(r.targetSystem, r.targetName),
            },
            {
                key: 'protocol',
                header: t('col.protocol'),
                text: (r) => r.protocol ?? '',
                sortBy: (r) => r.protocol ?? '',
            },
            { key: 'port', header: t('col.port'), text: endpoint, sortBy: (r) => r.port ?? 0, align: 'end' },
            {
                key: 'authentication',
                header: t('col.authentication'),
                text: (r) => (r.authentication ? auth(r.authentication) : ''),
                sortBy: (r) => r.authentication ?? '',
                tone: (r) => (r.authentication === 'Anonymous' ? 'warn' : undefined),
            },
            { key: 'account', header: t('col.account'), text: (r) => r.account ?? '', sortBy: (r) => r.account ?? '' },
            { key: 'purpose', header: t('col.purpose'), text: (r) => r.purpose ?? '', wrap: true },
            {
                key: 'state',
                header: t('col.state'),
                text: (r) => t(`state.Link.${r.state}`),
                sortBy: (r) => r.state,
                tone: (r) => (r.state === 'Removed' ? 'muted' : undefined),
            },
        ],
        filters: [
            { key: 'sourceSystem', label: t('col.sourceSystem'), values: (r) => [r.sourceSystem ?? ''] },
            { key: 'targetSystem', label: t('col.targetSystem'), values: (r) => [r.targetSystem ?? ''] },
            {
                key: 'transport',
                label: t('col.transport'),
                values: (r) => (r.transport ? [r.transport] : []),
                textOf: (v) => t(`enum.Transport.${v}`),
            },
            {
                key: 'authentication',
                label: t('col.authentication'),
                values: (r) => [r.authentication ?? 'unknown'],
                textOf: (v) => (v === 'unknown' ? t('auth.unknown') : auth(v)),
            },
            { key: 'state', label: t('col.state'), values: (r) => [r.state], textOf: (v) => t(`state.Link.${v}`) },
        ],
    };

    return { systems, components, majors, stores, links };
}
