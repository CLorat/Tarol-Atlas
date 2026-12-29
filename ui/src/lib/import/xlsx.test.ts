import { describe, expect, it } from 'vitest';
import { raw, template } from './testworkbook';
import { columnName, dayOf, readWorkbook } from './xlsx';

const cell = async (xml: string, more: Record<string, string> = {}): Promise<unknown> =>
    (await readWorkbook(raw({ S: `<row r="1">${xml}</row>` }, more))).sheets[0]!.rows.get(1)?.get('A');

describe('reading an .xlsx', () => {
    it('reads numbers, texts, yes and no, and what a formula gave', async () => {
        expect(await cell('<c r="A1" s="4"><v>5.0999999999999996</v></c>')).toBe(5.1);
        expect(await cell('<c r="A1" t="b"><v>1</v></c>')).toBe(true);
        expect(await cell('<c r="A1" t="str"><f>B1&amp;"x"</f><v>K&#252;hlraum &amp; Rampe</v></c>')).toBe(
            'Kühlraum & Rampe',
        );
        expect(await cell('<c r="A1" t="inlineStr"><is><t xml:space="preserve">a_x000D_b</t></is></c>')).toBe('a\rb');
        expect(await cell('<c r="A1" t="e"><f>1/0</f><v>#DIV/0!</v></c>')).toEqual({ error: '#DIV/0!' });
        expect(await cell('<c r="A1" s="4"/>')).toBeUndefined();
    });

    it('reads shared strings with their runs joined and phonetic hints left out', async () => {
        const strings =
            '<sst><si><t>no</t></si><si><r><t>Kühl</t></r><r><t>raum</t></r><rPh sb="0" eb="1"><t>x</t></rPh></si></sst>';
        expect(await cell('<c r="A1" t="s"><v>1</v></c>', { 'xl/sharedStrings.xml': strings })).toBe('Kühlraum');
    });

    it('reads files with a namespace prefix, cells without a place, and files stored unpacked', async () => {
        const xml = '<x:row><x:c><x:v>1</x:v></x:c><x:c r="AB1"><x:v>2</x:v></x:c></x:row>';
        const book = await readWorkbook(raw({ S: xml }, {}, true));
        expect([...book.sheets[0]!.rows.get(1)!]).toEqual([
            ['A', 1],
            ['AB', 2],
        ]);
        expect([columnName(1), columnName(26), columnName(28), columnName(703)]).toEqual(['A', 'Z', 'AB', 'AAA']);
    });

    it('counts days as Excel does', () => {
        expect(dayOf(46387, false)).toBe('2026-12-31');
        expect(dayOf(46387.75, false)).toBe('2026-12-31');
        expect(dayOf(46387 - 1462, true)).toBe('2026-12-31');
        expect(dayOf(61, false)).toBe('1900-03-01');
        expect(dayOf(12, false)).toBeUndefined();
        expect(dayOf(1e12, false)).toBeUndefined();
    });

    it('refuses what is no workbook, is damaged, or is larger than it should be, also once unpacked', async () => {
        const code = (bytes: Uint8Array, file = 1e9, unpacked = 1e9) =>
            expect(readWorkbook(bytes, { file, unpacked })).rejects;
        await code(new TextEncoder().encode('Hostname;Art\nhh-srv-01;Physisch')).toThrow('import.file.notXlsx');
        await code(new Uint8Array()).toThrow('import.file.notXlsx');
        const good = raw({ S: `<row r="1"><c r="A1"><v>1</v></c></row>${' '.repeat(100_000)}` });
        await code(good, good.length - 1).toThrow('import.file.tooLarge');
        await code(good, 1e9, 50_000).toThrow('import.file.tooLarge');
        await code(good.slice(0, good.length / 2)).toThrow('import.file.notXlsx');
        const broken = good.slice();
        broken.fill(0xff, 60, 200);
        await code(broken).toThrow('import.file.damaged');
    });

    it('reads the template', async () => {
        const book = await readWorkbook(template());
        expect(book.sheets).toHaveLength(61);
        expect(
            book.sheets
                .find((s) => s.name === 'GEB Räume')
                ?.rows.get(3)
                ?.get('C'),
        ).toBe('AddSpace.site');
    });
});
