/**
 * Reading an .xlsx file in the browser (D-146): its sheets as rows of cell values, nothing else. An .xlsx is a zip of XML
 * files, and the browser inflates (`DecompressionStream`), so no package is needed. Formulas are not calculated: a cell has
 * the value the spreadsheet program saved. The file is untrusted, so its size and its unpacked size are limited, and
 * nothing in it is followed (no links, no other workbooks, no macros).
 */

/** What a cell holds; a cell with a formula that failed holds its error (`#N/A`). */
export type CellValue = string | number | boolean | { readonly error: string };

/** One sheet: its cells by row number and column letter, as Excel shows them; empty cells are left out. */
export interface Sheet {
    readonly name: string;
    readonly rows: ReadonlyMap<number, ReadonlyMap<string, CellValue>>;
}

export interface Workbook {
    readonly sheets: readonly Sheet[];
    /** Days are counted from 1904 (old Excel for Mac) instead of 1900. */
    readonly from1904: boolean;
}

/** Why a file can't be read, as a message code. */
export class WorkbookError extends Error {
    constructor(readonly code: 'import.file.notXlsx' | 'import.file.tooLarge' | 'import.file.damaged') {
        super(code);
        this.name = 'WorkbookError';
    }
}

export interface Limits {
    readonly file: number;
    readonly unpacked: number;
}

/** The full template is 0.3 MB, 65 MB unpacked. */
export const limits: Limits = { file: 20_000_000, unpacked: 300_000_000 };

interface Entry {
    readonly method: number;
    readonly packed: number;
    readonly offset: number;
}

/** The zip's directory: each file's place by its name. */
function directory(bytes: Uint8Array): Map<string, Entry> {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let end = bytes.length - 22;
    // the end record is last, before a comment of at most 65,535 bytes
    const stop = Math.max(0, end - 0xffff);
    while (end >= stop && view.getUint32(end, true) !== 0x06054b50) end -= 1;
    if (end < stop) throw new WorkbookError('import.file.notXlsx');
    const entries = new Map<string, Entry>();
    let at = view.getUint32(end + 16, true);
    for (let i = view.getUint16(end + 10, true); i > 0; i -= 1) {
        if (view.getUint32(at, true) !== 0x02014b50) throw new WorkbookError('import.file.damaged');
        const name = view.getUint16(at + 28, true);
        entries.set(new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + name)), {
            method: view.getUint16(at + 10, true),
            packed: view.getUint32(at + 20, true),
            offset: view.getUint32(at + 42, true),
        });
        at += 46 + name + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    }
    return entries;
}

/** Unpacks one file as text; `left` counts down what the whole workbook may still unpack to, while unpacking. */
async function unpack(bytes: Uint8Array, entry: Entry, left: { bytes: number }): Promise<string> {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (view.getUint32(entry.offset, true) !== 0x04034b50) throw new WorkbookError('import.file.damaged');
    const start = entry.offset + 30 + view.getUint16(entry.offset + 26, true) + view.getUint16(entry.offset + 28, true);
    const packed = new Blob([bytes.slice(start, start + entry.packed)]);
    if (entry.method !== 0 && entry.method !== 8) throw new WorkbookError('import.file.damaged');
    const stream =
        entry.method === 0 ? packed.stream() : packed.stream().pipeThrough(new DecompressionStream('deflate-raw'));
    const reader = (stream as ReadableStream<Uint8Array>).getReader();
    const decoder = new TextDecoder();
    let text = '';
    for (;;) {
        const { done, value } = await reader.read();
        if (done) return text + decoder.decode();
        left.bytes -= value.length;
        if (left.bytes < 0) {
            await reader.cancel();
            throw new WorkbookError('import.file.tooLarge');
        }
        text += decoder.decode(value, { stream: true });
    }
}

const named: Readonly<Record<string, string>> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

/** XML text as it reads: entities, and Excel's own `_x000D_` for characters XML can't hold. */
function decode(text: string): string {
    return text
        .replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (all, hex?: string, dec?: string, name?: string) => {
            if (name) return named[name] ?? all;
            const code = hex ? parseInt(hex, 16) : Number(dec);
            return code <= 0x10ffff ? String.fromCodePoint(code) : all;
        })
        .replace(/_x([0-9a-f]{4})_/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));
}

function attribute(tag: string, name: string): string | undefined {
    const found = new RegExp(`(?:^|\\s)(?:\\w+:)?${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(tag);
    return found ? decode(found[1] ?? found[2] ?? '') : undefined;
}

/** The elements of a name with their attributes and content; the ones read here are never nested in themselves. */
function* elements(xml: string, name: string): Generator<{ attributes: string; content: string }> {
    const pattern = new RegExp(`<(?:\\w+:)?${name}(\\s[^>]*?)?(?:/>|>([\\s\\S]*?)</(?:\\w+:)?${name}\\s*>)`, 'g');
    for (const m of xml.matchAll(pattern)) yield { attributes: m[1] ?? '', content: m[2] ?? '' };
}

/** The text of a string element: its runs joined, without phonetic hints. */
function textOf(xml: string): string {
    const plain = xml.replace(/<(?:\w+:)?rPh[\s>][\s\S]*?<\/(?:\w+:)?rPh\s*>/g, '');
    return [...elements(plain, 't')].map((t) => decode(t.content)).join('');
}

function cellOf(attributes: string, content: string, strings: readonly string[]): CellValue | undefined {
    const type = attribute(attributes, 't') ?? 'n';
    if (type === 'inlineStr') return textOf(content);
    const raw = [...elements(content, 'v')][0]?.content;
    if (raw === undefined || raw === '') return undefined;
    if (type === 's') return strings[Number(raw)];
    if (type === 'str' || type === 'd') return decode(raw);
    if (type === 'b') return raw === '1' || raw === 'true';
    if (type === 'e') return { error: decode(raw) };
    const number = Number(raw);
    return Number.isFinite(number) ? number : undefined;
}

/** `28` as Excel names the column, `AB`. */
export function columnName(index: number): string {
    let n = index;
    let name = '';
    while (n > 0) {
        name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
        n = Math.floor((n - 1) / 26);
    }
    return name;
}
export const columnIndex = (name: string): number =>
    Array.from(name).reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);

function sheetOf(name: string, xml: string, strings: readonly string[]): Sheet {
    const rows = new Map<number, Map<string, CellValue>>();
    let row = 0;
    for (const r of elements(xml, 'row')) {
        row = Number(attribute(r.attributes, 'r') ?? row + 1);
        const cells = new Map<string, CellValue>();
        let column = 0;
        for (const c of elements(r.content, 'c')) {
            const at = /^[A-Z]+/.exec(attribute(c.attributes, 'r') ?? '')?.[0];
            column = at ? columnIndex(at) : column + 1;
            const value = cellOf(c.attributes, c.content, strings);
            if (value !== undefined && value !== '') cells.set(columnName(column), value);
        }
        if (cells.size > 0) rows.set(row, cells);
    }
    return { name, rows };
}

/** Reads a workbook, its sheets in their order. Throws {@link WorkbookError} for a file that isn't one or is too large. */
export async function readWorkbook(bytes: Uint8Array, max: Limits = limits): Promise<Workbook> {
    if (bytes.length > max.file) throw new WorkbookError('import.file.tooLarge');
    if (bytes.length < 22 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) throw new WorkbookError('import.file.notXlsx');
    const left = { bytes: max.unpacked };
    try {
        const entries = directory(bytes);
        const read = async (name: string): Promise<string | undefined> => {
            const entry = entries.get(name);
            return entry && (await unpack(bytes, entry, left));
        };
        const book = await read('xl/workbook.xml');
        const relations = await read('xl/_rels/workbook.xml.rels');
        if (book === undefined || relations === undefined) throw new WorkbookError('import.file.notXlsx');
        const targets = new Map<string, string>();
        let shared = 'xl/sharedStrings.xml';
        for (const { attributes } of elements(relations, 'Relationship')) {
            const target = attribute(attributes, 'Target') ?? '';
            const path = target.startsWith('/') ? target.slice(1) : `xl/${target}`;
            targets.set(attribute(attributes, 'Id') ?? '', path);
            if (attribute(attributes, 'Type')?.endsWith('/sharedStrings')) shared = path;
        }
        const strings = [...elements((await read(shared)) ?? '', 'si')].map((s) => textOf(s.content));
        const sheets: Sheet[] = [];
        for (const { attributes } of elements(book, 'sheet')) {
            const xml = await read(targets.get(attribute(attributes, 'id') ?? '') ?? '');
            if (xml !== undefined) sheets.push(sheetOf(attribute(attributes, 'name') ?? '', xml, strings));
        }
        const from1904 = [...elements(book, 'workbookPr')].some((p) =>
            ['1', 'true'].includes(attribute(p.attributes, 'date1904') ?? ''),
        );
        return { sheets, from1904 };
    } catch (e) {
        // a broken zip shows as a read past its end or as data that doesn't inflate
        if (e instanceof RangeError || e instanceof TypeError) throw new WorkbookError('import.file.damaged');
        throw e;
    }
}

/** A day as Excel counts it (31 December 2026 is 46387), as `2026-12-31`; nothing for a number that is no day. */
export function dayOf(serial: number, from1904: boolean): string | undefined {
    // Excel counts a 29 February 1900 that never was: days from March 1900 on are counted from 30 December 1899
    const days = Math.floor(serial) + (from1904 ? 1462 : 0);
    if (days < 61 || days > 2_958_465) return undefined;
    return new Date(Date.UTC(1899, 11, 30) + days * 86_400_000).toISOString().slice(0, 10);
}
