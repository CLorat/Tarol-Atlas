/** Import workbooks for the tests: the template the app offers, filled in as a person would. Node only. */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { crc32, deflateRawSync, inflateRawSync } from 'node:zlib';
import { columnIndex } from './xlsx';

/** The template in `public/`, from the folder the tests run in (`ui/`). */
export const template = (): Uint8Array => new Uint8Array(readFileSync(resolve('public/atlas-import.xlsx')));

export function unzip(bytes: Uint8Array): Map<string, string> {
    const b = Buffer.from(bytes);
    const files = new Map<string, string>();
    let at = b.readUInt32LE(b.length - 6);
    for (let i = b.readUInt16LE(b.length - 12); i > 0; i -= 1) {
        const [name, extra, comment] = [b.readUInt16LE(at + 28), b.readUInt16LE(at + 30), b.readUInt16LE(at + 32)];
        const local = b.readUInt32LE(at + 42);
        const start = local + 30 + b.readUInt16LE(local + 26) + b.readUInt16LE(local + 28);
        const data = b.subarray(start, start + b.readUInt32LE(at + 20));
        const text = b.readUInt16LE(at + 10) === 8 ? inflateRawSync(data) : data;
        files.set(b.toString('utf8', at + 46, at + 46 + name), text.toString('utf8'));
        at += 46 + name + extra + comment;
    }
    return files;
}

export function zip(files: ReadonlyMap<string, string>, stored = false): Uint8Array {
    const parts: Buffer[] = [];
    const directory: Buffer[] = [];
    let offset = 0;
    for (const [name, text] of files) {
        const data = Buffer.from(text, 'utf8');
        const packed = stored ? data : deflateRawSync(data);
        const head = Buffer.alloc(26);
        head.writeUInt16LE(20, 0);
        head.writeUInt16LE(0x0800, 2);
        head.writeUInt16LE(stored ? 0 : 8, 4);
        head.writeUInt32LE(crc32(data), 10);
        head.writeUInt32LE(packed.length, 14);
        head.writeUInt32LE(data.length, 18);
        head.writeUInt16LE(Buffer.byteLength(name), 22);
        const end = Buffer.alloc(14);
        end.writeUInt32LE(offset, 10);
        parts.push(Buffer.from([0x50, 0x4b, 3, 4]), head, Buffer.from(name), packed);
        directory.push(Buffer.from([0x50, 0x4b, 1, 2, 20, 0]), head, end, Buffer.from(name));
        offset += 30 + Buffer.byteLength(name) + packed.length;
    }
    const size = directory.reduce((n, d) => n + d.length, 0);
    const last = Buffer.alloc(22);
    last.writeUInt32LE(0x06054b50, 0);
    last.writeUInt16LE(files.size, 8);
    last.writeUInt16LE(files.size, 10);
    last.writeUInt32LE(size, 12);
    last.writeUInt32LE(offset, 16);
    return new Uint8Array(Buffer.concat([...parts, ...directory, last]));
}

const escape = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const cells = (row: string): Map<string, string> =>
    new Map([...row.matchAll(/<c r="([A-Z]+)\d+"(?:[^>]*\/>|[\s\S]*?<\/c>)/g)].map((m) => [m[1] ?? '', m[0]] as const));
const textOf = (cell: string | undefined): string =>
    (/<t[^>]*>([\s\S]*?)<\/t>/.exec(cell ?? '')?.[1] ?? '')
        .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
        .replace(/&amp;/g, '&');

/** A sheet's rows to fill in: by the columns' headings, or its own example (the template's fifth row). */
export type Filled = readonly (Readonly<Record<string, string | number | boolean>> | 'example')[];

/** The template with rows filled in from row 7 on, sheet by sheet. */
export function fill(sheets: Readonly<Record<string, Filled>> | 'examples'): Uint8Array {
    const files = unzip(template());
    const book = files.get('xl/workbook.xml') ?? '';
    const relations = files.get('xl/_rels/workbook.xml.rels') ?? '';
    const names = [...book.matchAll(/<sheet [^>]*?name="([^"]+)"[^>]*?r:id="([^"]+)"/g)].map(
        (m) => [textOf(`<t>${m[1] ?? ''}</t>`), m[2] ?? ''] as const,
    );
    const wanted: Readonly<Record<string, Filled>> =
        sheets === 'examples'
            ? Object.fromEntries(
                  names.filter(([n]) => n !== 'Start' && n !== 'Listen').map(([n]) => [n, ['example'] as const]),
              )
            : sheets;
    for (const [sheet, rows] of Object.entries(wanted)) {
        const id = names.find(([n]) => n === sheet)?.[1];
        const tag = [...relations.matchAll(/<Relationship [^>]*>/g)].find((m) =>
            m[0].includes(`Id="${id ?? ''}"`),
        )?.[0];
        const path = `xl/${(/Target="([^"]+)"/.exec(tag ?? '')?.[1] ?? '').replace(/^\/xl\//, '')}`;
        let xml = files.get(path);
        if (id === undefined || xml === undefined) throw new Error(`no sheet ${sheet}`);
        const row = (n: number): string => new RegExp(`<row r="${n}"[\\s\\S]*?</row>`).exec(xml ?? '')?.[0] ?? '';
        const [keys, example, headings] = [cells(row(3)), cells(row(5)), cells(row(6))];
        rows.forEach((values, i) => {
            const n = 7 + i;
            const now = cells(row(n));
            if (values === 'example') {
                for (const [at, cell] of example)
                    if (at !== 'A' && textOf(keys.get(at)) !== 'berechnet')
                        now.set(at, cell.replace(`r="${at}5"`, `r="${at}${n}"`));
            } else {
                for (const [heading, value] of Object.entries(values)) {
                    const at = [...headings].find(([, h]) => textOf(h).replace(/ \*$/, '') === heading)?.[0];
                    if (!at) throw new Error(`no column ${heading} on ${sheet}`);
                    now.set(
                        at,
                        typeof value === 'number'
                            ? `<c r="${at}${n}"><v>${value}</v></c>`
                            : typeof value === 'boolean'
                              ? `<c r="${at}${n}" t="b"><v>${value ? 1 : 0}</v></c>`
                              : `<c r="${at}${n}" t="inlineStr"><is><t>${escape(value)}</t></is></c>`,
                    );
                }
            }
            const line = [...now].sort(([a], [b]) => columnIndex(a) - columnIndex(b)).map(([, c]) => c);
            xml = (xml ?? '').replace(row(n), () => `<row r="${n}">${line.join('')}</row>`);
        });
        files.set(path, xml);
    }
    return zip(files);
}

/** A workbook of one's own: each sheet's rows from row 1 as cell XML content (`<v>1</v>` with its type). */
export function raw(
    sheets: Readonly<Record<string, string>>,
    more: Readonly<Record<string, string>> = {},
    stored = false,
): Uint8Array {
    const names = Object.keys(sheets);
    return zip(
        new Map([
            [
                'xl/workbook.xml',
                `<workbook><sheets>${names.map((n, i) => `<sheet name="${n}" sheetId="${i + 1}" r:id="r${i}"/>`).join('')}</sheets></workbook>`,
            ],
            [
                'xl/_rels/workbook.xml.rels',
                `<Relationships>${names.map((_, i) => `<Relationship Id="r${i}" Type="x/worksheet" Target="worksheets/s${i}.xml"/>`).join('')}</Relationships>`,
            ],
            ...names.map((n, i): [string, string] => [
                `xl/worksheets/s${i}.xml`,
                `<worksheet><cols><col min="1"/></cols><sheetData>${sheets[n] ?? ''}</sheetData></worksheet>`,
            ]),
            ...Object.entries(more),
        ]),
        stored,
    );
}
