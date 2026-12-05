// A list screen's columns over rows in memory: text for the cell and the CSV, client-side sort and filters.
// Stop-gap until Tarol-Svelte has a list screen with filter UI and CSV export (catalogue/docs/upstream/tarol-svelte-01).

/** A column: its header, the cell text (also the CSV value) and an optional sort key. */
export interface TableColumn<T> {
    readonly key: string;
    readonly header: string;
    readonly text: (row: T) => string;
    /** The sort key; absent: the column does not sort. Numbers sort descending (largest first), text ascending. */
    readonly sortBy?: (row: T) => string | number;
    readonly align?: 'start' | 'end';
    /** The text may wrap (lists of names); other cells stay on one line. */
    readonly wrap?: boolean;
    /** A tone for the cell (a status), shown as a coloured mark next to the text. */
    readonly tone?: (row: T) => Tone | undefined;
    /** The cell links here (a detail page); absent: plain text. */
    readonly href?: (row: T) => string | undefined;
}

/** The tone of a status cell. */
export type Tone = 'ok' | 'warn' | 'bad' | 'muted';

/** A filter: a choice among the values a row has (a row may have several, e.g. its frameworks). */
export interface TableFilter<T> {
    readonly key: string;
    readonly label: string;
    readonly values: (row: T) => readonly string[];
    /** The text of a value; default the value itself. */
    readonly textOf?: (value: string) => string;
}

/** The distinct values of a filter over the rows, sorted by their text. */
export function choices<T>(filter: TableFilter<T>, rows: readonly T[]): { value: string; label: string }[] {
    const text = filter.textOf ?? ((v: string) => v);
    return [...new Set(rows.flatMap(filter.values))]
        .map((value) => ({ value, label: text(value) }))
        .sort((a, b) => a.label.localeCompare(b.label, 'en'));
}

/**
 * The rows that pass every chosen filter value and contain the search text (case-insensitive) in any column's text,
 * sorted by the column `sort` names (stable; ties keep the input order).
 */
export function view<T>(
    rows: readonly T[],
    columns: readonly TableColumn<T>[],
    filters: readonly TableFilter<T>[],
    chosen: Readonly<Record<string, string | null | undefined>>,
    search: string,
    sort: string | undefined,
): T[] {
    const needle = search.trim().toLocaleLowerCase('en');
    const kept = rows.filter(
        (r) =>
            filters.every((f) => {
                const want = chosen[f.key];
                return want === null || want === undefined || want === '' || f.values(r).includes(want);
            }) &&
            (needle === '' || columns.some((c) => c.text(r).toLocaleLowerCase('en').includes(needle))),
    );
    const by = columns.find((c) => c.key === sort)?.sortBy;
    if (!by) return kept;
    return kept
        .map((row, i) => ({ row, i, k: by(row) }))
        .sort((a, b) => {
            const d =
                typeof a.k === 'number' && typeof b.k === 'number'
                    ? b.k - a.k
                    : String(a.k).localeCompare(String(b.k), 'en', { numeric: true });
            return d !== 0 ? d : a.i - b.i;
        })
        .map((x) => x.row);
}

/** The direction a column sorts in (for `aria-sort`). */
export function direction<T>(column: TableColumn<T>, sample: T | undefined): 'ascending' | 'descending' {
    return sample !== undefined && typeof column.sortBy?.(sample) === 'number' ? 'descending' : 'ascending';
}

// a cell that a spreadsheet would run as a formula (=, +, -, @, tab, carriage return at the start) gets a leading '
const formula = /^[=+\-@\t\r]/;

/** RFC 4180 CSV of the columns' texts (CRLF lines, quoted when needed), safe to open in a spreadsheet. */
export function toCsv<T>(columns: readonly TableColumn<T>[], rows: readonly T[]): string {
    const cell = (value: string): string => {
        const safe = formula.test(value) ? `'${value}` : value;
        return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
    };
    return [columns.map((c) => cell(c.header)), ...rows.map((r) => columns.map((c) => cell(c.text(r))))]
        .map((line) => line.join(','))
        .join('\r\n')
        .concat('\r\n');
}
