import { describe, expect, it } from 'vitest';
import { changes, valueText, type AuditRow } from './history';

const row = (
    at: string,
    event: string,
    field: string | undefined,
    before: unknown,
    after: unknown,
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

    it('names ids and shows empty values as a dash', () => {
        const names = new Map([['c1', 'Webshop/web']]);
        expect(valueText('c1', (id) => names.get(id))).toBe('Webshop/web');
        expect(valueText('High', (id) => names.get(id))).toBe('High');
        expect(valueText(null, () => undefined)).toBe('—');
        expect(valueText([{ version: '8' }], () => undefined)).toBe('[{"version":"8"}]');
    });
});
