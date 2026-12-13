import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { columnOf, isZip, readXlsx, unescapeXml, WorkbookError } from './xlsx';

// Workbooks as tools write them: LibreOffice (shared strings, a semicolon CSV converted) and openpyxl (two sheets, an
// empty row, a line break in a cell, a boolean and a number).
const fixture = (name: string): Uint8Array => new Uint8Array(readFileSync(join(import.meta.dirname, 'fixtures', name)));

describe('reading an .xlsx workbook', () => {
    it('reads a sheet of shared strings into a table: the header, then the rows as Excel numbers them', async () => {
        const [sheet, ...rest] = await readXlsx(fixture('libreoffice-systems.xlsx'));
        expect(rest).toEqual([]);
        expect(sheet?.table.headers).toEqual([
            'Anwendung',
            'Verantwortlich',
            'Vertraulichkeit',
            'Integrität',
            'Verfügbarkeit',
            'Umgebung',
            'Beschreibung',
        ]);
        expect(sheet?.table.rows).toEqual([
            { line: 2, cells: ['ERP', 'Payments', '', '', '', '', ''] },
            { line: 3, cells: ['CRM', 'Platform', 'Hoch', '', '', '', ''] },
            {
                line: 4,
                cells: [
                    'Ticketing',
                    'Security',
                    'Hoch',
                    'Normal',
                    'Normal',
                    'Produktion',
                    'Service desk; tickets & "SLAs"',
                ],
            },
        ]);
    });

    it('reads every sheet by its name; skips empty rows; keeps line breaks, booleans and numbers as written', async () => {
        const sheets = await readXlsx(fixture('openpyxl-hosts.xlsx'));
        expect(sheets.map((s) => s.name)).toEqual(['Notes', 'Hosts']);
        expect(sheets[0]?.table).toEqual({ headers: ['Read me first'], rows: [] });
        expect(sheets[1]?.table).toEqual({
            headers: ['Hostname', 'Type', 'Owner', 'Description'],
            rows: [
                { line: 2, cells: ['web-01', 'Virtual', 'Platform', 'Front end'] },
                { line: 4, cells: ['db-01', 'Physical', '', 'Line one\nline two'] },
                { line: 6, cells: ['app-02', 'TRUE', '3', ''] },
            ],
        });
    });

    it('refuses what is no workbook', async () => {
        expect(isZip(new TextEncoder().encode('name,kind\n'))).toBe(false);
        await expect(readXlsx(new TextEncoder().encode('name,kind\n'))).rejects.toBeInstanceOf(WorkbookError);
    });

    it('reads column letters and XML references', () => {
        expect(['A1', 'Z9', 'AA1', 'AB7'].map(columnOf)).toEqual([0, 25, 26, 27]);
        expect(unescapeXml('a &amp; b &lt;c&gt; &quot;d&quot; &#228; &#x1F600;')).toBe('a & b <c> "d" ä 😀');
    });
});
