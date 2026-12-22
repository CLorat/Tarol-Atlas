import { describe, expect, it } from 'vitest';
import { spec, type Names } from './firewallruletable';
import { pasteRows, place, plan, type Values } from './table/engine';

const names: Names = {
    firewalls: [{ id: 'fw', name: 'ham-fw-01' }],
    activeFirewalls: [],
    actions: [
        { id: 'Allow', name: 'Allow' },
        { id: 'Deny', name: 'Deny' },
    ],
    scopes: [
        { id: 'Any', name: 'Any' },
        { id: 'Outside', name: 'Outside (external)' },
    ],
    zones: [
        { id: 'ot', name: 'OT' },
        { id: 'srv', name: 'Server' },
    ],
    segments: [
        { id: 'vlan20', name: 'HAM VLAN 20' },
        { id: 'twin', name: 'Server' },
    ],
    interfaces: [{ id: 'scale', name: 'Scale to WMS' }],
    activeInterfaces: [],
};
const base: Values = {
    ...spec.blank,
    name: 'Scale to WMS',
    firewall: 'fw',
    from: { scope: 'InZone', id: 'ot' },
    to: { scope: 'InSegment', id: 'vlan20' },
    ports: '4305/tcp',
};

describe('the commands a changed rule cell sends', () => {
    it('sends Change with both sides as scope, zone and segment, and the rest as they are', () => {
        expect(plan(spec, base, { to: { scope: 'Any', id: null } }).map((p) => [p.request, p.body])).toEqual([
            [
                'changeFirewallRule',
                {
                    action: 'Allow',
                    sourceScope: 'InZone',
                    sourceZone: 'ot',
                    sourceSegment: null,
                    destinationScope: 'Any',
                    destinationZone: null,
                    destinationSegment: null,
                    ports: '4305/tcp',
                    purpose: null,
                },
            ],
        ]);
    });

    it('assigns the interfaces it serves by Serves, and keeps the firewall (no command moves a rule)', () => {
        expect(plan(spec, base, { serves: ['scale'], firewall: 'other' }).map((p) => p.request)).toEqual([
            'assignRuleInterfaces',
        ]);
    });

    it('puts a refusal of the source at From, of the destination at To', () => {
        expect(
            place(
                spec,
                { kind: 'invalid', errors: { sourceScope: ['FirewallRule.SourceUnclear'] } },
                'changeFirewallRule',
                {},
            ),
        ).toEqual({
            cells: { from: 'FirewallRule.SourceUnclear' },
        });
        expect(spec.columnOf('destinationSegment')).toBe('to');
    });
});

describe('a pasted rule export', () => {
    it('records rows: firewall by name, sides as Any, Outside, a zone or a segment', () => {
        const [row] = pasteRows(
            spec,
            [
                [
                    'Admins in',
                    'ham-fw-01',
                    'Allow',
                    'Outside (external)',
                    'HAM VLAN 20',
                    '22/tcp',
                    'Admin access',
                    'Scale to WMS',
                ],
            ],
            'name',
            names,
        );
        expect(row?.errors).toEqual({});
        expect(row?.draft).toEqual({
            name: 'Admins in',
            firewall: 'fw',
            action: 'Allow',
            from: { scope: 'Outside', id: null },
            to: { scope: 'InSegment', id: 'vlan20' },
            ports: '22/tcp',
            purpose: 'Admin access',
            serves: ['scale'],
        });
        expect(spec.missing({ ...spec.blank, ...row?.draft })).toEqual([]);
    });

    it('refuses a side that names a zone and a segment alike, or nothing known', () => {
        const [row] = pasteRows(spec, [['Server', 'Lab']], 'from', names);
        expect(row?.errors).toEqual({ from: 'table.ambiguous', to: 'table.noSide' });
    });
});
