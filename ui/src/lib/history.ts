// The change history on the detail pages (D-132): which pages get it, who is offered it, and which aggregate an id in a
// changed value belongs to, so the page can name it. The list itself is Tarol-Svelte's (`changeHistory`, `ChangeHistory`).
import { changeOwner } from '@clorat/tarol-components';
import type { Change } from '@clorat/tarol-svelte';

/**
 * The roles Atlas.Host's policy `history` lets read `/api/history` (Program.cs): who may read the organisation may read
 * how it came to be. The audit entry is not part of the model, so the generated `access` cannot say it (upstream
 * suggestion 96); change both together. The server decides, this only hides what it would refuse.
 */
export const historyReaders: readonly string[] = ['viewer', 'editor'];

/** Whether the history is offered to a caller with these roles. */
export function mayReadHistory(roles: readonly string[]): boolean {
    return roles.some((r) => historyReaders.includes(r));
}

/** What `history.ts` reads of the generated `app.reads`: a read's kind, its aggregate and which aggregate each member refers to. */
export type Reads = Readonly<
    Record<
        string,
        {
            readonly kind: string;
            readonly aggregate?: string | undefined;
            readonly references?: Readonly<Record<string, string>> | undefined;
        }
    >
>;

/** The requests of the model's detail pages (every read of kind `view`): each gets the history beside its fields. */
export function viewRequests(reads: Reads): string[] {
    return Object.entries(reads)
        .filter(([, r]) => r.kind === 'view')
        .map(([request]) => request);
}

/**
 * Which aggregate each member of an aggregate refers to, from all of its reads together: the detail page may leave out a
 * member that a list shows, and the history names the stored member whichever read shows it.
 */
export function referencesOf(reads: Reads, aggregate: string): Readonly<Record<string, string>> {
    const out: Record<string, string> = {};
    for (const r of Object.values(reads)) if (r.aggregate === aggregate) Object.assign(out, r.references);
    return out;
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** What `referencedIds` reads of a change. */
export type ChangedValues = Pick<Change, 'event' | 'streamType' | 'fields'>;

/**
 * The ids in the changes' values, each with the aggregate it refers to: a changed member that the model's reads know as
 * a reference (one id or a list of ids), and inside a record the keys that are such members. An id of a member no read
 * knows as a reference is left out (it is shown as the id).
 */
export function referencedIds(changes: readonly ChangedValues[], reads: Reads): Map<string, string> {
    const out = new Map<string, string>();
    const walk = (
        value: unknown,
        aggregate: string | undefined,
        references: Readonly<Record<string, string>>,
    ): void => {
        if (typeof value === 'string') {
            if (aggregate !== undefined && uuid.test(value)) out.set(value, aggregate);
        } else if (Array.isArray(value)) {
            for (const x of value) walk(x, aggregate, references);
        } else if (value !== null && typeof value === 'object') {
            for (const [k, x] of Object.entries(value)) walk(x, references[k], references);
        }
    };
    for (const c of changes) {
        const references = referencesOf(reads, changeOwner(c));
        for (const f of c.fields) {
            walk(f.before, references[f.field], references);
            walk(f.after, references[f.field], references);
        }
    }
    return out;
}

/** A row of a picker's list. */
type Row = Readonly<Record<string, unknown>>;

/** The names of a list's rows by id: the member the model names the aggregate by (`picker.label`), when it is a text. */
export function rowNames(rows: readonly Row[], label: string): Map<string, string> {
    const out = new Map<string, string>();
    for (const r of rows) {
        const id = r['id'];
        const name = r[label];
        if (typeof id === 'string' && typeof name === 'string' && name !== '') out.set(id, name);
    }
    return out;
}
