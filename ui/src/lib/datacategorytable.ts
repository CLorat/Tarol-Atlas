/**
 * The data categories as a table (D-124, the owner's T-2): name by *Rename*; whether it is personal data, of a special
 * category (GDPR Art. 9) and whose, together by *Classify*, so marking a special category needs its personal data and data
 * subjects in the same row (the server refuses it at the cell otherwise, and the row keeps its draft until both are in). A
 * new row is *Add a data category* once it has a name.
 */
import type { DataCategoriesRow, DataCategoryDetails } from './api';
import {
    checkColumn,
    multiColumn,
    pick,
    plainColumn,
    textColumn,
    type ColumnSpec,
    type Option,
    type TableSpec,
    type Values,
    type YesNo,
} from './table/engine';

/** What names in the cells are matched against: the kinds of data subject, and the words for yes and no. */
export interface Names extends YesNo {
    readonly subjects: readonly Option[];
}

/** The table's columns, in order. */
export const columns: readonly ColumnSpec<Names>[] = [
    textColumn<Names>('name', 'field.DataCategory.name', true, { width: '14rem' }),
    checkColumn<Names>('personal', 'field.DataCategory.personal', (n) => n),
    checkColumn<Names>('special', 'field.DataCategory.special', (n) => n),
    multiColumn<Names>(
        'subjects',
        'field.DataCategory.subjects',
        (n) => n.subjects,
        (n) => n.subjects,
    ),
];

const classify = ['personal', 'special', 'subjects'];

/** The data categories table. */
export const spec: TableSpec<Names> = {
    columns,
    blank: { name: '', personal: false, special: false, subjects: [], description: null },
    commands: [
        { request: 'renameDataCategory', columns: ['name'], body: (v) => pick(v, ['name']) },
        { request: 'classifyDataCategory', columns: classify, body: (v) => pick(v, classify) },
    ],
    create: {
        request: 'defineDataCategory',
        columns: ['name', ...classify],
        body: (v) => pick(v, ['name', 'description', ...classify]),
    },
    aggregate: {
        id: 'dataCategory',
        view: 'dataCategoryDetails',
        retire: 'retireDataCategory',
        route: '/data-categories',
    },
    ofView: (v) => valuesOfView(v as unknown as DataCategoryDetails),
    missing: (v) => ((v['name'] as string).trim() ? [] : ['name']),
    columnOf: (path) => plainColumn(spec, path),
};

/** A list row's values. */
export function valuesOfRow(r: DataCategoriesRow): Values {
    return { name: r.name, personal: r.personal, special: r.special, subjects: r.subjects, description: null };
}

/** A view's values (with the description, which the creating command takes as it is). */
export function valuesOfView(v: DataCategoryDetails): Values {
    return { name: v.name, personal: v.personal, special: v.special, subjects: v.subjects, description: v.description };
}
