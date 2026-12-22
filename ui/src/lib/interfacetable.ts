/**
 * The table of interfaces (D-121): what a cell holds, which command a changed cell sends, where a refusal shows, and how
 * pasted text becomes cells. Pure, so the rules are tested without a browser; `InterfaceTable.svelte` draws it.
 *
 * A row is edited in the interface's own values, its two ends as one value each (a device, an application, a data store or
 * an external system, as the model's four columns per end allow exactly one). A changed cell is sent at once, as the
 * command that owns its field: the name by *Rename*, the owner by *Change owner*, everything else by *Change* with the
 * row's other values as they are, so each accepted cell is one event. A refusal keeps the row's changed cells as a draft and
 * shows at the cell the server names; the next accepted cell sends the draft again (a manual interface needs its performer
 * and frequency together with its kind). A new row is sent as *Add an interface* once its required cells are filled.
 */
import type { InterfaceDetails, InterfacesRow, TransferFrequency, TransferKind } from './api';

/** The table's columns, in order. `from` and `to` stand for the model's four columns per end. */
export const columnKeys = [
    'name',
    'kind',
    'from',
    'to',
    'protocol',
    'ports',
    'purpose',
    'data',
    'performedBy',
    'performedByRole',
    'frequency',
    'owner',
] as const;
export type ColumnKey = (typeof columnKeys)[number];

/** One end of an interface: a component in Atlas by its id, or an external system by its name. */
export interface End {
    readonly kind: 'device' | 'application' | 'dataStore' | 'external';
    readonly value: string;
}

/** The values a row is edited in. */
export interface RowValues {
    readonly name: string;
    readonly kind: TransferKind;
    readonly from: End | null;
    readonly to: End | null;
    readonly protocol: string | null;
    readonly ports: string | null;
    readonly purpose: string;
    readonly data: readonly string[];
    readonly performedBy: string | null;
    readonly performedByRole: string | null;
    readonly frequency: TransferFrequency | null;
    readonly owner: string | null;
}

/** What a row's changed cells hold until they are saved. */
export type Draft = Partial<{ -readonly [K in ColumnKey]: RowValues[K] }>;

/** The values of a new row before anything is typed. */
export const blank: RowValues = {
    name: '',
    kind: 'Automatic',
    from: null,
    to: null,
    protocol: null,
    ports: null,
    purpose: '',
    data: [],
    performedBy: null,
    performedByRole: null,
    frequency: null,
    owner: null,
};

/** An end from the model's four columns; `null` when none is set. */
export function endOf(
    device: string | null,
    application: string | null,
    dataStore: string | null,
    external: string | null,
): End | null {
    if (device) return { kind: 'device', value: device };
    if (application) return { kind: 'application', value: application };
    if (dataStore) return { kind: 'dataStore', value: dataStore };
    if (external) return { kind: 'external', value: external };
    return null;
}

/** The model's four columns of an end (`fromDevice`, …, `fromExternal`), exactly one set when there is an end. */
export function endFields(side: 'from' | 'to', end: End | null): Record<string, string | null> {
    const pick = (kind: End['kind']): string | null => (end?.kind === kind ? end.value : null);
    return {
        [`${side}Device`]: pick('device'),
        [`${side}Application`]: pick('application'),
        [`${side}DataStore`]: pick('dataStore'),
        [`${side}External`]: pick('external'),
    };
}

/** A list row's values. */
export function valuesOfRow(r: InterfacesRow): RowValues {
    return {
        name: r.name,
        kind: r.kind,
        from: endOf(r.fromDevice, r.fromApplication, r.fromDataStore, r.fromExternal),
        to: endOf(r.toDevice, r.toApplication, r.toDataStore, r.toExternal),
        protocol: r.protocol,
        ports: r.ports,
        purpose: r.purpose,
        data: r.data,
        performedBy: r.performedBy,
        performedByRole: r.performedByRole,
        frequency: r.frequency,
        owner: r.owner,
    };
}

/** A view's values: what an edit starts from (fresher than the list, and with its version). */
export function valuesOfView(v: InterfaceDetails): RowValues {
    return {
        name: v.name,
        kind: v.kind,
        from: endOf(v.fromDevice, v.fromApplication, v.fromDataStore, v.fromExternal),
        to: endOf(v.toDevice, v.toApplication, v.toDataStore, v.toExternal),
        protocol: v.protocol,
        ports: v.ports,
        purpose: v.purpose,
        data: v.data,
        performedBy: v.performedBy,
        performedByRole: v.performedByRole,
        frequency: v.frequency,
        owner: v.owner,
    };
}

/** Whether two cell values are the same (a list of data categories as a set). */
export function same(a: unknown, b: unknown): boolean {
    if (Array.isArray(a) && Array.isArray(b)) {
        const set = new Set<unknown>(a);
        return a.length === b.length && b.every((x) => set.has(x));
    }
    if (a && b && typeof a === 'object' && typeof b === 'object') {
        const x = a as End;
        const y = b as End;
        return x.kind === y.kind && x.value === y.value;
    }
    return a === b;
}

/** The cells of a draft that differ from the values it started from. */
export function changed(base: RowValues, draft: Draft): ColumnKey[] {
    return columnKeys.filter((k) => k in draft && !same(draft[k], base[k]));
}

/** The commands of an existing interface, and the columns each one sends; the ends by *Reconnect* (D-122, the owner's T-1). */
export const commandColumns = {
    renameInterface: ['name'],
    changeInterface: ['kind', 'protocol', 'ports', 'purpose', 'data', 'performedBy', 'performedByRole', 'frequency'],
    reconnectInterface: ['from', 'to'],
    changeInterfaceOwner: ['owner'],
} as const satisfies Record<string, readonly ColumnKey[]>;
export type Command = keyof typeof commandColumns;

/** Whether a row's cells can be changed: not once it is retired (the model freezes it, `InterfaceRetired`). */
export function editable(state: string | undefined): boolean {
    return state !== 'Retired';
}

/** One command to send: the request's name and its body. */
export interface Planned {
    readonly command: Command;
    readonly body: Readonly<Record<string, unknown>>;
}

/**
 * The commands a draft of an existing interface sends, in order: one per command whose columns changed, each with the
 * row's other values as the view had them, so it changes nothing else. None when nothing changed.
 */
export function plan(base: RowValues, draft: Draft): Planned[] {
    const cells = new Set(changed(base, draft));
    const merged: RowValues = { ...base, ...draft };
    const out: Planned[] = [];
    for (const command of Object.keys(commandColumns) as Command[]) {
        const columns: readonly ColumnKey[] = commandColumns[command];
        if (!columns.some((c) => cells.has(c))) continue;
        // Reconnect sends both ends as the model's four fields each, the unchanged end as it is
        const body: Record<string, unknown> =
            command === 'reconnectInterface'
                ? { ...endFields('from', merged.from), ...endFields('to', merged.to) }
                : Object.fromEntries(columns.map((c) => [c, merged[c]]));
        out.push({ command, body });
    }
    return out;
}

/** The body of *Add an interface* for a new row. */
export function addition(values: RowValues): Record<string, unknown> {
    return {
        name: values.name,
        kind: values.kind,
        ...endFields('from', values.from),
        ...endFields('to', values.to),
        protocol: values.protocol,
        ports: values.ports,
        purpose: values.purpose,
        data: values.data,
        performedBy: values.performedBy,
        performedByRole: values.performedByRole,
        frequency: values.frequency,
        owner: values.owner,
    };
}

/** The cells a new row needs before it is sent; the server's guards check the rest (a protocol, a performer, …). */
export function missing(values: RowValues): ColumnKey[] {
    const out: ColumnKey[] = [];
    if (!values.name.trim()) out.push('name');
    if (!values.from) out.push('from');
    if (!values.to) out.push('to');
    if (!values.purpose.trim()) out.push('purpose');
    if (values.data.length === 0) out.push('data');
    if (!values.owner) out.push('owner');
    return out;
}

/** The column a field path of a refusal belongs to (`fromDevice` → `from`, `data[0]` → `data`), if any. */
export function columnOf(path: string): ColumnKey | undefined {
    const field = path.replace(/\[.*$/, '').replace(/\..*$/, '');
    if (/^from(Device|Application|DataStore|External)$/.test(field)) return 'from';
    if (/^to(Device|Application|DataStore|External)$/.test(field)) return 'to';
    return (columnKeys as readonly string[]).includes(field) ? (field as ColumnKey) : undefined;
}

/** A refusal as the client gives it (`Result.violation`). */
export type Violation =
    | { readonly kind: 'invalid'; readonly errors: Readonly<Record<string, readonly string[]>> }
    | { readonly kind: 'error'; readonly code: string };

/** Where a refusal shows: codes at cells, and what belongs to no cell for the row. */
export interface Placed {
    readonly cells: Partial<Record<ColumnKey, string>>;
    readonly row?: string;
}

/**
 * Places a refusal: a field error at its column, a coded refusal at the input the model maps it to (`errorFields`, e.g.
 * `Interface.InterfaceNameTaken` → `name`), anything else on the row (a stale version, a retired interface, no right).
 */
export function place(
    violation: Violation,
    request: string,
    errorFields: Readonly<Record<string, Readonly<Record<string, string>>>>,
): Placed {
    if (violation.kind === 'invalid') {
        const cells: Partial<Record<ColumnKey, string>> = {};
        let row: string | undefined;
        for (const [path, codes] of Object.entries(violation.errors)) {
            const code = codes[0];
            if (!code) continue;
            const column = columnOf(path);
            if (column) cells[column] ??= code;
            else row ??= code;
        }
        return row ? { cells, row } : { cells };
    }
    const field = errorFields[request]?.[violation.code];
    const column = field ? columnOf(field) : undefined;
    return column ? { cells: { [column]: violation.code } } : { cells: {}, row: violation.code };
}

/**
 * Clipboard text as rows of cells, as spreadsheets copy a range: cells split by tabs, rows by line breaks, a cell in
 * double quotes may hold tabs, line breaks and doubled quotes. A last empty line is dropped.
 */
export function parseTsv(text: string): string[][] {
    const rows: string[][] = [];
    let row: string[] = [];
    let cell = '';
    let i = 0;
    let quoted = false;
    let start = true;
    while (i < text.length) {
        const c = text[i] ?? '';
        if (quoted) {
            if (c === '"' && text[i + 1] === '"') {
                cell += '"';
                i += 2;
                continue;
            }
            if (c === '"') quoted = false;
            else cell += c;
            i += 1;
            continue;
        }
        if (c === '"' && start) {
            quoted = true;
            start = false;
            i += 1;
            continue;
        }
        start = false;
        if (c === '\t') {
            row.push(cell);
            cell = '';
            start = true;
        } else if (c === '\n' || c === '\r') {
            row.push(cell);
            rows.push(row);
            row = [];
            cell = '';
            start = true;
            if (c === '\r' && text[i + 1] === '\n') i += 1;
        } else cell += c;
        i += 1;
    }
    if (cell !== '' || row.length > 0) {
        row.push(cell);
        rows.push(row);
    }
    return rows;
}

/** A named thing a cell can name: a component, a data category, a team, a role, an enum member. */
export interface Named {
    readonly id: string;
    readonly name: string;
}

/** What pasted or typed names are matched against. */
export interface Names {
    readonly components: readonly (Named & { readonly kind: Exclude<End['kind'], 'external'> })[];
    readonly categories: readonly Named[];
    readonly teams: readonly Named[];
    readonly roles: readonly Named[];
    /** The kinds by their member and text. */
    readonly kinds: readonly Named[];
    readonly frequencies: readonly Named[];
}

/** The prefix an external end is written with in a cell (`External: Customer portal`), so a copied cell pastes back. */
export const externalPrefix = /^external\s*:\s*/i;

/** The result of reading a cell's text: its value, or the message code of why it can't be read. */
export type Parsed = { readonly ok: true; readonly value: unknown } | { readonly ok: false; readonly code: string };

const fold = (s: string): string => s.trim().toLocaleLowerCase();

function byName(list: readonly Named[], text: string): Parsed {
    const found = list.filter((n) => fold(n.name) === fold(text) || fold(n.id) === fold(text));
    if (found.length === 1 && found[0]) return { ok: true, value: found[0].id };
    return { ok: false, code: found.length > 1 ? 'table.ambiguous' : 'table.unknown' };
}

/**
 * A cell's text as its value: text as it is (empty is none, where none is allowed), a kind or a frequency by its text or
 * member, a team, a role and each data category (separated by `;`) by name, an end by a component's name or as
 * `External: …`. A name that matches nothing, or several, is refused with the code the cell shows.
 */
export function parseCell(column: ColumnKey, text: string, names: Names): Parsed {
    const t = text.trim();
    switch (column) {
        case 'name':
        case 'purpose':
            return t ? { ok: true, value: t } : { ok: false, code: 'table.required' };
        case 'protocol':
        case 'ports':
            return { ok: true, value: t || null };
        case 'kind':
            return t ? byName(names.kinds, t) : { ok: false, code: 'table.required' };
        case 'frequency':
            return t ? byName(names.frequencies, t) : { ok: true, value: null };
        case 'performedBy':
            return t ? byName(names.teams, t) : { ok: true, value: null };
        case 'performedByRole':
            return t ? byName(names.roles, t) : { ok: true, value: null };
        case 'owner':
            return t ? byName(names.teams, t) : { ok: false, code: 'table.required' };
        case 'data': {
            const ids: string[] = [];
            for (const part of t.split(';').map((p) => p.trim())) {
                if (!part) continue;
                const one = byName(names.categories, part);
                if (!one.ok) return one;
                ids.push(one.value as string);
            }
            return { ok: true, value: ids };
        }
        case 'from':
        case 'to': {
            if (!t) return { ok: false, code: 'table.required' };
            if (externalPrefix.test(t)) {
                const external = t.replace(externalPrefix, '').trim();
                return external
                    ? { ok: true, value: { kind: 'external', value: external } satisfies End }
                    : { ok: false, code: 'table.required' };
            }
            const found = names.components.filter((c) => fold(c.name) === fold(t));
            if (found.length === 1 && found[0])
                return { ok: true, value: { kind: found[0].kind, value: found[0].id } satisfies End };
            return { ok: false, code: found.length > 1 ? 'table.ambiguous' : 'table.noComponent' };
        }
    }
}

/** A cell's text as shown and copied: names instead of ids, so it reads back through {@link parseCell}. */
export function cellText(column: ColumnKey, values: RowValues, names: Names, externalLabel = 'External'): string {
    const name = (list: readonly Named[], id: string | null): string =>
        id ? (list.find((n) => n.id === id)?.name ?? id) : '';
    switch (column) {
        case 'kind':
            return name(names.kinds, values.kind);
        case 'frequency':
            return name(names.frequencies, values.frequency);
        case 'performedBy':
        case 'owner':
            return name(names.teams, values[column]);
        case 'performedByRole':
            return name(names.roles, values.performedByRole);
        case 'data':
            return values.data.map((id) => name(names.categories, id)).join('; ');
        case 'from':
        case 'to': {
            const end = values[column];
            if (!end) return '';
            if (end.kind === 'external') return `${externalLabel}: ${end.value}`;
            return name(names.components, end.value);
        }
        default:
            return values[column] ?? '';
    }
}

/**
 * Pasted rows laid onto the table from a cell on: each pasted cell goes to the column at its offset (columns past the last
 * are dropped). Gives, per row offset, the parsed values and the codes of the cells that could not be read.
 */
export function pasteRows(
    rows: readonly (readonly string[])[],
    startColumn: ColumnKey,
    names: Names,
): { draft: Draft; errors: Partial<Record<ColumnKey, string>> }[] {
    const first = columnKeys.indexOf(startColumn);
    return rows.map((cells) => {
        const draft: Draft = {};
        const errors: Partial<Record<ColumnKey, string>> = {};
        cells.forEach((text, i) => {
            const column = columnKeys[first + i];
            if (!column) return;
            const parsed = parseCell(column, text, names);
            if (parsed.ok) (draft as Record<string, unknown>)[column] = parsed.value;
            else errors[column] = parsed.code;
        });
        return { draft, errors };
    });
}

/** The object without the keys (a draft without its saved cells, the edits without a row's). */
export function omit<T extends object>(o: T, ...keys: readonly string[]): T {
    return Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k))) as T;
}
