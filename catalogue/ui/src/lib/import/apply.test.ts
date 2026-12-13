import type { ChangeRequest, Result } from '@clorat/tarol-client';
import { describe, expect, it } from 'vitest';
import { requests, type ComponentId, type HostId, type SoftwareSystemId } from '../api';
import { applyPlan, readDescriptions, type Io } from './apply';
import type { PlannedLine } from './plan';

// A client that records what is sent: a creation answers a new id, a change nothing; `refuse` names paths it refuses with a
// code; `views` are the details a read gets.
function fake(views: Record<string, unknown> = {}, refuse: Record<string, string> = {}) {
    const sent: ChangeRequest<unknown>[] = [];
    const reads: string[] = [];
    let n = 0;
    const io: Io = {
        change<T>(request: ChangeRequest<T>): Promise<Result<T>> {
            sent.push(request);
            const code = refuse[request.path];
            if (code) {
                return Promise.resolve({
                    ok: false,
                    status: 409,
                    requestId: 'req-1',
                    violation: { kind: 'problem', code, status: 409, title: code },
                } as unknown as Result<T>);
            }
            const created = request.method === 'POST' && !/\/[a-z-]+\/[^/]+\/[a-z-]+$/.test(request.path);
            const value = created ? { id: `new-${String(++n)}`, version: 1 } : undefined;
            return Promise.resolve({ ok: true, status: 200, value } as Result<T>);
        },
        read<T>(path: string): Promise<Result<T>> {
            reads.push(path);
            return Promise.resolve({ ok: true, status: 200, value: views[path] } as Result<T>);
        },
    };
    return { io, sent, reads };
}

const line = (
    n: number,
    status: PlannedLine['status'],
    values: PlannedLine['values'],
    more: Partial<PlannedLine> = {},
): PlannedLine => ({
    line: n,
    status,
    name: typeof values['name'] === 'string' ? values['name'] : '',
    values,
    changes: [],
    errors: [],
    ...more,
});
const change = (field: string) => ({ field, from: 'a', to: 'b' });
const erp = 'erp' as SoftwareSystemId;

describe('applying a plan', () => {
    it('creates the new, changes only what changed, leaves out the unchanged and the lines in error', async () => {
        const { io, sent } = fake({
            [requests.systemDetails({ softwareSystem: erp }).path]: {
                confidentiality: 'Normal',
                integrity: 'High',
                availability: 'Normal',
            },
        });
        const outcomes = await applyPlan(
            'systems',
            [
                line(2, 'new', {
                    name: 'Ticketing',
                    team: 'security',
                    confidentiality: 'High',
                    integrity: 'Normal',
                    availability: 'Normal',
                    environment: 'Production',
                }),
                line(
                    3,
                    'changed',
                    { name: 'ERP', team: 'platform', confidentiality: 'VeryHigh' },
                    { id: 'erp', changes: [change('team'), change('confidentiality')] },
                ),
                line(4, 'unchanged', { name: 'CRM' }, { id: 'crm' }),
                line(5, 'error', { name: 'Billing' }),
            ],
            io,
            'Imported from systems.csv',
        );
        expect(outcomes).toEqual([
            { line: 2, status: 'done', id: 'new-1' },
            { line: 3, status: 'done', id: 'erp' },
        ]);
        expect(sent).toEqual([
            requests.planSystem({
                name: 'Ticketing',
                team: 'security' as never,
                description: null,
                confidentiality: 'High',
                integrity: 'Normal',
                availability: 'Normal',
                environment: 'Production',
            }),
            requests.changeSystemOwner({ softwareSystem: erp, team: 'platform' as never }),
            // the needs the line doesn't give stay; a review asks for a reason (D-57): the file
            requests.classifySystem({
                softwareSystem: erp,
                confidentiality: 'VeryHigh',
                integrity: 'High',
                availability: 'Normal',
                reason: 'Imported from systems.csv',
            }),
        ]);
    });

    it('stops at the first refusal: that line says why, the lines after it are not run', async () => {
        const refused = requests.planSystem({ name: 'B' } as never).path;
        const { io, sent } = fake({}, { [refused]: 'SoftwareSystem.NameTaken' });
        const v = { confidentiality: 'Normal', integrity: 'Normal', availability: 'Normal', environment: 'Production' };
        const outcomes = await applyPlan(
            'systems',
            [
                line(2, 'new', { name: 'A', ...v }),
                line(3, 'new', { name: 'B', ...v }),
                line(4, 'new', { name: 'C', ...v }),
            ],
            {
                ...io,
                change: (r) =>
                    (r.body as { name?: string }).name === 'B'
                        ? io.change({ ...r, path: refused })
                        : io.change({ ...r, path: `${r.path}-ok` }),
            },
            'Imported',
        );
        expect(outcomes).toEqual([
            { line: 2, status: 'done', id: 'new-1' },
            { line: 3, status: 'refused', code: 'SoftwareSystem.NameTaken', requestId: 'req-1' },
            { line: 4, status: 'skipped' },
        ]);
        expect(sent).toHaveLength(2);
    });

    it("changes a host with what its details hold for the fields the line doesn't give", async () => {
        const host = 'web-01' as HostId;
        const { io, sent } = fake({
            [requests.hostDetails({ host }).path]: {
                kind: 'Virtual',
                team: 'platform',
                description: 'Web server',
                operatingSystem: 'ubuntu',
                osVersion: '22.04',
            },
        });
        await applyPlan(
            'hosts',
            [line(2, 'changed', { name: 'web-01', kind: 'Physical' }, { id: 'web-01', changes: [change('kind')] })],
            io,
            'x',
        );
        expect(sent).toEqual([
            requests.changeHost({
                host,
                kind: 'Physical',
                team: 'platform' as never,
                description: 'Web server',
                operatingSystem: 'ubuntu' as never,
                osVersion: '22.04',
            }),
        ]);
    });

    it('places a new component on its host once it exists; a team gets its members set only when they change', async () => {
        const { io, sent } = fake({
            '/api/teams/payments': {
                description: 'Pay',
                mail: null,
                chat: '#pay',
                phone: null,
                onCall: 'x',
                onCallSchedule: null,
            },
        });
        await applyPlan(
            'components',
            [line(2, 'new', { system: 'erp', name: 'erp-api', kind: 'Service', host: 'web-01' })],
            io,
            'x',
        );
        expect(sent).toEqual([
            requests.addComponent({ system: erp, name: 'erp-api', kind: 'Service', description: null }),
            requests.assignComponentHost({ component: 'new-1' as ComponentId, host: 'web-01' as never }),
        ]);
        sent.length = 0;
        await applyPlan(
            'teams',
            [
                line(
                    3,
                    'changed',
                    { name: 'Payments', mail: 'pay@example.com' },
                    { id: 'payments', changes: [change('mail')] },
                ),
            ],
            io,
            'x',
        );
        expect(sent).toEqual([
            requests.changeTeam({
                team: 'payments' as never,
                description: 'Pay',
                mail: 'pay@example.com',
                chat: '#pay',
                phone: null,
                onCall: 'x',
                onCallSchedule: null,
            }),
        ]);
    });

    it("reads the matched items' descriptions for the preview", async () => {
        const { io, reads } = fake({
            '/api/software-systems/erp': { description: 'The ERP' },
            '/api/software-systems/crm': { description: null },
        });
        const d = await readDescriptions('systems', ['erp', 'crm', 'erp'], io);
        expect([...d.entries()].sort()).toEqual([
            ['crm', null],
            ['erp', 'The ERP'],
        ]);
        expect(reads).toHaveLength(2);
        expect((await readDescriptions('people', ['p'], io)).size).toBe(0);
    });

    it('re-reads a matched item first: one changed since the preview is not overwritten, and the run stops there', async () => {
        const host = 'web-01' as HostId;
        const path = requests.hostDetails({ host }).path;
        const view = { kind: 'Virtual', team: 'payments', description: null, operatingSystem: null, osVersion: null };
        const changed = (n: number) =>
            line(
                n,
                'changed',
                { name: 'web-01', team: 'platform' },
                {
                    id: 'web-01',
                    changes: [change('team')],
                    expected: { team: 'payments' },
                },
            );
        // as the preview showed it: applied
        const same = fake({ [path]: view });
        expect(await applyPlan('hosts', [changed(2)], same.io, 'x')).toEqual([
            { line: 2, status: 'done', id: 'web-01' },
        ]);
        // someone moved it to Network in between: that line says so, nothing is sent, the rest waits
        const moved = fake({ [path]: { ...view, team: 'network' } });
        expect(await applyPlan('hosts', [changed(2), changed(3)], moved.io, 'x')).toEqual([
            { line: 2, status: 'stale', id: 'web-01', fields: ['team'], current: { team: 'network' } },
            { line: 3, status: 'skipped' },
        ]);
        expect(moved.sent).toEqual([]);
    });
});
