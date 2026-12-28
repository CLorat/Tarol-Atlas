/**
 * What an import would do, before it does anything (D-146): each row matched against what Atlas has, every name looked up,
 * every input checked with the model's own rules, and the commands in the order they can run. What the server's guards ask
 * beyond one input (a virtual machine needs its host) is only decided when a command is sent.
 */
import { rules } from '../api';
import { check, type Rule } from '@clorat/tarol-svelte';
import {
    fold,
    shapeOf,
    type FieldType,
    type Input,
    type Problem,
    type Ref,
    type Row,
    type Rows,
    type Value,
} from './rows';
import { ended, topics, type Topic } from './topics';

/** Where a name leads: to an item Atlas has, or to a row that will be one. */
export type Target = { readonly id: string } | { readonly row: string };
export type Resolved = string | number | boolean | null | Target | readonly (string | Target)[];

/** One command to send. */
export interface Step {
    /** Its idempotency key: sent again after a lost answer, it is not carried out twice. */
    readonly key: string;
    /** The row it comes from. */
    readonly row: Row;
    readonly command: string;
    readonly input: Readonly<Record<string, Resolved>>;
    /** The row whose item it creates. */
    readonly makes?: string;
}

export interface Plan {
    readonly steps: readonly Step[];
    readonly problems: readonly Problem[];
    /** Rows the workbook's own check marks though nothing is wrong here: worth a look, no obstacle. */
    readonly remarks: readonly Problem[];
    /** Rows of items Atlas already has. */
    readonly there: readonly Row[];
}

/** Atlas's lists by their request, each whole; a view as a list of one. */
export type Lists = Readonly<Record<string, readonly Readonly<Record<string, unknown>>[]>>;

export const rowKey = (row: Row): string => `${row.sheet}!${row.row}`;

interface Command {
    readonly command: string;
    readonly input: Input;
}
/** A row as commands: the one that creates its item, then those that say more about it. */
interface Draft {
    readonly row: Row;
    readonly name?: string;
    readonly create?: Command;
    readonly more: readonly Command[];
    /** A filled input no command would take, by its path, and what to say about it. */
    readonly wrong?: readonly [path: string, code: string] | undefined;
}

const isRef = (v: unknown): v is Ref => typeof v === 'object' && v !== null && 'entity' in v;
const text = (v: Value | undefined): string => (isRef(v) ? v.name : typeof v === 'string' ? v : '');

function pick(input: Input, keep: (field: string) => boolean): Input {
    return Object.fromEntries(Object.entries(input).filter(([field]) => keep(field)));
}

/** The commands a row stands for: planned instead of added, below a parent, operational, accepted instead of treated. */
export function draft(row: Row): Draft {
    const { topic } = row;
    const inputs = new Map(row.inputs);
    const take = (command: string): Input | undefined => {
        const input = inputs.get(command);
        inputs.delete(command);
        return input;
    };
    const filled = take(topic.create) ?? {};
    const key = topic.under ? ('code' in filled ? filled['code'] : filled['name']) : topic.name && filled[topic.name];
    const name = topic.under ? `${text(filled[topic.under])}/${text(key)}` : text(key);
    let command = topic.create;
    let input = filled;

    if (topic.entity === 'ScopeExclusion') {
        const site = take('ExcludeSite');
        return { row, create: { command: site ? 'ExcludeSite' : command, input: { ...input, ...site } }, more: [] };
    }
    const more: Command[] = [];
    let wrong: Draft['wrong'];
    if (topic.below) {
        const below = take(topic.below[0]);
        if (below) {
            command = topic.below[0];
            input = { ...input, ...below };
        }
    }
    if (row.choices.get('zustand') === 'Geplant') {
        const planned = command.replace(/^Add/, 'Plan');
        // a part of a technical system can only be added in use
        if (shapeOf(planned)) command = planned;
        else wrong = ['wahl.zustand', 'import.notPlanned'];
    }
    if (topic.entity === 'Team' && input['lead'] !== undefined) {
        // a role leads a team and a team owns the role: the lead follows once both are there
        more.push({ command: 'ChangeTeam', input: pick(input, (f) => f !== 'name' && f !== 'partOf') });
        input = pick(input, (f) => f !== 'lead');
    }
    if (topic.entity === 'ManagementRole' && row.choices.get('rollenart') === 'Operativ') {
        command = 'EstablishOperationalRole';
        input = { ...input, ...take('ChangeRoleOwner') };
    }
    if (topic.entity === 'Requirement' && input['source'] === 'Treatment') command = 'RecordTreatmentRequirement';
    if (topic.entity === 'Objective') {
        const outcome = take('AchieveObjective') ?? {};
        const state = row.choices.get('stand');
        if (state === 'Erreicht') more.push({ command: 'AchieveObjective', input: outcome });
        else if (state === 'Verfehlt') more.push({ command: 'MissObjective', input: outcome });
        else if ('outcome' in outcome) wrong = ['AchieveObjective.outcome', 'import.outcome'];
    }
    if (topic.entity === 'Risk' && inputs.has('AcceptRisk')) inputs.delete('TreatRisk');
    for (const [also, given] of inputs) more.push({ command: also, input: given });
    // a command below a parent takes its place from it, a treatment requirement its source: those inputs it doesn't have
    const shape = shapeOf(command);
    if (shape) input = pick(input, (f) => f in shape.fields || f in shape.params);
    return { row, ...(name && name !== '/' ? { name } : {}), create: { command, input }, more, wrong };
}

/** The input naming the item a command is about, for a topic's further commands (`host` of `SetHostType`). */
export function subjectOf(command: string, topic: Topic): string | undefined {
    return Object.entries(shapeOf(command)?.params ?? {}).find(([, type]) => type.id === topic.entity)?.[0];
}

// needed by rows that come later in the same import: what a type allows is asked when an item gets it
const atOnce = new Set(['SetSpaceTypeRack', 'SetTechnicalSystemIsoRelevance']);

const allRules = rules as unknown as Readonly<Record<string, Readonly<Record<string, readonly Rule[]>>>>;

/** How Atlas's row of a list is named in the workbook. */
function nameIn(topic: Topic, item: Readonly<Record<string, unknown>>): string {
    const of = (field: string): string => {
        const value = item[field];
        return typeof value === 'string' ? value : '';
    };
    if (topic.under) return `${of(`${topic.under}Name`)}/${of(topic.under === 'regime' ? 'code' : 'name')}`;
    return topic.name ? of(topic.name) : '';
}

/**
 * The plan of a workbook against what Atlas has. An item Atlas already has is left as it is, unless `again` asks to send
 * the row's further commands (its columns beyond the creating command) once more: that finishes an import that stopped.
 */
export function plan(
    read: Rows,
    lists: Lists,
    options: { readonly again?: boolean; readonly key?: () => string } = {},
): Plan {
    const key = options.key ?? (() => crypto.randomUUID());
    const problems: Problem[] = [...read.problems];
    const drafts = read.rows.map(draft);
    const at = (row: Row, header: string | undefined, code: string, params?: Problem['params']): void => {
        // a cell that can't be read is said once, not also as missing
        if (header && problems.some((p) => p.sheet === row.sheet && p.row === row.row && p.column === header)) return;
        problems.push({
            sheet: row.sheet,
            row: row.row,
            ...(header ? { column: header } : {}),
            code,
            ...(params ? { params } : {}),
        });
    };

    // names: what Atlas has, then what the workbook adds
    const inAtlas = new Map<string, Map<string, string[]>>();
    const inFile = new Map<string, Map<string, string[]>>();
    const add = (index: Map<string, Map<string, string[]>>, entity: string, name: string, to: string): string[] => {
        const names = index.get(entity) ?? new Map<string, string[]>();
        index.set(entity, names);
        const found = names.get(fold(name)) ?? [];
        names.set(fold(name), [...found, to]);
        return found;
    };
    const current = (topic: Topic) =>
        (topic.list ? (lists[topic.list] ?? []) : []).filter((item) => !ended.has(String(item['state'])));
    for (const topic of topics) {
        if (!topic.name && !topic.under) continue;
        for (const item of current(topic)) add(inAtlas, topic.entity, nameIn(topic, item), String(item['id']));
    }
    const headerOf = (row: Row, command: string, field: string): string | undefined =>
        row.headers.get(`${command}.${field}`) ??
        row.headers.get(`${row.topic.create}.${field}`) ??
        [...row.headers].find(([path]) => path.endsWith(`.${field}`))?.[1];
    for (const d of drafts) {
        if (d.name === undefined || (!d.row.topic.name && !d.row.topic.under)) continue;
        const before = add(inFile, d.row.topic.entity, d.name, rowKey(d.row))[0];
        if (before === undefined) continue;
        const field = d.row.topic.name ?? (d.row.topic.under === 'regime' ? 'code' : 'name');
        at(d.row, headerOf(d.row, d.row.topic.create, field), 'import.twice', { value: d.name, first: before });
    }

    const lookUp = (ref: Ref): readonly Target[] => {
        const ids = inAtlas.get(ref.entity)?.get(fold(ref.name));
        if (ids) return ids.map((id) => ({ id }));
        return (inFile.get(ref.entity)?.get(fold(ref.name)) ?? []).map((row) => ({ row }));
    };

    // which rows Atlas already has
    const known = new Map<string, string>();
    for (const d of drafts) {
        const { topic } = d.row;
        const input = d.row.inputs.get(topic.create) ?? {};
        if (topic.view) {
            const one = lists[topic.view]?.[0];
            if (one?.['name']) known.set(rowKey(d.row), String(one['id']));
        } else if (topic.partOf) {
            const whole = input[topic.partOf];
            const found = isRef(whole) ? lookUp(whole)[0] : undefined;
            if (found && 'id' in found) known.set(rowKey(d.row), found.id);
        } else if (topic.same) {
            const wanted = topic.same.map((field) => {
                const value = input[field] ?? null;
                if (!isRef(value)) return value;
                const found = lookUp(value)[0];
                return found && 'id' in found ? found.id : undefined;
            });
            const equal = (a: unknown, b: unknown): boolean =>
                typeof a === 'string' && typeof b === 'string' ? fold(a) === fold(b) : (a ?? null) === b;
            const found = wanted.includes(undefined)
                ? undefined
                : current(topic).find((item) => topic.same?.every((field, i) => equal(item[field], wanted[i])));
            if (found) known.set(rowKey(d.row), String(found['id']));
        } else if (d.name !== undefined) {
            const id = inAtlas.get(topic.entity)?.get(fold(d.name))?.[0];
            if (id !== undefined) known.set(rowKey(d.row), id);
        }
    }

    const resolve = (row: Row, header: string | undefined, ref: Ref): Target | undefined => {
        const found = lookUp(ref);
        if (found.length === 1) return found[0];
        at(row, header, found.length > 1 ? 'import.ambiguous' : 'import.unknownName', { value: ref.name });
        return undefined;
    };
    /** A command's whole input: every name looked up, every value checked by the model's rules. */
    const step = (row: Row, { command, input }: Command, subject?: string, makes?: string): Step => {
        const shape = shapeOf(command);
        const name = command.charAt(0).toLowerCase() + command.slice(1);
        const values: Record<string, Resolved> = {};
        const fields: [string, FieldType][] = Object.entries({ ...shape?.params, ...shape?.fields });
        for (const [field, type] of fields) {
            if (field === subject) {
                const id = known.get(rowKey(row));
                values[field] = id === undefined ? { row: rowKey(row) } : { id };
                continue;
            }
            const header = headerOf(row, command, field);
            const value = input[field] ?? (type.type === 'list' ? [] : null);
            if (value === null) {
                if (!type.nullable) at(row, header, 'Required');
                values[field] = null;
            } else if (Array.isArray(value)) {
                const all = value as readonly (string | Ref)[];
                values[field] = all.map((v) => (isRef(v) ? resolve(row, header, v) : v)).filter((v) => v !== undefined);
            } else if (isRef(value)) values[field] = resolve(row, header, value) ?? null;
            else values[field] = value as string | number | boolean;
            for (const rule of allRules[name]?.[field] ?? []) {
                if (rule.rule === 'Required' || value === null || isRef(value)) continue;
                if (check(value, [rule]) === null) continue;
                at(row, header, ruleText(rule), {
                    ...(rule.min === undefined ? {} : { min: rule.min }),
                    ...(rule.max === undefined ? {} : { max: rule.max }),
                });
                break;
            }
        }
        return { key: key(), row, command, input: values, ...(makes ? { makes } : {}) };
    };

    const creates = new Map<string, Step[]>();
    const later: Step[] = [];
    const there: Row[] = [];
    const order = [...drafts].sort((a, b) => topics.indexOf(a.row.topic) - topics.indexOf(b.row.topic));
    for (const d of order) {
        const id = rowKey(d.row);
        const first: Step[] = [];
        if (known.has(id)) {
            there.push(d.row);
            if (!options.again) continue;
        } else if (d.create) first.push(step(d.row, d.create, undefined, id));
        if (d.wrong) at(d.row, d.row.headers.get(d.wrong[0]), d.wrong[1]);
        for (const c of d.more) {
            const next = step(d.row, c, subjectOf(c.command, d.row.topic));
            if (atOnce.has(c.command)) first.push(next);
            else later.push(next);
        }
        if (first.length > 0) creates.set(id, first);
    }

    // each item after those it names
    const steps: Step[] = [];
    const state = new Map<string, 'open' | 'done'>();
    const visit = (id: string): boolean => {
        const own = creates.get(id);
        if (!own || state.get(id) === 'done') return true;
        if (state.get(id) === 'open') return false;
        state.set(id, 'open');
        const ok = own.flatMap((s) => targets(s.input)).every((t) => !('row' in t) || t.row === id || visit(t.row));
        state.set(id, 'done');
        const row = own[0]?.row;
        if (!ok && row) at(row, undefined, 'import.circle');
        steps.push(...own);
        return true;
    };
    for (const id of creates.keys()) visit(id);

    const wrong = new Set(problems.map((p) => `${p.sheet}!${p.row ?? ''}`));
    const sent = new Set([...creates.keys(), ...later.map((s) => rowKey(s.row))]);
    const remarks = read.rows
        // a name the workbook doesn't have may be Atlas's: looked up above
        .filter((r) => r.remark && sent.has(rowKey(r)) && !wrong.has(rowKey(r)) && !/steht nicht i[mn] /.test(r.remark))
        .map((r) => ({ sheet: r.sheet, row: r.row, code: 'import.remark', params: { value: r.remark ?? '' } }));
    return { steps: [...steps, ...later], problems, remarks, there };
}

/** The design system's text for a rule that has only one bound (`Length.max`). */
function ruleText(rule: Rule): string {
    if (rule.rule !== 'Length' && rule.rule !== 'Range') return rule.code;
    if (rule.min === undefined) return `${rule.code}.max`;
    return rule.max === undefined ? `${rule.code}.min` : rule.code;
}

/** The items an input names. */
export function targets(input: Step['input']): Target[] {
    return Object.values(input)
        .flat()
        .filter((v): v is Target => typeof v === 'object' && v !== null);
}
