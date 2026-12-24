import { describe, expect, it } from 'vitest';
import {
    historyReaders,
    mayReadHistory,
    referencedIds,
    referencesOf,
    rowNames,
    viewRequests,
    type ChangedValues,
    type Reads,
} from './history';
import { reads as model } from './tarol/screens';

const a = '01a2a980-14e7-7b4b-9cee-b95125f0f2fc';
const b = '01a2a980-158a-7992-aa29-4768e9b95e28';
const c = '01a2a980-143e-714b-b01f-d8d49aa4e9c0';
const reads: Reads = {
    hosts: { kind: 'list', aggregate: 'Host', references: { owner: 'Team', segments: 'Segment' } },
    hostDetails: { kind: 'view', aggregate: 'Host', references: { owner: 'Team', type: 'HostType' } },
    siteDetails: { kind: 'view', aggregate: 'Site', references: { owner: 'Team' } },
    sites: { kind: 'list', aggregate: 'Site' },
};
const change = (event: string, fields: ChangedValues['fields']): ChangedValues => ({
    streamType: 'host',
    event,
    fields,
});
const field = (name: string, before: unknown, after: unknown): ChangedValues['fields'][number] => ({
    field: name,
    before,
    after,
    beforeWithheld: false,
    afterWithheld: false,
});

describe('the history on the detail pages', () => {
    it('is offered to those the host lets read it, and to nobody else', () => {
        expect(historyReaders).toEqual(['viewer', 'editor']);
        expect(mayReadHistory(['viewer'])).toBe(true);
        expect(mayReadHistory(['editor', 'other'])).toBe(true);
        expect(mayReadHistory([])).toBe(false);
        expect(mayReadHistory(['auditor'])).toBe(false);
    });

    it('goes on every detail page and on no list', () => {
        expect(viewRequests(reads)).toEqual(['hostDetails', 'siteDetails']);
        // the model: every view, among them the pages of the main assets
        const views = viewRequests(model);
        expect(views).toEqual(expect.arrayContaining(['hostDetails', 'applicationDetails', 'policyDetails']));
        expect(views).not.toContain('hosts');
        expect(views.length).toBe(Object.values(model).filter((r) => r.kind === 'view').length);
    });

    it("knows an aggregate's references from all of its reads", () => {
        expect(referencesOf(reads, 'Host')).toEqual({ owner: 'Team', segments: 'Segment', type: 'HostType' });
        expect(referencesOf(reads, 'Vendor')).toEqual({});
    });

    it('finds the ids in changed values with the aggregate each refers to', () => {
        const ids = referencedIds(
            [
                change('host.typed', [field('type', null, b)]),
                change('host.segments_assigned', [field('segments', [c], [])]),
                // a text that is no id, an id of a member that is no reference, and a record whose key is a reference
                change('host.changed', [
                    field('owner', 'IT', null),
                    field('name', a, a),
                    field('notes', null, [{ owner: a, name: b }]),
                ]),
            ],
            reads,
        );
        expect([...ids]).toEqual([
            [b, 'HostType'],
            [c, 'Segment'],
            [a, 'Team'],
        ]);
    });

    it('names a stream type of several words by its aggregate', () => {
        const typed: ChangedValues = {
            ...change('technical_system.typed', [field('type', null, b)]),
            streamType: 'technical_system',
        };
        expect([...referencedIds([typed], model)]).toEqual([[b, 'SystemType']]);
    });

    it("names rows by the picker's label, where it is a text", () => {
        const rows = [{ id: a, name: 'IT' }, { id: b, name: '' }, { id: c, name: 7 }, { name: 'no id' }];
        expect([...rowNames(rows, 'name')]).toEqual([[a, 'IT']]);
    });
});
