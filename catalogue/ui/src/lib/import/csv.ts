// Reading a spreadsheet export (D-70): CSV as Excel, LibreOffice and inventory tools write it. The separator is the one of
// `,`, `;` and tab that the first line uses most outside quotes (a German Excel writes `;`); fields may be quoted with `"`,
// a quote inside doubled, and a quoted field may hold the separator and line breaks. A byte order mark is dropped, CRLF and
// LF both end a line, blank lines are skipped. Pure functions, unit-tested in csv.test.ts.

/** A table read from a file: the first line's names and the lines below it. */
export interface Table {
    /** The column names of the first line, trimmed. */
    readonly headers: readonly string[];
    /** The lines below it, each with its line number in the file (1 is the header) and its cells, trimmed. */
    readonly rows: readonly { readonly line: number; readonly cells: readonly string[] }[];
}

const separators = [',', ';', '\t'] as const;

/** The separator the first line uses most outside quotes; `,` when it uses none. */
export function separatorOf(text: string): string {
    const counts = new Map<string, number>(separators.map((s) => [s, 0]));
    let quoted = false;
    for (const ch of text) {
        if (ch === '"') quoted = !quoted;
        else if (!quoted && (ch === '\n' || ch === '\r')) break;
        else if (!quoted && counts.has(ch)) counts.set(ch, (counts.get(ch) ?? 0) + 1);
    }
    let best = ',';
    let most = 0;
    for (const [s, n] of counts) {
        if (n > most) {
            best = s;
            most = n;
        }
    }
    return best;
}

/** Reads CSV text into a table. A line shorter than the header is padded with empty cells; extra cells are kept. */
export function parseCsv(input: string): Table {
    const text = input.startsWith('﻿') ? input.slice(1) : input;
    const sep = separatorOf(text);
    const lines: { line: number; cells: string[] }[] = [];
    let cells: string[] = [];
    let cell = '';
    let quoted = false;
    let line = 1;
    let start = 1;
    const endCell = (): void => {
        cells.push(cell.trim());
        cell = '';
    };
    const endLine = (): void => {
        endCell();
        if (cells.some((c) => c !== '')) lines.push({ line: start, cells });
        cells = [];
    };
    for (let i = 0; i < text.length; i++) {
        const ch = text.charAt(i);
        if (quoted) {
            if (ch === '"' && text[i + 1] === '"') {
                cell += '"';
                i++;
            } else if (ch === '"') quoted = false;
            else {
                if (ch === '\n') line++;
                cell += ch;
            }
        } else if (ch === '"') quoted = true;
        else if (ch === sep) endCell();
        else if (ch === '\r' || ch === '\n') {
            if (ch === '\r' && text[i + 1] === '\n') i++;
            endLine();
            line++;
            start = line;
        } else cell += ch;
    }
    if (cell !== '' || cells.length > 0) endLine();
    const [head, ...body] = lines;
    const headers = head?.cells ?? [];
    return {
        headers,
        rows: body.map((r) => ({
            line: r.line,
            cells:
                r.cells.length < headers.length
                    ? [...r.cells, ...Array<string>(headers.length - r.cells.length).fill('')]
                    : r.cells,
        })),
    };
}
