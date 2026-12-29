/**
 * The import workbook's sheets as typed rows (D-146). The hidden third row names each column's command and input; what an
 * input takes (a text, a day, one of an enum, the name of another item) is read from the generated client, so the sheets
 * and the model can't disagree without a problem being shown. A label becomes its code through the sheet *Listen*.
 */
import { requests, shapes } from '../api';
import { topics, type Topic } from './topics';
import { columnIndex, columnName, dayOf, type CellValue, type Sheet, type Workbook } from './xlsx';

/** An item another row or Atlas has, by its name. */
export interface Ref {
    readonly entity: string;
    readonly name: string;
}
export type Value = string | number | boolean | null | Ref | readonly (string | Ref)[];
export type Input = Readonly<Record<string, Value>>;

/** Something to correct in the workbook, where Excel shows it. */
export interface Problem {
    readonly sheet: string;
    readonly row?: number;
    /** The column's heading. */
    readonly column?: string;
    readonly code: string;
    readonly params?: Readonly<Record<string, string | number>>;
}

/** What an input takes, as the generated client describes it. */
export interface FieldType {
    readonly type: string;
    readonly id?: string;
    readonly enum?: string;
    readonly nullable?: boolean;
    readonly of?: FieldType;
}
export interface CommandShape {
    readonly params: Readonly<Record<string, FieldType>>;
    readonly fields: Readonly<Record<string, FieldType>>;
}

/** `AddHost` as the generated client names it. */
export const requestOf = (command: string): string => command.charAt(0).toLowerCase() + command.slice(1);

const changes = shapes.changes as unknown as Readonly<Record<string, CommandShape>>;
/** A command's inputs, or nothing when the model has no such command. */
export function shapeOf(command: string): CommandShape | undefined {
    const name = requestOf(command);
    return Object.hasOwn(changes, name) && Object.hasOwn(requests, name) ? changes[name] : undefined;
}
export function typeOf(command: string, field: string): FieldType | undefined {
    const shape = shapeOf(command);
    return shape?.fields[field] ?? shape?.params[field];
}

interface Target {
    readonly command: string;
    readonly field: string;
    readonly type: FieldType;
}
type Column = { readonly at: string; readonly header: string } & (
    | ({ readonly kind: 'input' } & Target)
    | { readonly kind: 'choice'; readonly choice: string }
    // two columns together: the kind picks the input its neighbour's name goes to
    | {
          readonly kind: 'pair';
          readonly options: ReadonlyMap<string, Target>;
          readonly name: string;
          readonly nameHeader: string;
      }
);

/** A filled row: its inputs by command, and where each stands. */
export interface Row {
    readonly topic: Topic;
    readonly sheet: string;
    readonly row: number;
    readonly inputs: ReadonlyMap<string, Input>;
    /** Columns that choose a command rather than fill an input (`zustand`, `rollenart`, `stand`). */
    readonly choices: ReadonlyMap<string, string>;
    /** The heading of an input's column, by `Command.field` (a choosing column's by its key, `wahl.zustand`). */
    readonly headers: ReadonlyMap<string, string>;
    /** What the workbook's own check in column A says, when it isn't satisfied. */
    readonly remark?: string;
}

export interface Rows {
    readonly rows: readonly Row[];
    readonly problems: readonly Problem[];
    /** The sheets that are part of the import, in the workbook's order, with their topics. */
    readonly sheets: readonly { readonly name: string; readonly topic: Topic }[];
    /** Sheets with content that are not. */
    readonly ignored: readonly string[];
}

const keyRow = 3;
const headerRow = 6;
const firstRow = 7;
const lists = 'Listen';
const start = 'Start';

export const fold = (s: string): string => s.trim().replace(/\s+/g, ' ').toLocaleLowerCase('de');

const plain = (v: CellValue | undefined): string => (v === undefined || typeof v === 'object' ? '' : String(v).trim());

/** The sheet *Listen*: under each enum's name its labels, the codes in the next column. */
function labelsOf(sheet: Sheet | undefined): Map<string, Map<string, string>> {
    const labels = new Map<string, Map<string, string>>();
    for (const [at, title] of sheet?.rows.get(keyRow) ?? []) {
        const codes = new Map<string, string>();
        const next = columnName(columnIndex(at) + 1);
        for (const [row, cells] of sheet?.rows ?? []) {
            const label = plain(cells.get(at));
            const code = plain(cells.get(next));
            if (row > keyRow && label && code) codes.set(fold(label), code);
        }
        labels.set(plain(title), codes);
    }
    return labels;
}

const yes = new Set(['ja', 'yes', 'true', 'wahr']);
const no = new Set(['nein', 'no', 'false', 'falsch']);
const members = shapes.enums as unknown as Readonly<Record<string, readonly string[]>>;

type Read = { readonly ok: true; readonly value: Exclude<Value, null> } | { readonly ok: false; readonly code: string };

/** One cell as the value its input takes. */
function read(
    cell: string | number | boolean,
    type: FieldType,
    labels: ReadonlyMap<string, ReadonlyMap<string, string>>,
    from1904: boolean,
): Read {
    const text = String(cell).trim();
    const refuse = (code: string): Read => ({ ok: false, code });
    switch (type.type) {
        case 'list': {
            const of = type.of;
            if (!of) return refuse('import.unreadable');
            const values: (string | Ref)[] = [];
            const seen = new Set<string>();
            for (const part of text.split(';').map((p) => p.trim())) {
                if (part === '' || seen.has(fold(part))) continue;
                seen.add(fold(part));
                const one = read(part, of, labels, from1904);
                if (!one.ok) return one;
                values.push(one.value as string | Ref);
            }
            return { ok: true, value: values };
        }
        case 'id':
            return { ok: true, value: { entity: type.id ?? '', name: text } };
        case 'enum': {
            const all = members[type.enum ?? ''] ?? [];
            const code = labels.get(type.enum ?? '')?.get(fold(text)) ?? all.find((m) => fold(m) === fold(text));
            return code !== undefined && all.includes(code) ? { ok: true, value: code } : refuse('import.notInList');
        }
        case 'boolean':
            if (yes.has(fold(text))) return { ok: true, value: true };
            return no.has(fold(text)) ? { ok: true, value: false } : refuse('import.notYesNo');
        case 'integer': {
            const n = typeof cell === 'number' ? cell : Number(text);
            return Number.isInteger(n) && typeof cell !== 'boolean'
                ? { ok: true, value: n }
                : refuse('import.notInteger');
        }
        case 'date': {
            const day = typeof cell === 'number' ? dayOf(cell, from1904) : dayText(text);
            return day ? { ok: true, value: day } : refuse('import.notDay');
        }
        case 'text':
            return { ok: true, value: text };
        default:
            return refuse('import.unreadable');
    }
}

/** A day typed as text: `31.12.2026` or `2026-12-31`. */
function dayText(text: string): string | undefined {
    const german = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(text);
    const day = german
        ? `${german[3] ?? ''}-${german[2]?.padStart(2, '0') ?? ''}-${german[1]?.padStart(2, '0') ?? ''}`
        : text;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return undefined;
    const at = new Date(`${day}T00:00:00Z`);
    // 31 February rolls over to March: no such day
    return !Number.isNaN(at.getTime()) && at.toISOString().startsWith(day) ? day : undefined;
}

/** What the choosing columns offer; the first is what an empty cell means where it may be empty. */
const choices: Readonly<Record<string, readonly string[]>> = {
    zustand: ['In Verwendung', 'Geplant'],
    rollenart: ['Management', 'Operativ'],
    stand: ['Offen', 'Erreicht', 'Verfehlt'],
};

function target(path: string): Target | undefined {
    const [command = '', field = ''] = path.split('.');
    const type = typeOf(command, field);
    return type && { command, field, type };
}

/** A sheet's columns from its key row; a key the model doesn't have is a problem of the whole column. */
function columnsOf(sheet: Sheet, problems: Problem[]): Column[] {
    const heading = (at: string): string => plain(sheet.rows.get(headerRow)?.get(at)).replace(/\s*\*$/, '') || at;
    const keys = [...(sheet.rows.get(keyRow) ?? [])]
        .filter(([at]) => at !== 'A')
        .sort(([a], [b]) => columnIndex(a) - columnIndex(b));
    const columns: Column[] = [];
    keys.forEach(([at, value], i) => {
        const key = plain(value);
        const header = heading(at);
        const unknown = (): void => {
            problems.push({ sheet: sheet.name, column: header, code: 'import.unknownColumn', params: { key } });
        };
        if (key === '' || key === 'berechnet' || key === 'name') return;
        if (key.startsWith('wahl.')) {
            const choice = key.slice(5);
            if (choice in choices) columns.push({ kind: 'choice', at, header, choice });
            else unknown();
            return;
        }
        if (key.startsWith('art(')) {
            const options = new Map<string, Target>();
            for (const part of key.slice(4, -1).split('|')) {
                const [label = '', path = ''] = part.split('=');
                const found = target(path);
                if (found) options.set(fold(label), found);
            }
            const name = keys[i + 1];
            if (options.size > 0 && name && plain(name[1]) === 'name')
                columns.push({ kind: 'pair', at, header, options, name: name[0], nameHeader: heading(name[0]) });
            else unknown();
            return;
        }
        const found = target(key);
        if (found) columns.push({ kind: 'input', at, header, ...found });
        else unknown();
    });
    return columns;
}

/** Reads every sheet the import knows. Nothing is looked up yet: a name stays a name. */
export function readRows(workbook: Workbook): Rows {
    const labels = labelsOf(workbook.sheets.find((s) => s.name === lists));
    const rows: Row[] = [];
    const problems: Problem[] = [];
    const sheets: { name: string; topic: Topic }[] = [];
    const ignored: string[] = [];
    for (const sheet of workbook.sheets) {
        if (sheet.name === lists || sheet.name === start) continue;
        const keys = [...(sheet.rows.get(keyRow)?.values() ?? [])].map(plain);
        const topic = topics.find((t) => keys.some((k) => k.startsWith(`${t.create}.`) || k.includes(`=${t.create}.`)));
        if (!topic) {
            if (sheet.rows.size > 0) ignored.push(sheet.name);
            continue;
        }
        sheets.push({ name: sheet.name, topic });
        const columns = columnsOf(sheet, problems);
        for (const [row, cells] of sheet.rows) {
            if (row < firstRow) continue;
            const read = readRow(sheet.name, topic, columns, row, cells, labels, workbook.from1904, problems);
            if (read) rows.push(read);
        }
    }
    return { rows, problems, sheets, ignored };
}

function readRow(
    sheet: string,
    topic: Topic,
    columns: readonly Column[],
    row: number,
    cells: ReadonlyMap<string, CellValue>,
    labels: ReadonlyMap<string, ReadonlyMap<string, string>>,
    from1904: boolean,
    problems: Problem[],
): Row | undefined {
    const inputs = new Map<string, Record<string, Value>>();
    const chosen = new Map<string, string>();
    const headers = new Map<string, string>();
    const filled = new Set<string>();
    const wrong: Problem[] = [];
    const problem = (header: string, code: string, params?: Problem['params']): void => {
        wrong.push({ sheet, row, column: header, code, ...(params ? { params } : {}) });
    };
    /** The cell's value unless it is empty (spaces alone are) or an Excel error. */
    const cell = (at: string, header: string): string | number | boolean | undefined => {
        const value = cells.get(at);
        if (value === undefined || (typeof value === 'string' && value.trim() === '')) return undefined;
        filled.add(at);
        if (typeof value !== 'object') return value;
        problem(header, 'import.cellError', { value: value.error });
        return undefined;
    };
    const put = (to: Target, header: string, value: string | number | boolean): void => {
        headers.set(`${to.command}.${to.field}`, header);
        const parsed = read(value, to.type, labels, from1904);
        if (!parsed.ok) {
            problem(header, parsed.code, { value: String(value) });
            return;
        }
        inputs.set(to.command, { ...inputs.get(to.command), [to.field]: parsed.value });
    };
    for (const c of columns) {
        const value = cell(c.at, c.header);
        if (c.kind === 'input') {
            headers.set(`${c.command}.${c.field}`, c.header);
            if (value !== undefined) put(c, c.header, value);
        } else if (c.kind === 'choice') {
            headers.set(`wahl.${c.choice}`, c.header);
            const offered = choices[c.choice] ?? [];
            // whether a role is a management one is never assumed; an empty state means in use, or still open
            if (value === undefined && c.choice === 'rollenart') {
                problem(c.header, 'Required');
                continue;
            }
            const found = value === undefined ? offered[0] : offered.find((o) => fold(o) === fold(String(value)));
            if (found) chosen.set(c.choice, found);
            else problem(c.header, 'import.notInList', { value: String(value) });
        } else {
            const name = cell(c.name, c.nameHeader);
            const to = value === undefined ? undefined : c.options.get(fold(String(value)));
            if (value !== undefined && !to) problem(c.header, 'import.notInList', { value: String(value) });
            else if (to && name === undefined) problem(c.nameHeader, 'Required');
            else if (!to && name !== undefined) problem(c.header, 'Required');
            else if (to && name !== undefined) put(to, c.nameHeader, name);
        }
    }
    if (filled.size === 0) return undefined;
    problems.push(...wrong);
    const remark = plain(cells.get('A'));
    return {
        topic,
        sheet,
        row,
        inputs,
        choices: chosen,
        headers,
        ...(remark && remark !== 'OK' ? { remark } : {}),
    };
}
