import { describe, expect, it } from 'vitest';
import type {
    ApplicationsRow,
    BusinessProcessesRow,
    DataCategoriesRow,
    DataProcessingsRow,
    ProcessFlowsRow,
    ProcessingActivitiesRow,
} from './api';
import { record, type RecordLists } from './record';

const activity = (id: string, over: Partial<ProcessingActivitiesRow> = {}): ProcessingActivitiesRow => ({
    id,
    name: `Process ${id}`,
    purpose: null,
    basis: null,
    state: 'Active',
    ...over,
});
const flow = (id: string, over: Partial<ProcessFlowsRow>): ProcessFlowsRow => ({
    id,
    subject: id,
    process: 'dispatch',
    direction: 'Input',
    party: null,
    vendor: null,
    counterpart: null,
    categories: [],
    applications: [],
    state: 'Active',
    ...over,
});
const category = (id: string, personal: boolean, over: Partial<DataCategoriesRow> = {}): DataCategoriesRow => ({
    id,
    name: `Category ${id}`,
    personal,
    special: false,
    subjects: personal ? ['Customers'] : [],
    state: 'Active',
    ...over,
});

const lists = (over: Partial<RecordLists> = {}): RecordLists => ({
    activities: [activity('dispatch', { purpose: 'Tours', basis: 'Contract' }), activity('maintenance')],
    processes: [{ id: 'distribution', name: 'Regional distribution' } as BusinessProcessesRow],
    flows: [
        flow('orders', {
            party: 'retail',
            partyName: 'Retail customers',
            categories: ['addresses'],
            applications: ['tms'],
        }),
        flow('positions', { vendor: 'webfleet', vendorName: 'Webfleet', categories: ['positions'] }),
        flow('plans', { direction: 'Output', counterpart: 'distribution', categories: ['addresses'] }),
        flow('parts', { process: 'maintenance', vendor: 'garage', categories: ['weights'] }),
    ],
    categories: [
        category('addresses', true),
        category('positions', true, { subjects: ['Drivers'] }),
        category('weights', false),
    ],
    applications: [{ id: 'tms', name: 'TMS core' } as ApplicationsRow],
    processings: [
        {
            id: 'p',
            application: 'tms',
            category: 'addresses',
            keptFor: '10 years',
            state: 'Processed',
            applicationName: 'TMS core',
            categoryName: 'Category addresses',
        } as DataProcessingsRow,
    ],
    ...over,
});

describe('the record of processing', () => {
    it('has an entry for each process whose flows carry personal data, and none for the others', () => {
        expect(record(lists()).map((e) => e.process.id)).toEqual(['dispatch']);
    });

    it('puts together the categories, subjects, sources, recipients, applications and retention', () => {
        const [entry] = record(lists());
        expect(entry?.basis).toBe('Contract');
        expect(entry?.categories.map((c) => c.id)).toEqual(['addresses', 'positions']);
        expect(entry?.subjects).toEqual(['Customers', 'Drivers']);
        expect(entry?.sources.map((s) => s.name)).toEqual(['Retail customers', 'Webfleet']);
        expect(entry?.recipients.map((s) => s.name)).toEqual(['Regional distribution']);
        expect(entry?.applications.map((a) => a.name)).toEqual(['TMS core']);
        expect(entry?.retention).toEqual([
            { application: 'TMS core', category: 'Category addresses', keptFor: '10 years' },
        ]);
    });

    it('leaves out an ended flow', () => {
        const base = lists();
        const ended = base.flows.map((f) => (f.process === 'dispatch' ? { ...f, state: 'Ended' as const } : f));
        expect(record({ ...base, flows: ended })).toEqual([]);
    });
});
