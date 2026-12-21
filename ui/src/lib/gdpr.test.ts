import { describe, expect, it } from 'vitest';
import type { DataCategoriesRow, DataProcessingsRow, DataStoragesRow, InterfacesRow } from './api';
import { gdpr, type GdprInput } from './gdpr';

const category = (id: string, name: string, personal = true, special = false): DataCategoriesRow => ({
    id,
    name,
    personal,
    special,
    subjects: personal ? ['Drivers'] : [],
    state: 'Active',
});

const storage = (
    id: string,
    dataStore: string,
    cat: string,
    state: DataStoragesRow['state'] = 'Stored',
): DataStoragesRow => ({
    id,
    dataStore,
    dataStoreName: dataStore.toUpperCase(),
    category: cat,
    purpose: null,
    basis: 'Contract',
    keptFor: null,
    state,
});

const processing = (id: string, application: string, cat: string): DataProcessingsRow => ({
    id,
    application,
    applicationName: application.toUpperCase(),
    category: cat,
    purpose: 'Planning.',
    basis: null,
    keptFor: null,
    state: 'Processed',
});

const into = (id: string, toDataStore: string, data: string[]): InterfacesRow => ({
    id,
    name: `Interface ${id}`,
    kind: 'Automatic',
    purpose: 'Test',
    fromDevice: null,
    fromApplication: 'tms',
    fromDataStore: null,
    fromExternal: null,
    toDevice: null,
    toApplication: null,
    toDataStore,
    toDataStoreName: toDataStore.toUpperCase(),
    toExternal: null,
    protocol: 'HTTPS',
    ports: null,
    data,
    performedBy: null,
    performedByRole: null,
    frequency: null,
    owner: 'team',
    state: 'Active',
    dataCategoriesInterfacesWhere: true,
});

const input = (over: Partial<GdprInput>): GdprInput => ({
    categories: [],
    storages: [],
    processings: [],
    interfaces: [],
    ...over,
});

describe('GDPR record', () => {
    it('lists only personal data, each category with where it is stored, then processed', () => {
        const r = gdpr(
            input({
                categories: [category('pos', 'Positions'), category('stock', 'Stock', false)],
                storages: [
                    storage('s1', 'tmsdb', 'pos'),
                    storage('s2', 'wmsdb', 'stock'),
                    storage('s3', 'old', 'pos', 'Ended'),
                ],
                processings: [processing('p1', 'telematics', 'pos')],
            }),
        );
        expect(r.categories.map((c) => c.name)).toEqual(['Positions']);
        expect(r.categories[0]?.uses.map((u) => `${u.kind} ${u.where.name}`)).toEqual([
            'stored TMSDB',
            'processed TELEMATICS',
        ]);
    });

    // the to-do the model can't say yet (upstream suggestion 77): it fails once the declared storage is no longer matched
    it('finds personal data carried into a data store that does not declare storing it', () => {
        const r = gdpr(
            input({
                categories: [
                    category('orders', 'Orders'),
                    category('pos', 'Positions'),
                    category('stock', 'Stock', false),
                ],
                storages: [storage('s1', 'tmsdb', 'pos')],
                interfaces: [into('a', 'tmsdb', ['orders', 'pos', 'stock'])],
            }),
        );
        expect(r.undeclared.map((u) => `${u.interfaceName}: ${u.categoryName} into ${u.storeName}`)).toEqual([
            'Interface a: Orders into TMSDB',
        ]);
    });

    it('does not count an ended storage as declared', () => {
        const r = gdpr(
            input({
                categories: [category('pos', 'Positions')],
                storages: [storage('s1', 'tmsdb', 'pos', 'Ended')],
                interfaces: [into('a', 'tmsdb', ['pos'])],
            }),
        );
        expect(r.undeclared).toHaveLength(1);
    });
});
