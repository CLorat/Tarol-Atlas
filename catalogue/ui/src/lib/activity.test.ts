import { toCsv } from '@clorat/tarol-components';
import { translator } from '@clorat/tarol-design';
import type { Change } from '@clorat/tarol-svelte';
import { describe, expect, it } from 'vitest';
import {
    activityColumns,
    activityQuery,
    activityTargets,
    actorOptions,
    byTeam,
    kindLabel,
    landscapeNames,
    noFilters,
    streamTypes,
    teamLogins,
} from './activity';
import type { PeopleRow } from './api';
import { component, emptySnapshot, system, team } from './fixture';
import type { Snapshot } from './landscape';
import { appEn } from './messages';
import { en } from './tarol/messages';

const person = (id: string, name: string, login: string | null): PeopleRow => ({
    id,
    name,
    mail: null,
    phone: null,
    identityProvider: null,
    login,
    state: 'Active',
});

const s: Snapshot = {
    ...emptySnapshot,
    systems: [system('shop', 'Webshop'), system('erp', 'ERP')],
    components: [component('shop-api', 'shop', 'Service'), component('erp-db', 'erp', 'Database')],
    people: [
        person('p-ada', 'Ada', 'CORP\\ada'),
        person('p-bob', 'Bob', 'bob@example.com'),
        person('p-eve', 'Eve', null),
    ],
    teams: [
        team('t-shop', 'Shop', { members: ['p-ada', 'p-eve'] }),
        team('t-ops', 'Operations', { members: ['p-bob'] }),
    ],
};

const change = (actor: string, more: Partial<Change> = {}): Change => ({
    key: `${actor}-${more.target ?? 'shop'}`,
    at: '2026-12-01T10:00:00Z',
    actor: { kind: 'User', id: actor },
    streamType: 'software_system',
    target: 'shop',
    stream: 'shop',
    event: 'software_system.renamed',
    name: 'renamed',
    kind: 'Changed',
    created: false,
    removed: false,
    fields: [],
    rows: [],
    ...more,
});

const t = translator(appEn, en);

describe('activity query', () => {
    it('sends the person, the kind and the whole days of the period to the server', () => {
        expect(
            activityQuery({ ...noFilters, actor: 'CORP\\ada', kind: 'host', from: '2026-12-01', to: '2026-12-31' }),
        ).toEqual({
            actor: 'CORP\\ada',
            streamType: 'host',
            from: '2026-12-01T00:00:00Z',
            to: '2026-12-31T23:59:59.999Z',
        });
    });

    it('sends nothing for no filters', () => {
        expect(activityQuery(noFilters)).toEqual({});
    });

    it('reads a system with its components, else every object', () => {
        expect(activityTargets(s, 'shop')).toEqual(['shop', 'shop-api']);
        expect(activityTargets(s, '')).toEqual([]);
    });
});

describe('team filter', () => {
    it('keeps the changes of the members with a login, also on their behalf', () => {
        const logins = teamLogins(s, 't-shop');
        expect([...(logins ?? [])]).toEqual(['CORP\\ada']);
        const changes = [
            change('CORP\\ada'),
            change('bob@example.com'),
            change('Seed'),
            change('svc', { actor: { kind: 'Service', id: 'svc', onBehalfOf: 'CORP\\ada' } }),
        ];
        expect(byTeam(changes, logins).map((c) => c.actor.id)).toEqual(['CORP\\ada', 'svc']);
    });

    it('keeps everything without a team', () => {
        expect(teamLogins(s, '')).toBeNull();
        expect(byTeam([change('Seed')], null)).toHaveLength(1);
    });
});

describe('person menu', () => {
    it('offers the people with a login by name, then the other actors seen', () => {
        expect(actorOptions(s, [change('Seed'), change('CORP\\ada'), change('dev'), change('Seed')])).toEqual([
            { value: 'CORP\\ada', label: 'Ada' },
            { value: 'bob@example.com', label: 'Bob' },
            { value: 'dev', label: 'dev' },
            { value: 'Seed', label: 'Seed' },
        ]);
    });
});

describe('activity CSV', () => {
    it('names the actor, the object and the referenced values', () => {
        const names = landscapeNames(s);
        const link = change('Seed', {
            streamType: 'link',
            target: 'l1',
            event: 'link.link_added',
            name: 'link added',
            fields: [
                {
                    field: 'authentication',
                    before: null,
                    after: 'ServiceAccount',
                    beforeWithheld: false,
                    afterWithheld: false,
                },
            ],
        });
        const c = change('CORP\\ada', {
            target: 'shop-api',
            streamType: 'component',
            event: 'component.moved',
            name: 'moved',
            fields: [
                { field: 'softwareSystem', before: 'shop', after: 'erp', beforeWithheld: false, afterWithheld: false },
                { field: 'mail', before: null, after: null, beforeWithheld: false, afterWithheld: true },
            ],
        });
        const csv = toCsv(activityColumns(t, names), [c, link]).split('\r\n');
        expect(csv[0]).toBe('When,Who,Kind,Object,What happened,Changed fields');
        // an enum by its label
        expect(csv[2]).toContain('Authentication: Service account');
        expect(csv[1]).toBe(
            '2026-12-01T10:00:00Z,Ada,Component,shop-api,Moved,software system: Webshop → ERP; mail: withheld',
        );
    });

    it('labels a kind the search has no name for readably', () => {
        expect(kindLabel(t, 'software_system')).toBe('System');
        expect(kindLabel(t, 'ha_group')).toBe(t('search.type.ha_group'));
        expect(kindLabel(t, 'something_new')).toBe('Something new');
    });
});

describe('object names', () => {
    it('names a link by the components it joins', () => {
        const names = landscapeNames({
            ...s,
            links: [{ id: 'l1', source: 'shop-api', target: 'erp-db' } as Snapshot['links'][number]],
        });
        expect(names.get('l1')).toBe('shop-api → erp-db');
        expect(names.get('CORP\\ada')).toBe('Ada');
    });
});

describe('every audited kind', () => {
    it('is in the kind menu, as Program.cs audits each aggregate', () => {
        expect(streamTypes).toContain('device');
        expect(streamTypes).toContain('note');
        expect(new Set(streamTypes).size).toBe(28);
    });
});
