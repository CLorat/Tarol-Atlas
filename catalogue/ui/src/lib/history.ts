// The history of an item: Tarol.Audit's change log (`GET /api/history`, mapped by Landscape.Host with MapAudit). The
// endpoint is not in the OpenAPI document (Tarol-Net request 04), so it is read untyped through the client (`read`, with
// its sign-in and cache) and its rows are typed here from Tarol.Audit's AuditEndpoints.
import type { Result, TarolClient } from '@clorat/tarol-client';

/** One row of the change log: one field of one event (or a read or denial). */
export interface AuditRow {
    readonly id: string;
    readonly at: string;
    readonly kind: 'Created' | 'Changed' | 'Removed' | 'Read' | 'Denied';
    readonly actor: { readonly kind: string; readonly id: string; readonly onBehalfOf?: string };
    /** `software_system`, `component`, `link`, `framework`. */
    readonly streamType: string;
    readonly target: string;
    readonly stream: string;
    /** The event's alias, `software_system.planned`. */
    readonly event?: string;
    readonly field?: string;
    /** The member's value as the event stored it (JSON). */
    readonly before?: unknown;
    readonly after?: unknown;
}

interface AuditPage {
    readonly items: readonly AuditRow[];
    readonly next: string | null;
}

/** One event as a person reads it: who, when, what, and the fields it set. */
export interface Change {
    readonly at: string;
    readonly actor: string;
    readonly streamType: string;
    readonly target: string;
    /** The event's name without the stream type: `planned`, `owner_changed`. */
    readonly event: string;
    readonly created: boolean;
    readonly fields: readonly { readonly field: string; readonly before: unknown; readonly after: unknown }[];
}

/** The rows of these targets, newest first; `more` when a target has more than one page (200 rows). */
export async function readHistory(
    client: TarolClient,
    targets: readonly string[],
): Promise<{ rows: AuditRow[]; more: boolean }> {
    const pages = await Promise.all(
        targets.map((t): Promise<Result<AuditPage>> =>
            client.read<AuditPage>(`/api/history?target=${encodeURIComponent(t)}&limit=200`),
        ),
    );
    const rows: AuditRow[] = [];
    let more = false;
    for (const page of pages) {
        if (!page.ok) throw new Error(page.violation.kind === 'invalid' ? 'error.generic' : page.violation.code);
        rows.push(...page.value.items);
        more ||= page.value.next !== null;
    }
    return { rows, more };
}

/** The rows grouped into events (the rows of one event share its time, stream and alias), newest first. */
export function changes(rows: readonly AuditRow[]): Change[] {
    const byEvent = new Map<string, AuditRow[]>();
    for (const r of rows) {
        if (r.kind === 'Read' || r.kind === 'Denied') continue;
        const key = `${r.at}|${r.target}|${r.event ?? ''}`;
        byEvent.set(key, [...(byEvent.get(key) ?? []), r]);
    }
    return [...byEvent.values()]
        .flatMap(([first, ...rest]): Change[] => {
            if (!first) return [];
            const group = [first, ...rest];
            const event = first.event ?? '';
            const change: Change = {
                at: first.at,
                actor: first.actor.onBehalfOf ? `${first.actor.id} (${first.actor.onBehalfOf})` : first.actor.id,
                streamType: first.streamType,
                target: first.target,
                event: event.startsWith(`${first.streamType}.`) ? event.slice(first.streamType.length + 1) : event,
                created: group.some((r) => r.kind === 'Created'),
                fields: group
                    .flatMap((r) =>
                        r.field === undefined
                            ? []
                            : [{ field: r.field, before: r.before ?? null, after: r.after ?? null }],
                    )
                    .sort((a, b) => a.field.localeCompare(b.field, 'en')),
            };
            return [change];
        })
        .sort((a, b) => (a.at === b.at ? a.target.localeCompare(b.target) : a.at < b.at ? 1 : -1));
}

/** A value as the history shows it: ids by their name (`label`), strings as they are, lists and records as JSON. */
export function valueText(value: unknown, label: (id: string) => string | undefined): string {
    if (value === null || value === undefined) return '—';
    if (typeof value === 'string') return label(value) ?? value;
    if (typeof value === 'number' || typeof value === 'boolean') return String(value);
    return JSON.stringify(value);
}
