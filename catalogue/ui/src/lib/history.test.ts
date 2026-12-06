import { describe, expect, it } from 'vitest';
import type { TarolClient } from '@clorat/tarol-client';
import { changes, readHistory, valueText, type AuditRow } from './history';
import type { JsonNode } from './api';

const row = (
    at: string,
    event: string,
    field: string | undefined,
    before: JsonNode | null,
    after: JsonNode | null,
    kind: AuditRow['kind'] = 'Changed',
): AuditRow => ({
    id: `${at}${field ?? ''}`,
    at,
    kind,
    actor: { kind: 'User', id: 'mia' },
    streamType: 'software_system',
    target: 's1',
    stream: 's1',
    event: `software_system.${event}`,
    ...(field === undefined ? {} : { field }),
    before,
    after,
});

describe('history', () => {
    it('groups the rows of one event, newest first, fields sorted', () => {
        const c = changes([
            row('2026-12-01T10:00:00Z', 'planned', 'owner', null, 'Team A', 'Created'),
            row('2026-12-01T10:00:00Z', 'planned', 'name', null, 'Shop', 'Created'),
            row('2026-12-02T09:00:00Z', 'owner_changed', 'owner', 'Team A', 'Team B'),
            { ...row('2026-12-03T09:00:00Z', 'x', 'secret', null, null), kind: 'Read' },
        ]);
        expect(
            c.map((x) => [
                x.event,
                x.created,
                x.fields.map((f) => `${f.field}:${String(f.before)}>${String(f.after)}`),
            ]),
        ).toEqual([
            ['owner_changed', false, ['owner:Team A>Team B']],
            ['planned', true, ['name:null>Shop', 'owner:null>Team A']],
        ]);
    });

    it('shows a lifecycle step: an event without fields (one row, no field)', () => {
        const c = changes([
            row('2026-12-04T09:00:00Z', 'retired', undefined, null, null),
            { ...row('2026-12-03T09:00:00Z', 'went_live', undefined, null, null), field: null },
        ]);
        expect(c.map((x) => [x.event, x.created, x.fields.length])).toEqual([
            ['retired', false, 0],
            ['went_live', false, 0],
        ]);
    });

    it('reads up to 100 targets in one request, as repeated keys', async () => {
        const paths: string[] = [];
        const client = {
            read: (path: string) => {
                paths.push(path);
                return Promise.resolve({ ok: true, value: { items: [], next: paths.length === 2 ? 'x' : null } });
            },
        } as unknown as TarolClient;
        const targets = Array.from({ length: 101 }, (_, i) => `t${i}`);
        const h = await readHistory(client, targets);
        expect(paths).toHaveLength(2);
        expect(paths[0]).toMatch(/^\/api\/history\?target=t0&target=t1&.*&target=t99&limit=200$/);
        expect(paths[1]).toBe('/api/history?target=t100&limit=200');
        expect(h.more).toBe(true);
    });

    it('names ids and shows empty values as a dash', () => {
        const names = new Map([['c1', 'Webshop/web']]);
        expect(valueText('c1', (id) => names.get(id))).toBe('Webshop/web');
        expect(valueText('High', (id) => names.get(id))).toBe('High');
        expect(valueText(null, () => undefined)).toBe('—');
        expect(valueText([{ version: '8' }], () => undefined)).toBe('{"version":"8"}');
        expect(valueText(['c1', 'x'], (id) => names.get(id))).toBe('Webshop/web, x');
        expect(valueText([], () => undefined)).toBe('—');
    });
});
