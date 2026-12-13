// What a spreadsheet would do to the landscape (D-70, D-72): for one kind of item, the file's columns mapped to its fields,
// each line matched to an item by name and checked as the backend would check it. The preview shows the result line by
// line: new, changed (field by field), unchanged, or what is wrong with it. Nothing is written here; the apply step (D-71)
// turns the planned lines into the model's commands. Pure functions over the snapshot, unit-tested in plan.test.ts.
import { check, type Rule } from '@clorat/tarol-svelte';
import { rules } from '../api';
import type { Snapshot } from '../landscape';
import { en } from '../tarol/messages';
import type { Table } from './csv';

/** The kinds a file can bring, in the order they depend on each other: a team names its people, a system its team. */
export const importKinds = ['people', 'teams', 'systems', 'components', 'hosts'] as const;
export type ImportKind = (typeof importKinds)[number];

/** A field's value as the plan compares it: a text, an enum member, an item's id, or several ids; `null` when empty. */
export type Value = string | readonly string[] | null;

/** What is wrong with one cell or one line; the codes are the backend's (`Length`, `Pattern`, `Email`) or the import's. */
export interface LineError {
    /** The field, or `null` for the line as a whole (`duplicate`). */
    readonly field: string | null;
    /** `Required`, `Length`, `Pattern`, `Email` (the backend's rules), `choice` (no such option), `reference` (no such item),
     * `duplicate` (the file names the item twice). */
    readonly code: string;
    /** The cell as written, for the message. */
    readonly value?: string;
}

/** One field that changes on an item that exists: its value before and after, as shown. */
export interface FieldChange {
    readonly field: string;
    readonly from: string;
    readonly to: string;
}

/** One line of the file, planned. */
export interface PlannedLine {
    readonly line: number;
    readonly status: 'new' | 'changed' | 'unchanged' | 'error';
    /** The item's name as the line gives it (for a component, `system/name`). */
    readonly name: string;
    /** The matched item's id, when one exists. */
    readonly id?: string;
    /** The line's values by field, the empty cells left out (an empty cell keeps what is there). */
    readonly values: Readonly<Record<string, Value>>;
    readonly changes: readonly FieldChange[];
    /** For a matched item, the values the preview compared each changing field with (D-71: apply checks they still hold);
     * a description not read yet is left out. */
    readonly expected?: Readonly<Record<string, Value>>;
    readonly errors: readonly LineError[];
}

/** The plan for a file: its lines and how many of each. */
export interface Plan {
    readonly lines: readonly PlannedLine[];
    readonly counts: Readonly<Record<PlannedLine['status'], number>>;
}

/** A field a file can fill. */
export interface ImportField {
    readonly key: string;
    /** `always`: every line needs it (it names the item); `new`: a new item needs it; `optional`. */
    readonly need: 'always' | 'new' | 'optional';
    /** How a cell is read: as text checked by the command's rules, as one of an enum's members, or as items named. */
    readonly type:
        | { readonly kind: 'text'; readonly rules: readonly Rule[] }
        | {
              readonly kind: 'choice';
              readonly enum: string;
              readonly values: readonly string[];
              readonly aliases?: Readonly<Record<string, string>>;
          }
        | {
              readonly kind: 'ref' | 'refs';
              readonly of: (s: Snapshot) => readonly { readonly id: string; readonly name: string }[];
          };
    /** Other column names it is known by, besides its key and its labels (lower case). */
    readonly aliases?: readonly string[];
}

interface Existing {
    readonly id: string;
    /** The match key: the name, or `system id/name` for a component. */
    readonly key: string;
    /** The current values of the fields the file can change, as the plan compares them. */
    readonly current: Readonly<Record<string, Value>>;
}

interface KindDefinition {
    /** The aggregate, for the generated field labels (`field.<Aggregate>.<key>`). */
    readonly aggregate: string;
    readonly fields: readonly ImportField[];
    /** The items a line can match: those in use (a retired name is free again, D-13). */
    readonly existing: (s: Snapshot) => readonly Existing[];
    /** A line's match key from its values (`null` when the naming fields are missing). */
    readonly keyOf: (values: Readonly<Record<string, Value>>) => string | null;
    /** A line's name as shown. */
    readonly nameOf: (values: Readonly<Record<string, Value>>, s: Snapshot) => string;
}

const active = <T extends { readonly state: string }>(rows: readonly T[], gone: readonly string[]): T[] =>
    rows.filter((r) => !gone.includes(r.state));
const named = (rows: readonly { readonly id: string; readonly name: string }[]) =>
    rows.map((r) => ({ id: r.id, name: r.name }));
const people = (s: Snapshot) => named(active(s.people, ['Left']));
const teams = (s: Snapshot) => named(active(s.teams, ['Disbanded']));
const systems = (s: Snapshot) => named(active(s.systems, ['Retired']));
const hosts = (s: Snapshot) => named(active(s.hosts, ['Decommissioned']));
const lower = (v: Value): string => (typeof v === 'string' ? v.toLowerCase() : '');
const text = (r: readonly Rule[] | undefined): ImportField['type'] => ({ kind: 'text', rules: r ?? [] });
const need = ['Normal', 'High', 'VeryHigh'] as const;

const kinds: Readonly<Record<ImportKind, KindDefinition>> = {
    people: {
        aggregate: 'Person',
        fields: [
            { key: 'name', need: 'always', type: text(rules.addPerson.name), aliases: ['person', 'full name'] },
            {
                key: 'mail',
                need: 'optional',
                type: text(rules.addPerson.mail),
                aliases: ['email', 'e-mail', 'mail address'],
            },
            { key: 'phone', need: 'optional', type: text(rules.addPerson.phone), aliases: ['telephone', 'telefon'] },
            {
                key: 'login',
                need: 'optional',
                type: text(rules.addPerson.login),
                aliases: ['user', 'username', 'account'],
            },
        ],
        existing: (s) =>
            active(s.people, ['Left']).map((p) => ({
                id: p.id,
                key: p.name.toLowerCase(),
                current: { name: p.name, mail: p.mail, phone: p.phone, login: p.login },
            })),
        keyOf: (v) => (typeof v['name'] === 'string' ? lower(v['name']) : null),
        nameOf: (v) => (typeof v['name'] === 'string' ? v['name'] : ''),
    },
    teams: {
        aggregate: 'Team',
        fields: [
            { key: 'name', need: 'always', type: text(rules.formTeam.name), aliases: ['team'] },
            { key: 'description', need: 'optional', type: text(rules.formTeam.description) },
            { key: 'mail', need: 'optional', type: text(rules.formTeam.mail), aliases: ['email', 'e-mail'] },
            { key: 'chat', need: 'optional', type: text(rules.formTeam.chat), aliases: ['channel', 'slack', 'teams'] },
            { key: 'phone', need: 'optional', type: text(rules.formTeam.phone), aliases: ['telephone', 'telefon'] },
            { key: 'members', need: 'optional', type: { kind: 'refs', of: people }, aliases: ['people', 'mitglieder'] },
        ],
        existing: (s) =>
            active(s.teams, ['Disbanded']).map((x) => ({
                id: x.id,
                key: x.name.toLowerCase(),
                current: { name: x.name, mail: x.mail, chat: x.chat, phone: x.phone, members: [...x.members].sort() },
            })),
        keyOf: (v) => (typeof v['name'] === 'string' ? lower(v['name']) : null),
        nameOf: (v) => (typeof v['name'] === 'string' ? v['name'] : ''),
    },
    systems: {
        aggregate: 'SoftwareSystem',
        fields: [
            {
                key: 'name',
                need: 'always',
                type: text(rules.planSystem.name),
                aliases: ['system', 'application', 'anwendung'],
            },
            {
                key: 'team',
                need: 'optional',
                type: { kind: 'ref', of: teams },
                aliases: ['owner', 'owner team', 'verantwortlich'],
            },
            { key: 'description', need: 'optional', type: text(rules.planSystem.description) },
            ...(
                [
                    ['confidentiality', ['vertraulichkeit', 'c']],
                    ['integrity', ['integrität', 'i']],
                    ['availability', ['verfügbarkeit', 'a']],
                ] as const
            ).map(([key, aliases]): ImportField => ({
                key,
                aliases,
                need: 'new',
                type: {
                    kind: 'choice',
                    enum: 'ProtectionNeed',
                    values: need,
                    aliases: { '1': 'Normal', '2': 'High', '3': 'VeryHigh' },
                },
            })),
            {
                key: 'environment',
                need: 'new',
                type: {
                    kind: 'choice',
                    enum: 'EnvironmentKind',
                    values: ['Production', 'QaTest', 'Development'],
                    aliases: { prod: 'Production', qa: 'QaTest', test: 'QaTest', dev: 'Development' },
                },
                aliases: ['stage', 'umgebung'],
            },
        ],
        existing: (s) =>
            active(s.systems, ['Retired']).map((x) => ({
                id: x.id,
                key: x.name.toLowerCase(),
                current: {
                    name: x.name,
                    team: x.team,
                    confidentiality: x.confidentiality,
                    integrity: x.integrity,
                    availability: x.availability,
                    environment: x.environment,
                },
            })),
        keyOf: (v) => (typeof v['name'] === 'string' ? lower(v['name']) : null),
        nameOf: (v) => (typeof v['name'] === 'string' ? v['name'] : ''),
    },
    components: {
        aggregate: 'Component',
        fields: [
            { key: 'system', need: 'always', type: { kind: 'ref', of: systems }, aliases: ['application'] },
            { key: 'name', need: 'always', type: text(rules.addComponent.name), aliases: ['component', 'komponente'] },
            {
                key: 'kind',
                need: 'new',
                type: {
                    kind: 'choice',
                    enum: 'ComponentKind',
                    values: ['Webapp', 'Service', 'Database', 'Share', 'Queue', 'External'],
                },
                aliases: ['type', 'typ', 'art'],
            },
            { key: 'description', need: 'optional', type: text(rules.addComponent.description) },
            { key: 'host', need: 'optional', type: { kind: 'ref', of: hosts }, aliases: ['server', 'runs on', 'vm'] },
        ],
        existing: (s) =>
            active(s.components, ['Decommissioned']).map((c) => ({
                id: c.id,
                key: `${c.system}/${c.name.toLowerCase()}`,
                current: { system: c.system, name: c.name, kind: c.kind, host: c.host },
            })),
        keyOf: (v) =>
            typeof v['system'] === 'string' && typeof v['name'] === 'string'
                ? `${v['system']}/${lower(v['name'])}`
                : null,
        nameOf: (v, s) => {
            const system = s.systems.find((x) => x.id === v['system'])?.name ?? '';
            return `${system}/${typeof v['name'] === 'string' ? v['name'] : ''}`;
        },
    },
    hosts: {
        aggregate: 'Host',
        fields: [
            {
                key: 'name',
                need: 'always',
                type: text(rules.registerHost.name),
                aliases: ['host', 'hostname', 'server', 'fqdn'],
            },
            {
                key: 'kind',
                need: 'new',
                type: {
                    kind: 'choice',
                    enum: 'HostKind',
                    values: ['Physical', 'Virtual', 'Cloud', 'Appliance'],
                    aliases: { vm: 'Virtual' },
                },
                aliases: ['type', 'typ', 'art'],
            },
            {
                key: 'team',
                need: 'optional',
                type: { kind: 'ref', of: teams },
                aliases: ['owner', 'owner team', 'verantwortlich'],
            },
            { key: 'description', need: 'optional', type: text(rules.registerHost.description) },
        ],
        existing: (s) =>
            active(s.hosts, ['Decommissioned']).map((h) => ({
                id: h.id,
                key: h.name.toLowerCase(),
                current: { name: h.name, kind: h.kind, team: h.team },
            })),
        keyOf: (v) => (typeof v['name'] === 'string' ? lower(v['name']) : null),
        nameOf: (v) => (typeof v['name'] === 'string' ? v['name'] : ''),
    },
};

// The model's German labels of the fields and choices a file can bring, so a German Excel's headers and cells are read.
// Written out here and not taken from the generated German messages: those share a module with the English texts the main
// chunk loads, and taking one label would put the whole German table into it. plan.test.ts checks them against the model.
export const germanFields: Readonly<Record<string, readonly string[]>> = {
    name: ['Name', 'Hostname'],
    description: ['Beschreibung'],
    mail: ['E-Mail'],
    phone: ['Telefon'],
    login: ['Anmeldename'],
    chat: ['Chat'],
};
export const germanChoices: Readonly<Record<string, string>> = {
    Normal: 'Normal',
    High: 'Hoch',
    VeryHigh: 'Sehr hoch',
    Production: 'Produktion',
    QaTest: 'QS/Test',
    Development: 'Entwicklung',
    Webapp: 'Web-Anwendung',
    Service: 'Dienst (API, Worker, Batch)',
    Database: 'Datenbank',
    Share: 'Dateifreigabe',
    Queue: 'Queue',
    External: 'Extern (SaaS, Partner-API)',
    Physical: 'Physischer Server',
    Virtual: 'Virtuelle Maschine',
    Cloud: 'Cloud-Instanz',
    Appliance: 'Appliance',
};

/** The fields a kind's file can fill, naming fields first. */
export function fieldsOf(kind: ImportKind): readonly ImportField[] {
    return kinds[kind].fields;
}

/** A field's label: the model's (`field.<Aggregate>.<key>`) when it has one. */
export function fieldLabel(
    kind: ImportKind,
    field: string,
    messages: Readonly<Record<string, string>> = en,
): string | undefined {
    return messages[`field.${kinds[kind].aggregate}.${field}`];
}

// letters and digits only, lower case: "Very high", "very_high" and "VeryHigh" read the same
const fold = (v: string): string => v.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/** The column each field takes by default: the first whose name is the field's key, one of its labels or an alias. */
export function guessMapping(kind: ImportKind, headers: readonly string[]): Record<string, number | null> {
    const folded = headers.map(fold);
    const used = new Set<number>();
    const mapping: Record<string, number | null> = {};
    for (const f of kinds[kind].fields) {
        const names = [f.key, fieldLabel(kind, f.key, en), ...(germanFields[f.key] ?? []), ...(f.aliases ?? [])]
            .filter((n): n is string => n !== undefined)
            .map(fold);
        const at = folded.findIndex((h, i) => !used.has(i) && names.includes(h));
        mapping[f.key] = at >= 0 ? at : null;
        if (at >= 0) used.add(at);
    }
    return mapping;
}

/** Reads one choice: its member's name, its English or German label, or an alias, any case and spacing. */
export function readChoice(field: Extract<ImportField['type'], { kind: 'choice' }>, cell: string): string | null {
    const c = fold(cell);
    for (const v of field.values) {
        const labels = [v, en[`enum.${field.enum}.${v}`], germanChoices[v]].filter((x): x is string => x !== undefined);
        if (labels.some((l) => fold(l) === c)) return v;
    }
    const alias = Object.entries(field.aliases ?? {}).find(([a]) => fold(a) === c);
    return alias ? alias[1] : null;
}

// several names in one cell: separated by `;`, `,` or a line break
const split = (cell: string): string[] =>
    cell
        .split(/[;,\n]/)
        .map((x) => x.trim())
        .filter((x) => x !== '');

const same = (a: Value, b: Value): boolean =>
    a === null || b === null || typeof a === 'string' || typeof b === 'string'
        ? a === b
        : a.length === b.length && a.every((x, i) => x === b[i]);

/** How {@link planImport} shows values and what it knows beyond the snapshot. */
export interface PlanOptions {
    /** A value as the preview shows it (a choice by its label, an item by its name). */
    readonly show?: (field: ImportField, value: Value) => string;
    /** The matched items' descriptions, read from their details (the lists carry none): a description is compared with
     * them; one not read yet counts as a change, from "?". */
    readonly descriptions?: ReadonlyMap<string, string | null>;
    /** Values read from items' details after the lists were (an item someone changed since, D-71): they take the place of
     * the list's values for those items, until the lists catch up. */
    readonly fresher?: ReadonlyMap<string, Readonly<Record<string, Value>>>;
}

/**
 * Plans a file for one kind. `mapping` names each field's column (`null`: not in the file). Each line is matched to an item
 * in use by its name (a component by its system and name, case ignored); an empty cell keeps the item's value (D-70); a
 * line naming an item a line above already named is an error, as is a cell the backend would refuse (its rules), a choice
 * that isn't one, an item named that doesn't exist, and a field a new item needs left empty (D-72).
 */
export function planImport(
    kind: ImportKind,
    table: Table,
    mapping: Readonly<Record<string, number | null>>,
    s: Snapshot,
    options: PlanOptions = {},
): Plan {
    const show =
        options.show ??
        ((_: ImportField, v: Value) => (v === null || typeof v === 'string' ? (v ?? '') : v.join(', ')));
    const descriptions = options.descriptions ?? new Map<string, string | null>();
    const fresher = options.fresher ?? new Map<string, Readonly<Record<string, Value>>>();
    const def = kinds[kind];
    const existing = new Map(def.existing(s).map((e) => [e.key, e]));
    const seen = new Set<string>();
    const lines = table.rows.map((row): PlannedLine => {
        const values: Record<string, Value> = {};
        const errors: LineError[] = [];
        for (const f of def.fields) {
            const at = mapping[f.key];
            const cell = at === null || at === undefined ? '' : (row.cells[at] ?? '');
            if (cell === '') continue;
            const t = f.type;
            if (t.kind === 'text') {
                const code = check(cell, t.rules);
                if (code) errors.push({ field: f.key, code, value: cell });
                else values[f.key] = cell;
            } else if (t.kind === 'choice') {
                const v = readChoice(t, cell);
                if (v) values[f.key] = v;
                else errors.push({ field: f.key, code: 'choice', value: cell });
            } else {
                const items = t.of(s);
                const names = t.kind === 'ref' ? [cell] : split(cell);
                const ids: string[] = [];
                for (const n of names) {
                    const hit = items.find((i) => i.name.toLowerCase() === n.toLowerCase());
                    if (hit) ids.push(hit.id);
                    else errors.push({ field: f.key, code: 'reference', value: n });
                }
                if (ids.length === names.length)
                    values[f.key] = t.kind === 'ref' ? (ids[0] ?? null) : [...new Set(ids)].sort();
            }
        }
        const key = def.keyOf(values);
        const listed = key === null ? undefined : existing.get(key);
        const match = listed ? { ...listed, current: { ...listed.current, ...fresher.get(listed.id) } } : undefined;
        for (const f of def.fields) {
            const missing = values[f.key] === undefined && !errors.some((e) => e.field === f.key);
            if (missing && (f.need === 'always' || (f.need === 'new' && !match)))
                errors.push({ field: f.key, code: 'Required' });
        }
        if (key !== null && seen.has(key)) errors.push({ field: null, code: 'duplicate' });
        if (key !== null) seen.add(key);
        const changes: FieldChange[] = [];
        const expected: Record<string, Value> = {};
        if (match) {
            for (const f of def.fields) {
                const to = values[f.key];
                // the naming fields matched it (case ignored): they are not changes
                if (to === undefined || f.need === 'always') continue;
                const known = f.key === 'description' ? descriptions.has(match.id) : f.key in match.current;
                if (f.key === 'description' && !known) {
                    changes.push({ field: f.key, from: '?', to: show(f, to) });
                    continue;
                }
                if (!known) continue;
                const from = (f.key === 'description' ? descriptions.get(match.id) : match.current[f.key]) ?? null;
                if (!same(from, to)) {
                    changes.push({ field: f.key, from: show(f, from), to: show(f, to) });
                    expected[f.key] = from;
                }
            }
        }
        const status = errors.length > 0 ? 'error' : !match ? 'new' : changes.length > 0 ? 'changed' : 'unchanged';
        return {
            line: row.line,
            status,
            name: def.nameOf(values, s) || (row.cells[mapping['name'] ?? -1] ?? ''),
            ...(match ? { id: match.id, expected } : {}),
            values,
            changes,
            errors,
        };
    });
    const counts = { new: 0, changed: 0, unchanged: 0, error: 0 };
    for (const l of lines) counts[l.status]++;
    return { lines, counts };
}
