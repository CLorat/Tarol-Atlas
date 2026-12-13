// The lists' columns and filters: tarol-components' Column and ListFilter (ListScreen sorts, filters, searches and writes
// the CSV), with what the catalogue adds per cell: a link to a detail page and a status mark.
import type { Column, ListFilter } from '@clorat/tarol-components';

/** The tone of a status cell. */
export type Tone = 'ok' | 'warn' | 'bad' | 'muted';

/** A column: its text is the cell, the search text and the CSV value. */
export interface TableColumn<T> extends Column<T> {
    text(row: T): string;
    /** A tone for the cell (a status), shown as a coloured mark next to the text. */
    tone?(row: T): Tone | undefined;
    /** The cell links here (a detail page); absent: plain text. */
    href?(row: T): string | undefined;
    /** The cell is an owner team (D-43): its id, shown with its contact card (D-44); absent or null: text or link. */
    team?(row: T): string | null;
}

/** A filter over rows in memory: the values a row has (a row may have several, e.g. its frameworks). */
export type TableFilter<T> = ListFilter<T> & { values(row: T): readonly string[] };
