// Notes pinned to items (D-47): by the item they are about, the newest first. Pure, unit-tested in notes.test.ts.
import type { NotesRow } from './api';
import type { Snapshot } from './landscape';

/** The pinned notes of every item, by the item's id, the newest first. */
export function pinnedNotes(s: Pick<Snapshot, 'notes'>): Map<string, NotesRow[]> {
    const out = new Map<string, NotesRow[]>();
    for (const n of s.notes) if (n.state === 'Pinned') out.set(n.about, [...(out.get(n.about) ?? []), n]);
    for (const list of out.values()) list.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
    return out;
}
