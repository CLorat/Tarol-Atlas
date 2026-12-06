// The history of an item: Tarol.Audit's change log (`GET /api/history`, mapped by Landscape.Host with MapAudit), typed by the
// generated client (`AuditRow`, read `tarolAudit`). Its query takes one target; the endpoint takes several as repeated keys
// (`target=a&target=b`, at most 100), which the client can't send yet (Tarol-Svelte request 03), so the query is written here.
import type { Page, TarolClient } from '@clorat/tarol-client';
import { requests, type AuditRow } from './api';

export type { AuditRow };

/** The most targets one request of the change log takes (Tarol.Audit's AuditQuery.MaxTargets). */
export const maxTargets = 100;

/** One event as a person reads it: who, when, what, and the fields it set (none for a lifecycle step: `retired`). */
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

/** The rows of these targets, newest first, one request per 100 targets; `more` when there is more than one page (200 rows). */
export async function readHistory(
    client: TarolClient,
    targets: readonly string[],
): Promise<{ rows: AuditRow[]; more: boolean }> {
    const { path } = requests.tarolAudit();
    const chunks = Array.from({ length: Math.ceil(targets.length / maxTargets) }, (_, i) =>
        targets.slice(i * maxTargets, (i + 1) * maxTargets),
    );
    const pages = await Promise.all(
        chunks.map((chunk) =>
            client.read<Page<AuditRow>>(
                `${path}?${chunk.map((t) => `target=${encodeURIComponent(t)}`).join('&')}&limit=200`,
            ),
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
                        r.field === undefined || r.field === null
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
    if (Array.isArray(value)) return value.length === 0 ? '—' : value.map((v) => valueText(v, label)).join(', ');
    return JSON.stringify(value);
}
