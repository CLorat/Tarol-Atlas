import { describe, expect, it } from 'vitest';
import {
    historyReaders,
    idNames,
    itemIds,
    mayReadHistory,
    referencedIds,
    referencesOf,
    rowNames,
    viewRequests,
    type ChangedValues,
    type Reads,
} from './history';
import { shapes } from './api';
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
const change = (event: string, fields: ChangedValues['fields'], item: string | null = null): ChangedValues => ({
    streamType: 'host',
    event,
    item,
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

    it('names the business area and the site a scope leaves out, whose ids are the items of the changes', async () => {
        const scope = (event: string, item: string | null, fields: ChangedValues['fields']): ChangedValues => ({
            streamType: 'scope',
            event,
            item,
            fields,
        });
        const reason = [field('reason', null, 'No customer data.')];
        const changes = [
            scope('scope.area_excluded', a, reason),
            // a removal has no field: the item is all it says
            scope('scope.site_exclusion_removed', b, []),
            // an item named by a text, and an event about the scope itself
            scope('scope.interface_added', 'Pharma customers', reason),
            scope('scope.withdrawn', null, []),
        ];
        // the model: the ids in a scope's lists are business areas' and sites'; its owner, a team, is in no list
        const items = itemIds(changes, model, shapes.reads);
        expect([...items.keys()]).toEqual([a, b]);
        for (const aggregates of items.values()) expect([...aggregates].sort()).toEqual(['BusinessArea', 'Site']);

        const rows: Record<string, Map<string, string>> = {
            BusinessArea: new Map([[a, 'Fleet garage']]),
            Site: new Map([[b, 'HAM-W']]),
        };
        const namesOf = (aggregate: string) => Promise.resolve(rows[aggregate] ?? new Map<string, string>());
        // an id that no list has keeps its id
        expect(await idNames([a, b, c], changes, model, shapes.reads, namesOf)).toEqual({
            [a]: 'Fleet garage',
            [b]: 'HAM-W',
        });
    });

    it('knows no aggregate for the item of an aggregate without a list of references', () => {
        expect([...itemIds([change('host.noted', [], a)], reads, {})]).toEqual([]);
    });

    it("names rows by the picker's label, where it is a text", () => {
        const rows = [{ id: a, name: 'IT' }, { id: b, name: '' }, { id: c, name: 7 }, { name: 'no id' }];
        expect([...rowNames(rows, 'name')]).toEqual([[a, 'IT']]);
    });
});
