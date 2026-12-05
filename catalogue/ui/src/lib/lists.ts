// The four lists of milestone 1: columns, filters and default sort over the derived rows (landscape.ts).
import type { Translate } from '@clorat/tarol-design';
import {
    componentRows,
    majorRows,
    storeRows,
    systemRows,
    type ComponentRow,
    type MajorRow,
    type Neighbour,
    type Snapshot,
    type StoreRow,
    type Support,
    type SystemRow,
} from './landscape';
import type { ProtectionNeed } from './api';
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

const needRank: Record<ProtectionNeed, number> = { Normal: 1, High: 2, VeryHigh: 3 };
const needTone: Record<ProtectionNeed, Tone | undefined> = { Normal: undefined, High: 'warn', VeryHigh: 'bad' };
const lifecycle = ['Planned', 'Live', 'Retiring', 'Retired'] as const;
const supportOrder: readonly Support[] = ['ended', 'ending', 'unknown', 'supported'];
const supportTone: Record<Support, Tone> = { ended: 'bad', ending: 'warn', unknown: 'muted', supported: 'ok' };
const list = (values: readonly string[]): string => values.join(', ');

/** The four lists. */
export interface Lists {
    readonly systems: ListDefinition<SystemRow>;
    readonly components: ListDefinition<ComponentRow>;
    readonly majors: ListDefinition<MajorRow>;
    readonly stores: ListDefinition<StoreRow>;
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
        tone: (r) => needTone[get(r)],
    });
    const needFilter = <R>(key: string, label: string, get: (r: R) => ProtectionNeed): TableFilter<R> => ({
        key,
        label,
        values: (r) => [get(r)],
        textOf: need,
    });
    const kind = (k: string): string => t(`enum.ComponentKind.${k}`);

    const systems: ListDefinition<SystemRow> = {
        key: 'systems',
        title: t('list.systems'),
        rows: systemRows,
        sort: 'name',
        rowKey: (r) => r.id,
        columns: [
            { key: 'name', header: t('col.name'), text: (r) => r.name, sortBy: (r) => r.name },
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
            { key: 'system', header: t('col.system'), text: (r) => r.system, sortBy: (r) => `${r.system}/${r.name}` },
            { key: 'name', header: t('col.name'), text: (r) => r.name, sortBy: (r) => r.name },
            { key: 'kind', header: t('col.kind'), text: (r) => kind(r.kind), sortBy: (r) => kind(r.kind) },
            {
                key: 'state',
                header: t('col.state'),
                text: (r) => t(`state.Component.${r.state}`),
                sortBy: (r) => r.state,
                tone: (r) => (r.state === 'Decommissioned' ? 'muted' : undefined),
            },
            { key: 'frameworks', header: t('col.frameworks'), text: (r) => list(r.frameworks), wrap: true },
            {
                key: 'needs',
                header: t('col.needs'),
                text: (r) => neighbours(r.needs),
                wrap: true,
                sortBy: (r) => r.needs.length,
            },
            {
                key: 'neededBy',
                header: t('col.neededBy'),
                text: (r) => neighbours(r.neededBy),
                wrap: true,
                sortBy: (r) => r.neededBy.length,
            },
        ],
        filters: [
            { key: 'system', label: t('col.system'), values: (r) => [r.system] },
            { key: 'kind', label: t('col.kind'), values: (r) => [r.kind], textOf: kind },
            { key: 'state', label: t('col.state'), values: (r) => [r.state], textOf: (v) => t(`state.Component.${v}`) },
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
        sort: 'users',
        rowKey: (r) => r.id,
        columns: [
            { key: 'system', header: t('col.system'), text: (r) => r.system, sortBy: (r) => `${r.system}/${r.name}` },
            { key: 'name', header: t('col.name'), text: (r) => r.name, sortBy: (r) => r.name },
            { key: 'kind', header: t('col.kind'), text: (r) => kind(r.kind), sortBy: (r) => kind(r.kind) },
            needColumn<StoreRow>('confidentiality', t('col.confidentiality'), (r) => r.confidentiality),
            needColumn<StoreRow>('integrity', t('col.integrity'), (r) => r.integrity),
            { key: 'engine', header: t('col.engine'), text: (r) => list(r.engine), wrap: true },
            {
                key: 'users',
                header: t('col.users'),
                text: (r) => neighbours(r.users),
                wrap: true,
                sortBy: (r) => r.users.length,
            },
            {
                key: 'otherSystems',
                header: t('col.otherSystems'),
                text: (r) => list(r.otherSystems),
                wrap: true,
                sortBy: (r) => r.otherSystems.length,
                tone: (r) => (r.otherSystems.length > 0 ? 'warn' : undefined),
            },
        ],
        filters: [
            { key: 'kind', label: t('col.kind'), values: (r) => [r.kind], textOf: kind },
            needFilter<StoreRow>('confidentiality', t('col.confidentiality'), (r) => r.confidentiality),
            { key: 'system', label: t('col.system'), values: (r) => [r.system] },
            { key: 'engine', label: t('col.engine'), values: (r) => r.engine },
            { key: 'user', label: t('col.otherSystems'), values: (r) => r.otherSystems },
        ],
    };

    return { systems, components, majors, stores };
}
