// Bulk edit (D-53, ADR-006 E-15): one command for every selected row, each run on its own through the generated client, so
// every row gets the model's own checks; what succeeded and what was refused (with the model's message) is summed up after.
// Pure parts here (the actions' values, the summary), unit-tested in bulk.test.ts; the page part is BulkEdit.svelte.
import type { Result } from '@clorat/tarol-client';
import type { tarol } from './api';
import type { Snapshot } from './landscape';

/** The generated changes (`tarol(client).changes`). */
export type Changes = ReturnType<typeof tarol>['changes'];

/** A value a bulk action sets: its value, `''` for none (clears it), and its label. */
export interface BulkOption {
    readonly value: string;
    readonly label: string;
}

/** One command a list offers for its selected rows. */
export interface BulkAction<T> {
    /** The command's request name: its label is the Actions menu's. */
    readonly command: string;
    /** The label of the value it sets ("Owner team", "Host"). */
    readonly input: string;
    /** The values to choose from, over the landscape. */
    readonly options: (s: Snapshot) => readonly BulkOption[];
    /** Runs the command for one row with the chosen value. */
    readonly run: (changes: Changes, row: T, value: string) => Promise<Result<unknown>>;
}

/** The outcome for one row. */
export interface BulkOutcome {
    readonly item: string;
    readonly ok: boolean;
    /** The message id of a refusal (the model's code, `Component.ComponentDecommissioned`), or a field's (`Required`). */
    readonly code: string | null;
}

/** A row's outcome from the change's result. */
export function outcomeOf(item: string, r: Result<unknown>): BulkOutcome {
    if (r.ok) return { item, ok: true, code: null };
    const v = r.violation;
    if (v.kind === 'error') return { item, ok: false, code: v.code };
    const first = Object.values(v.errors)[0]?.[0];
    return { item, ok: false, code: first ?? 'error.generic' };
}

/** How many succeeded and were refused, and the refusals in the order they ran. */
export function summary(outcomes: readonly BulkOutcome[]): {
    readonly changed: number;
    readonly refused: readonly BulkOutcome[];
} {
    return { changed: outcomes.filter((o) => o.ok).length, refused: outcomes.filter((o) => !o.ok) };
}

/** Runs the action for every row, one after the other (each change its own commit, as an editor would). */
export async function runBulk<T>(
    changes: Changes,
    action: BulkAction<T>,
    rows: readonly T[],
    value: string,
    name: (row: T) => string,
    onprogress?: (done: number) => void,
): Promise<BulkOutcome[]> {
    const outcomes: BulkOutcome[] = [];
    for (const row of rows) {
        outcomes.push(outcomeOf(name(row), await action.run(changes, row, value)));
        onprogress?.(outcomes.length);
    }
    return outcomes;
}
