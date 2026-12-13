import type { Result } from '@clorat/tarol-client';
import { describe, expect, it } from 'vitest';
import { outcomeOf, runBulk, summary, type BulkAction, type Changes } from './bulk';

// Bulk edit (D-53): every row its own change; the summary counts what changed and keeps each refusal's message id.
const ok: Result<unknown> = {
    ok: true,
    value: undefined,
    status: 204,
    replayed: false,
    stale: false,
    notModified: false,
};
const refused = (code: string): Result<unknown> => ({ ok: false, status: 409, violation: { kind: 'error', code } });
const invalid: Result<unknown> = {
    ok: false,
    status: 400,
    violation: { kind: 'invalid', errors: { host: ['Required'] }, details: {} },
};

describe('bulk edit', () => {
    it("names a row's outcome by the model's code, or the first field error", () => {
        expect(outcomeOf('a', ok)).toEqual({ item: 'a', ok: true, code: null });
        expect(outcomeOf('b', refused('Component.ComponentDecommissioned'))).toEqual({
            item: 'b',
            ok: false,
            code: 'Component.ComponentDecommissioned',
        });
        expect(outcomeOf('c', invalid).code).toBe('Required');
    });

    it('runs the command once per row, in order, and sums up', async () => {
        const ran: string[] = [];
        const action: BulkAction<{ id: string }> = {
            command: 'assignComponentHost',
            input: 'Host',
            options: () => [],
            run: async (_c, row, value) => {
                ran.push(`${row.id}@${value}`);
                return Promise.resolve(row.id === 'gone' ? refused('Component.ComponentDecommissioned') : ok);
            },
        };
        const progress: number[] = [];
        const outcomes = await runBulk(
            {} as Changes,
            action,
            [{ id: 'api' }, { id: 'gone' }, { id: 'db' }],
            'nas-01',
            (r) => r.id,
            (n) => progress.push(n),
        );
        expect(ran).toEqual(['api@nas-01', 'gone@nas-01', 'db@nas-01']);
        expect(progress).toEqual([1, 2, 3]);
        const s = summary(outcomes);
        expect(s.changed).toBe(2);
        expect(s.refused.map((o) => [o.item, o.code])).toEqual([['gone', 'Component.ComponentDecommissioned']]);
    });
});
