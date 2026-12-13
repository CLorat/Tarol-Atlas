// Reading an Excel workbook (.xlsx, D-73) without a library: an .xlsx file is a zip of XML parts. The zip's directory is
// read here, a part is inflated with the browser's own DecompressionStream (`deflate-raw`), and the few XML parts needed
// (the workbook's sheets, their files, the shared strings, each sheet's cells) are scanned for their elements. Each sheet
// becomes a table as CSV's (`csv.ts`): its first row with a value is the header, the rows below are the lines, numbered
// as Excel numbers them. A cell's text is what it holds: a shared or inline string, a number as written, TRUE/FALSE; a
// formula's last value. Dates and number formats are not applied (the import's fields are texts and choices). The old
// binary .xls is not read. Unit-tested in xlsx.test.ts against files written by LibreOffice and openpyxl.
import type { Table } from './csv';

/** A sheet of a workbook, by its name. */
export interface Sheet {
    readonly name: string;
    readonly table: Table;
}

/** Why a file can't be read as a workbook. */
export class WorkbookError extends Error {}

/** Whether the bytes start as a zip file does (`PK\x03\x04`): an .xlsx, not a CSV. */
export function isZip(bytes: Uint8Array): boolean {
    return bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
}

interface Entry {
    readonly method: number;
    readonly size: number;
    readonly offset: number;
}

// the zip's central directory: each file's compression, compressed size and where its local header is
function directory(bytes: Uint8Array): Map<string, Entry> {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let end = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 65535); i--) {
        if (view.getUint32(i, true) === 0x06054b50) {
            end = i;
            break;
        }
    }
    if (end < 0) throw new WorkbookError('zip');
    const count = view.getUint16(end + 10, true);
    let at = view.getUint32(end + 16, true);
    const names = new TextDecoder();
    const entries = new Map<string, Entry>();
    for (let n = 0; n < count; n++) {
        if (view.getUint32(at, true) !== 0x02014b50) throw new WorkbookError('zip');
        const nameLength = view.getUint16(at + 28, true);
        const name = names.decode(bytes.subarray(at + 46, at + 46 + nameLength));
        entries.set(name, {
            method: view.getUint16(at + 10, true),
            size: view.getUint32(at + 20, true),
            offset: view.getUint32(at + 42, true),
        });
        at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    }
    return entries;
}

async function part(bytes: Uint8Array, entries: Map<string, Entry>, name: string): Promise<string | undefined> {
    const e = entries.get(name);
    if (!e) return undefined;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const start = e.offset + 30 + view.getUint16(e.offset + 26, true) + view.getUint16(e.offset + 28, true);
    const data = bytes.slice(start, start + e.size);
    if (e.method === 0) return new TextDecoder().decode(data);
    if (e.method !== 8) throw new WorkbookError('compression');
    const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Response(stream).text();
}

const entities: Readonly<Record<string, string>> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
/** XML text with its character references and the five entities resolved. */
export function unescapeXml(s: string): string {
    return s.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi, (all, ref: string) => {
        if (ref.startsWith('#x') || ref.startsWith('#X')) return String.fromCodePoint(parseInt(ref.slice(2), 16));
        if (ref.startsWith('#')) return String.fromCodePoint(parseInt(ref.slice(1), 10));
        return entities[ref] ?? all;
    });
}

const attr = (attrs: string, name: string): string | undefined => {
    const m = new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(attrs);
    return m?.[1] === undefined ? undefined : unescapeXml(m[1]);
};
// the text of a string item: its runs' `<t>`, without the phonetic runs (`<rPh>`) Japanese files carry
const textOf = (xml: string): string =>
    [...xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)]
        .map((m) => unescapeXml(m[1] ?? ''))
        .join('');

/** The column index of a cell reference (`A1` → 0, `AB7` → 27). */
export function columnOf(ref: string): number {
    let n = 0;
    for (const ch of ref.toUpperCase()) {
        const c = ch.charCodeAt(0);
        if (c < 65 || c > 90) break;
        n = n * 26 + (c - 64);
    }
    return n - 1;
}

function sheetTable(xml: string, shared: readonly string[]): Table {
    const lines: { line: number; cells: string[] }[] = [];
    let next = 1;
    for (const row of xml.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
        const number = Number(attr(row[1] ?? '', 'r') ?? next);
        next = number + 1;
        const cells: string[] = [];
        let col = 0;
        for (const c of (row[2] ?? '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
            const attrs = c[1] ?? '';
            const body = c[2] ?? '';
            const ref = attr(attrs, 'r');
            col = ref ? columnOf(ref) : col;
            const type = attr(attrs, 't');
            const v = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1];
            const value =
                type === 's'
                    ? (shared[Number(v)] ?? '')
                    : type === 'inlineStr'
                      ? textOf(/<is>([\s\S]*?)<\/is>/.exec(body)?.[1] ?? '')
                      : type === 'b'
                        ? v === '1'
                            ? 'TRUE'
                            : 'FALSE'
                        : unescapeXml(v ?? '');
            while (cells.length < col) cells.push('');
            cells[col] = value.trim();
            col++;
        }
        if (cells.some((x) => x !== '')) lines.push({ line: number, cells });
    }
    const [head, ...body] = lines;
    const headers = head?.cells ?? [];
    const width = Math.max(headers.length, ...body.map((r) => r.cells.length));
    const pad = (cells: string[]): string[] => [...cells, ...Array<string>(Math.max(0, width - cells.length)).fill('')];
    return { headers: pad([...headers]), rows: body.map((r) => ({ line: r.line, cells: pad(r.cells) })) };
}

/** Reads the sheets of an .xlsx file, in the workbook's order. */
export async function readXlsx(bytes: Uint8Array): Promise<Sheet[]> {
    if (!isZip(bytes)) throw new WorkbookError('zip');
    const entries = directory(bytes);
    const workbook = await part(bytes, entries, 'xl/workbook.xml');
    if (workbook === undefined) throw new WorkbookError('workbook');
    const rels = (await part(bytes, entries, 'xl/_rels/workbook.xml.rels')) ?? '';
    const targets = new Map<string, string>();
    for (const m of rels.matchAll(/<Relationship\b([^>]*?)\/?>/g)) {
        const id = attr(m[1] ?? '', 'Id');
        const target = attr(m[1] ?? '', 'Target');
        if (id && target) targets.set(id, target.startsWith('/') ? target.slice(1) : `xl/${target}`);
    }
    const sharedXml = (await part(bytes, entries, 'xl/sharedStrings.xml')) ?? '';
    const shared = [...sharedXml.matchAll(/<si>([\s\S]*?)<\/si>|<si\/>/g)].map((m) => textOf(m[1] ?? ''));
    const sheets: Sheet[] = [];
    for (const m of workbook.matchAll(/<sheet\b([^>]*?)\/?>/g)) {
        const attrs = m[1] ?? '';
        const name = attr(attrs, 'name') ?? '';
        const file = targets.get(attr(attrs, 'r:id') ?? '');
        const xml = file ? await part(bytes, entries, file) : undefined;
        if (xml !== undefined) sheets.push({ name, table: sheetTable(xml, shared) });
    }
    if (sheets.length === 0) throw new WorkbookError('workbook');
    return sheets;
}
