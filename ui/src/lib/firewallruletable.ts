/**
 * The firewall rules as a table (D-125, the owner's T-2: "firewall rules with paste"): their columns and the commands that
 * own them, on the shared rules of `table/engine.ts`. The name by *Rename*; action, from, to, ports and purpose together by
 * *Change*; the interfaces it serves by *Serves*. From and to are one cell each: *Any*, *Outside*, a zone or a segment by
 * name, as the model's scope and its zone or segment allow exactly one. The firewall it is on can't change (no command). A
 * new row is *Record a rule* once name, firewall, action, from and to are in, so a rule export pastes in as rows.
 */
import type { FirewallRuleDetails, FirewallRulesRow, RuleScope } from './api';
import {
    choiceColumn,
    lookupColumn,
    multiColumn,
    nameOf,
    pick,
    plainColumn,
    textColumn,
    type ColumnSpec,
    type Option,
    type Parsed,
    type TableSpec,
    type Values,
} from './table/engine';

/** One side of a rule: anywhere, outside, a zone or a segment (by its id). */
export interface Side {
    readonly scope: RuleScope;
    readonly id: string | null;
}

/** What names in the cells are matched against. */
export interface Names {
    readonly firewalls: readonly Option[];
    readonly activeFirewalls: readonly Option[];
    readonly actions: readonly Option[];
    /** *Any* and *Outside*, by their text. */
    readonly scopes: readonly Option[];
    readonly zones: readonly Option[];
    readonly segments: readonly Option[];
    readonly interfaces: readonly Option[];
    readonly activeInterfaces: readonly Option[];
}

const fold = (s: string): string => s.trim().toLocaleLowerCase();

/** A side by its text: *Any* or *Outside* (their text or member), else a zone's or a segment's name. */
export function parseSide(text: string, names: Names): Parsed {
    const t = fold(text);
    if (!t) return { ok: false, code: 'table.required' };
    const scope = names.scopes.find((s) => fold(s.name) === t || fold(s.id) === t);
    if (scope) return { ok: true, value: { scope: scope.id as RuleScope, id: null } satisfies Side };
    const zones = names.zones.filter((z) => fold(z.name) === t);
    const segments = names.segments.filter((s) => fold(s.name) === t);
    if (zones.length + segments.length > 1) return { ok: false, code: 'table.ambiguous' };
    if (zones[0]) return { ok: true, value: { scope: 'InZone', id: zones[0].id } satisfies Side };
    if (segments[0]) return { ok: true, value: { scope: 'InSegment', id: segments[0].id } satisfies Side };
    return { ok: false, code: 'table.noSide' };
}

function sideText(side: unknown, names: Names): string {
    const s = side as Side | null;
    if (!s) return '';
    if (s.scope === 'InZone') return nameOf(names.zones, s.id);
    if (s.scope === 'InSegment') return nameOf(names.segments, s.id);
    return nameOf(names.scopes, s.scope);
}

/** The model's three fields of a side (`sourceScope`, `sourceZone`, `sourceSegment`). */
export function sideFields(prefix: 'source' | 'destination', side: Side | null): Record<string, unknown> {
    return {
        [`${prefix}Scope`]: side?.scope ?? null,
        [`${prefix}Zone`]: side?.scope === 'InZone' ? side.id : null,
        [`${prefix}Segment`]: side?.scope === 'InSegment' ? side.id : null,
    };
}

const side = (key: 'from' | 'to', label: string): ColumnSpec<Names> => ({
    key,
    label,
    editor: 'lookup',
    width: '9rem',
    options: (n) => [...n.scopes, ...n.zones, ...n.segments],
    text: (v, n) => sideText(v[key], n),
    parse: parseSide,
});

/** The table's columns, in order. */
export const columns: readonly ColumnSpec<Names>[] = [
    textColumn<Names>('name', 'field.FirewallRule.name', true, { width: '12rem' }),
    // no command moves a rule to another firewall: fixed once recorded
    lookupColumn<Names>(
        'firewall',
        'field.FirewallRule.firewall',
        (n) => n.firewalls,
        (n) => n.activeFirewalls,
        true,
        {
            fixed: true,
        },
    ),
    choiceColumn<Names>(
        'action',
        'field.FirewallRule.action',
        (n) => n.actions,
        (n) => n.actions,
        true,
    ),
    side('from', 'field.FirewallRule.sourceScope'),
    side('to', 'field.FirewallRule.destinationScope'),
    textColumn<Names>('ports', 'field.FirewallRule.ports', false),
    textColumn<Names>('purpose', 'field.FirewallRule.purpose', false, { width: '14rem', wrap: true }),
    multiColumn<Names>(
        'serves',
        'field.FirewallRule.serves',
        (n) => n.interfaces,
        (n) => n.activeInterfaces,
    ),
];

const changeBody = (v: Values): Record<string, unknown> => ({
    action: v['action'],
    ...sideFields('source', v['from'] as Side | null),
    ...sideFields('destination', v['to'] as Side | null),
    ports: v['ports'],
    purpose: v['purpose'],
});

/** The firewall rules table. */
export const spec: TableSpec<Names> = {
    columns,
    blank: { name: '', firewall: null, action: 'Allow', from: null, to: null, ports: null, purpose: null, serves: [] },
    commands: [
        { request: 'renameFirewallRule', columns: ['name'], body: (v) => pick(v, ['name']) },
        { request: 'changeFirewallRule', columns: ['action', 'from', 'to', 'ports', 'purpose'], body: changeBody },
        { request: 'assignRuleInterfaces', columns: ['serves'], body: (v) => pick(v, ['serves']) },
    ],
    create: {
        request: 'recordFirewallRule',
        columns: columns.map((c) => c.key),
        body: (v) => ({ ...pick(v, ['name', 'firewall', 'serves']), ...changeBody(v) }),
    },
    aggregate: {
        id: 'firewallRule',
        view: 'firewallRuleDetails',
        retire: 'removeFirewallRule',
        route: '/firewall-rules',
        ending: 'remove',
    },
    ofView: (v) => valuesOfView(v as unknown as FirewallRuleDetails),
    missing: (v) => {
        const out: string[] = [];
        if (!(v['name'] as string).trim()) out.push('name');
        if (!v['firewall']) out.push('firewall');
        if (!v['from']) out.push('from');
        if (!v['to']) out.push('to');
        return out;
    },
    columnOf: (path) => {
        if (/^source(Scope|Zone|Segment)$/.test(path)) return 'from';
        if (/^destination(Scope|Zone|Segment)$/.test(path)) return 'to';
        return plainColumn(spec, path);
    },
};

const sideOf = (scope: RuleScope, zone: string | null, segment: string | null): Side => ({
    scope,
    id: scope === 'InZone' ? zone : scope === 'InSegment' ? segment : null,
});

/** A list row's values. */
export function valuesOfRow(r: FirewallRulesRow): Values {
    return {
        name: r.name,
        firewall: r.firewall,
        action: r.action,
        from: sideOf(r.sourceScope, r.sourceZone, r.sourceSegment),
        to: sideOf(r.destinationScope, r.destinationZone, r.destinationSegment),
        ports: r.ports,
        purpose: r.purpose,
        serves: r.serves,
    };
}

/** A view's values: what an edit starts from. */
export function valuesOfView(v: FirewallRuleDetails): Values {
    return valuesOfRow(v);
}
