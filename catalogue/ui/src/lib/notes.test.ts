import { describe, expect, it } from 'vitest';
import type { NotesRow } from './api';
import { pinnedNotes } from './notes';

const note = (id: string, about: string, at: string, state: NotesRow['state'] = 'Pinned'): NotesRow => ({
    id,
    about,
    text: id,
    author: 'erik',
    at,
    state,
});

describe('notes (D-47)', () => {
    it('groups the pinned notes by their item, the newest first, and leaves the unpinned out', () => {
        const by = pinnedNotes({
            notes: [
                note('old', 'erp', '2026-12-01T09:00:00Z'),
                note('new', 'erp', '2026-12-13T09:00:00Z'),
                note('gone', 'erp', '2026-12-14T09:00:00Z', 'Unpinned'),
                note('db', 'crm-db', '2026-12-10T09:00:00Z'),
            ],
        });
        expect(by.get('erp')?.map((n) => n.id)).toEqual(['new', 'old']);
        expect(by.get('crm-db')?.map((n) => n.id)).toEqual(['db']);
        expect(by.has('nothing')).toBe(false);
    });
});
