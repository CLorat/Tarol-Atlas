import { describe, expect, it } from 'vitest';
import type { FulfilmentsRow, FulfilmentStatus } from './api';
import { audit } from './audit';
import type { AssetRisk, RegisterRow } from './risks';

const row = (id: string, over: Partial<RegisterRow> = {}): RegisterRow => ({
    id,
    title: `Risk ${id}`,
    target: { kind: 'Kind of space', name: 'Cold room', href: '#', id: 'cold', asset: false },
    severity: 8,
    occurrence: 4,
    detection: 5,
    rpn: 160,
    regimes: [
        {
            id: 'iso',
            name: 'ISO',
            actionRequired: true,
            residualAcceptable: true,
            thresholds: { actionRpn: 100, actionSeverity: 9, acceptableRpn: 60 },
        },
    ],
    actionRequired: true,
    treatment: 'Reduce',
    accepted: null,
    hint: null,
    reducedBy: [{ id: 'door', title: 'Door alarm' }],
    residual: { severity: 7, occurrence: 3, detection: 2, rpn: 42 },
    ...over,
});

const on = (risk: RegisterRow, asset: string): AssetRisk => ({
    asset: { kind: 'Space', id: asset, name: asset, href: `#/spaces/${asset}` },
    risk,
    via: { kind: 'type', name: 'Cold room' },
});

const review = (requirement: string, space: string, status: FulfilmentStatus): FulfilmentsRow => ({
    id: `${requirement} ${space}`,
    requirement,
    space,
    technicalSystem: null,
    application: null,
    host: null,
    equipment: null,
    dataStore: null,
    account: null,
    status,
    reviewedOn: '2026-12-10',
    reviewDays: 182,
    evidence: null,
    state: 'Active',
});

describe('audit per regime', () => {
    // judged per asset: one cold store reduced, the other open, by the review of the same requirement on each
    it('counts a risk reduced on an asset only when every reducing requirement is met there', () => {
        const door = row('door-risk');
        const result = audit(
            'iso',
            [door],
            [on(door, 'cs1'), on(door, 'cs2'), on(door, 'cs3')],
            [review('door', 'cs1', 'Fulfilled'), review('door', 'cs2', 'Partly')],
        );
        expect(result.reduced.map((r) => r.asset?.id)).toEqual(['cs1']);
        expect(result.open.map((r) => r.asset?.id)).toEqual(['cs2', 'cs3']);
        expect(result.open[1]?.requirements[0]?.status).toBeNull(); // never reviewed on cs3
    });

    it('keeps a risk open while its residual is not acceptable to the regime, however well it is met', () => {
        const strict = row('r', {
            regimes: [
                {
                    id: 'gdp',
                    name: 'GDP',
                    actionRequired: true,
                    residualAcceptable: false,
                    thresholds: { actionRpn: 80, actionSeverity: 8, acceptableRpn: 40 },
                },
            ],
        });
        const result = audit('gdp', [strict], [on(strict, 'cs1')], [review('door', 'cs1', 'Fulfilled')]);
        expect(result.reduced).toHaveLength(0);
        expect(result.open).toHaveLength(1);
    });

    it('groups an accepted risk apart, and leaves out the risks of other regimes', () => {
        const accepted = row('a', {
            treatment: 'Accept',
            accepted: { by: 'Head of IT', on: '2026-12-01', why: 'Headroom.' },
        });
        const other = row('o', { regimes: [] });
        const result = audit('iso', [accepted, other], [on(accepted, 'cs1'), on(other, 'cs1')], []);
        expect(result.accepted.map((r) => r.risk.id)).toEqual(['a']);
        expect(result.reduced.length + result.open.length).toBe(0);
    });
});
