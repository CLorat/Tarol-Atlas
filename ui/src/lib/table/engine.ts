/**
 * Editing a list as a table (D-121, D-123): the rules every table shares, over a spec of its columns and commands. Pure, so
 * they are tested without a browser; `EditTable.svelte` draws a table from a spec, `interfacetable.ts` and
 * `applicationtable.ts` are the specs. Built in Atlas until Tarol-Svelte has an editable table (upstream suggestion 88).
 *
 * A row is edited in its own values, one per column. A changed cell is sent at once as the command that owns its column,
 * with the row's other values as they are, so each kept cell is one event and the server's guards decide. A refusal keeps
 * the row's changed cells as a draft and shows at the cell it names; the next kept cell sends the draft again. A new row is
 * sent as the creating command once its required cells are in; cells the creating command doesn't take follow as their own
 * commands on the new aggregate.
 */

/** A row's values, by column key. */
export type Values = Readonly<Record<string, unknown>>;

/** What a row's changed cells hold until they are saved. */
export type Draft = Readonly<Record<string, unknown>>;

/** A thing a cell can name: an aggregate by its id, an enum member by its value; its name as shown. */
export interface Option {
    readonly id: string;
    readonly name: string;
}

/** The result of reading a cell's text: its value, or the message code of why it can't be read. */
export type Parsed = { readonly ok: true; readonly value: unknown } | { readonly ok: false; readonly code: string };

/**
 * One column: how its cell is edited and shown. `text` and `lookup` (text with suggestions) read the typed text through
 * `parse`; `choice` (one of `options`) and `multi` (any of `options`) take the chosen ids; `check` is a yes or no.
 */
export interface ColumnSpec<N> {
    readonly key: string;
    /** The message key of its header. */
    readonly label: string;
    readonly editor: 'text' | 'lookup' | 'choice' | 'multi' | 'check';
    /** An existing row's cell can't change: no command changes it (a new row's can). */
    readonly fixed?: boolean;
    /** A choice offers "none". */
    readonly empty?: boolean;
    readonly width?: string;
    readonly wrap?: boolean;
    /** What the editor offers (what is in use) and, for a lookup, its suggestions. */
    options?(names: N): readonly Option[];
    /** The cell's text as shown and copied: names instead of ids, so it reads back through `parse`. */
    text(values: Values, names: N): string;
    /** The cell's text as its value (typed or pasted). */
    parse(text: string, names: N): Parsed;
}

/** A command an existing row's changed cells are sent as: its request, the columns it owns, and its body. */
export interface CommandSpec {
    readonly request: string;
    readonly columns: readonly string[];
    body(values: Values): Readonly<Record<string, unknown>>;
}

/** A table: its columns, its commands, its creating command, and the aggregate's requests. */
export interface TableSpec<N> {
    readonly columns: readonly ColumnSpec<N>[];
    /** A new row's values before anything is typed. */
    readonly blank: Values;
    readonly commands: readonly CommandSpec[];
    /** The creating command and the columns it takes; the others follow as their commands. */
    readonly create: CommandSpec;
    /** The route parameter of the aggregate's id (`interface`), its view and retiring requests, its pages' route. */
    readonly aggregate: {
        readonly id: string;
        readonly view: string;
        readonly retire: string;
        readonly route: string;
        /** How its ending is worded: `retire` (default) or `remove` (the texts `table.<ending>…`). */
        readonly ending?: 'retire' | 'remove';
    };
    /** The values of the aggregate's view, which an edit starts from (fresher than the list, and with its version). */
    ofView(view: Readonly<Record<string, unknown>>): Values;
    /** The cells a new row needs before it is sent; the server's guards check the rest. */
    missing(values: Values): string[];
    /** The column a refusal's field path belongs to (`fromDevice` → `from`), if any. */
    columnOf(path: string): string | undefined;
}

/** Whether two cell values are the same: lists as sets, records by their members. */
export function same(a: unknown, b: unknown): boolean {
    if (Array.isArray(a) && Array.isArray(b)) {
        const set = new Set<unknown>(a);
        return a.length === b.length && b.every((x) => set.has(x));
    }
    if (a && b && typeof a === 'object' && typeof b === 'object') {
        const x = a as Record<string, unknown>;
        const y = b as Record<string, unknown>;
        const keys = new Set([...Object.keys(x), ...Object.keys(y)]);
        return [...keys].every((k) => same(x[k], y[k]));
    }
    return a === b;
}

/** The cells of a draft that differ from the values it started from, in column order. */
export function changed<N>(spec: TableSpec<N>, base: Values, draft: Draft): string[] {
    return spec.columns.map((c) => c.key).filter((k) => k in draft && !same(draft[k], base[k]));
}

/** One command to send: its request's name and body. */
export interface Planned {
    readonly request: string;
    readonly body: Readonly<Record<string, unknown>>;
    readonly columns: readonly string[];
}

/**
 * The commands a draft of an existing row sends, in the spec's order: one per command whose columns changed, with the row's
 * other values as the view had them, so it changes nothing else. None when nothing changed. `skip` leaves out columns a
 * command already sent (a creation's).
 */
export function plan<N>(spec: TableSpec<N>, base: Values, draft: Draft, skip: readonly string[] = []): Planned[] {
    const cells = new Set(changed(spec, base, draft).filter((c) => !skip.includes(c)));
    const merged: Values = { ...base, ...draft };
    return spec.commands
        .filter((command) => command.columns.some((c) => cells.has(c)))
        .map((command) => ({ request: command.request, body: command.body(merged), columns: command.columns }));
}

/** A refusal as the client gives it (`Result.violation`). */
export type Violation =
    | { readonly kind: 'invalid'; readonly errors: Readonly<Record<string, readonly string[]>> }
    | { readonly kind: 'error'; readonly code: string };

/** Where a refusal shows: codes at cells, and what belongs to no cell for the row. */
export interface Placed {
    readonly cells: Readonly<Record<string, string>>;
    readonly row?: string;
}

/**
 * Places a refusal: a field error at its column, a coded refusal at the input the model maps it to (`errorFields`, e.g. a
 * taken name at the name), anything else on the row (a stale version, a retired item, no right).
 */
export function place<N>(
    spec: TableSpec<N>,
    violation: Violation,
    request: string,
    errorFields: Readonly<Record<string, Readonly<Record<string, string>>>>,
): Placed {
    if (violation.kind === 'invalid') {
        const cells: Record<string, string> = {};
        let row: string | undefined;
        for (const [path, codes] of Object.entries(violation.errors)) {
            const code = codes[0];
            if (!code) continue;
            const column = spec.columnOf(path);
            if (column) cells[column] ??= code;
            else row ??= code;
        }
        return row ? { cells, row } : { cells };
    }
    const field = errorFields[request]?.[violation.code];
    const column = field ? spec.columnOf(field) : undefined;
    return column ? { cells: { [column]: violation.code } } : { cells: {}, row: violation.code };
}

/** The column a field path names (`data[0]` → `data`), when it is one of the spec's. */
export function plainColumn<N>(spec: TableSpec<N>, path: string): string | undefined {
    const field = path.replace(/\[.*$/, '').replace(/\..*$/, '');
    return spec.columns.some((c) => c.key === field) ? field : undefined;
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

/**
 * Pasted rows laid onto the table from a cell on: each pasted cell goes to the column at its offset (columns past the last
 * are dropped). Gives, per row offset, the parsed values and the codes of the cells that could not be read.
 */
export function pasteRows<N>(
    spec: TableSpec<N>,
    rows: readonly (readonly string[])[],
    startColumn: string,
    names: N,
): { draft: Draft; errors: Readonly<Record<string, string>> }[] {
    const first = spec.columns.findIndex((c) => c.key === startColumn);
    return rows.map((cells) => {
        const draft: Record<string, unknown> = {};
        const errors: Record<string, string> = {};
        cells.forEach((text, i) => {
            const column = spec.columns[first + i];
            if (!column) return;
            const parsed = column.parse(text, names);
            if (parsed.ok) draft[column.key] = parsed.value;
            else errors[column.key] = parsed.code;
        });
        return { draft, errors };
    });
}

/** The object without the keys (a draft without its saved cells, the edits without a row's). */
export function omit<T extends object>(o: T, ...keys: readonly string[]): T {
    return Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k))) as T;
}

// The cells most columns are: helpers for a spec's `parse` and `text`.

const fold = (s: string): string => s.trim().toLocaleLowerCase();

/** One of the options by its name or id, ignoring case; nothing or several is refused. */
export function byName(list: readonly Option[], text: string): Parsed {
    const found = list.filter((n) => fold(n.name) === fold(text) || fold(n.id) === fold(text));
    if (found.length === 1 && found[0]) return { ok: true, value: found[0].id };
    return { ok: false, code: found.length > 1 ? 'table.ambiguous' : 'table.unknown' };
}

/** A name for an id from the options (the id itself when it is not among them), or `''` for none. */
export function nameOf(list: readonly Option[], id: unknown): string {
    if (typeof id !== 'string' || id === '') return '';
    return list.find((n) => n.id === id)?.name ?? id;
}

/** Text that may be empty (none), or must not be. */
export function textCell(required: boolean): (text: string) => Parsed {
    return (text) => {
        const t = text.trim();
        if (t) return { ok: true, value: t };
        return required ? { ok: false, code: 'table.required' } : { ok: true, value: null };
    };
}

/** One of the options by name; empty is none, unless required. */
export function choiceCell(required: boolean, list: readonly Option[], text: string): Parsed {
    const t = text.trim();
    if (!t) return required ? { ok: false, code: 'table.required' } : { ok: true, value: null };
    return byName(list, t);
}

/** Several of the options, by names separated by `;`. */
export function multiCell(list: readonly Option[], text: string): Parsed {
    const ids: string[] = [];
    for (const part of text.split(';').map((p) => p.trim())) {
        if (!part) continue;
        const one = byName(list, part);
        if (!one.ok) return one;
        ids.push(one.value as string);
    }
    return { ok: true, value: ids };
}

/** Several ids as their names, separated by `; ` (so they paste back through `multiCell`). */
export function multiText(list: readonly Option[], ids: unknown): string {
    return Array.isArray(ids) ? ids.map((id) => nameOf(list, id)).join('; ') : '';
}

// Columns most tables have, for a spec's `columns`.

/** A text cell, required or optional. */
export function textColumn<N>(
    key: string,
    label: string,
    required: boolean,
    extra: Partial<ColumnSpec<N>> = {},
): ColumnSpec<N> {
    return {
        key,
        label,
        editor: 'text',
        text: (v) => {
            const value = v[key];
            return typeof value === 'string' ? value : '';
        },
        parse: textCell(required),
        ...extra,
    };
}

/** One of a list: named from `all`, offered from `offered` (what is in use). */
export function choiceColumn<N>(
    key: string,
    label: string,
    all: (names: N) => readonly Option[],
    offered: (names: N) => readonly Option[],
    required: boolean,
    extra: Partial<ColumnSpec<N>> = {},
): ColumnSpec<N> {
    return {
        key,
        label,
        editor: 'choice',
        empty: !required,
        options: offered,
        text: (v, n) => nameOf(all(n), v[key]),
        parse: (t, n) => choiceCell(required, all(n), t),
        ...extra,
    };
}

/** Any of a list, written `A; B`. */
export function multiColumn<N>(
    key: string,
    label: string,
    all: (names: N) => readonly Option[],
    offered: (names: N) => readonly Option[],
    extra: Partial<ColumnSpec<N>> = {},
): ColumnSpec<N> {
    return {
        key,
        label,
        editor: 'multi',
        wrap: true,
        options: offered,
        text: (v, n) => multiText(all(n), v[key]),
        parse: (t, n) => multiCell(all(n), t),
        ...extra,
    };
}

/** One of a list typed by name, with the list as suggestions (many rows: a select would be long). */
export function lookupColumn<N>(
    key: string,
    label: string,
    all: (names: N) => readonly Option[],
    offered: (names: N) => readonly Option[],
    required: boolean,
    extra: Partial<ColumnSpec<N>> = {},
): ColumnSpec<N> {
    return {
        key,
        label,
        editor: 'lookup',
        options: offered,
        text: (v, n) => nameOf(all(n), v[key]),
        parse: (t, n) => choiceCell(required, all(n), t),
        ...extra,
    };
}

/** The values of the keys (a command's body from a row's values). */
export function pick(values: Values, keys: readonly string[]): Record<string, unknown> {
    return Object.fromEntries(keys.map((k) => [k, values[k]]));
}

/** The words a yes-or-no cell is shown in (and pasted as, besides yes/no, true/false, ja/nein, 1/0, x). */
export interface YesNo {
    readonly yes: string;
    readonly no: string;
}

const yesWords = ['yes', 'true', 'ja', '1', 'x'];
const noWords = ['no', 'false', 'nein', '0', ''];

/** A yes or no, shown in the table's words. */
export function checkColumn<N>(key: string, label: string, words: (names: N) => YesNo): ColumnSpec<N> {
    return {
        key,
        label,
        editor: 'check',
        text: (v, n) => (v[key] === true ? words(n).yes : words(n).no),
        parse: (text, n) => {
            const t = fold(text);
            if (t === fold(words(n).yes) || yesWords.includes(t)) return { ok: true, value: true };
            if (t === fold(words(n).no) || noWords.includes(t)) return { ok: true, value: false };
            return { ok: false, code: 'table.yesNo' };
        },
    };
}
