// Edit sessions (ADR-003; src/Tarol.Atlas.Server/Api/DraftApi.cs): opening, edits, files, the impact, Save / PR, live
// updates (Tarol's application events, keyed by the session) and the code editor's language service. Plain fetch with the login's token: file saves send an ETag revision and
// get conflict bodies back, which the Tarol client's change calls (versions, problem mapping) do not model.
import { accessToken, push } from './api';
import type { AtlasUser } from './auth';

export type DraftStatus = 'open' | 'submitted' | 'merged' | 'discarded';
export type PullRequestStatus = 'open' | 'approved' | 'changes-requested' | 'merged' | 'abandoned';
export type Risk = 'low' | 'medium' | 'high' | 'critical';

export interface PullRequestInfo {
    host: 'github' | 'azure-devops' | 'none';
    id: string;
    url?: string;
    status: PullRequestStatus;
    mergeCommit?: string;
    risk?: Risk;
    checkedAt?: string;
}

/** `DraftInfo` (Drafts/DraftModels.cs). */
export interface Draft {
    id: string;
    title: string;
    reason: string;
    branch: string;
    baseBranch: string;
    createdBy: AtlasUser;
    createdAt: string;
    updatedAt: string;
    revision: string;
    changes: number;
    status: DraftStatus;
    conflicts: string[];
    tickets: string[];
    editors: AtlasUser[];
    pullRequest?: PullRequestInfo;
    rollback?: string;
    raisedRisk?: Risk;
    summary?: { errors: number; warnings: number; infos: number; accepted: number };
}

/** One edit operation (`EditOp`). */
export type EditOp =
    | { op: 'set'; item: string; property: string; value: string[] | null; expected?: string[]; expectAbsent?: boolean }
    | { op: 'add'; kind: string; properties: Record<string, string[]>; parent?: string; file?: string }
    | { op: 'remove'; item: string }
    | { op: 'move'; item: string; parent?: string; file?: string };

export interface EditResponse {
    draft: Draft;
    files: string[];
}

/** A file save that conflicts with someone else's change of the same lines (409). */
export interface FileConflict {
    path: string;
    current: string;
    yours: string;
    merged: string;
}

/** A field changed by someone else since the editor read it (409 on an edit): what it is now. */
export interface EditConflict {
    message: string;
    current?: string[] | null;
}

export interface ImpactResponse {
    report: { risk: Risk; riskReasons: string[] } & Record<string, unknown>;
    markdown: string;
    base: string;
    revision: string;
}

export interface PullRequestPreview {
    host: string;
    title: string;
    description: string;
    risk: Risk;
    labels: string[];
}

export interface Problem {
    code?: string;
    title?: string;
    detail?: string;
    status?: number;
}

/** The answer: the value, or the status with the body (a problem or a conflict). */
export type Answer<T> =
    | { ok: true; status: number; value: T; etag?: string }
    | { ok: false; status: number; problem: Problem; body: unknown };

async function call<T>(
    method: string,
    path: string,
    init: { json?: unknown; text?: string; ifMatch?: string } = {},
): Promise<Answer<T>> {
    const headers: Record<string, string> = { Accept: 'application/json, text/plain' };
    const token = await accessToken();
    if (token) headers['Authorization'] = `Bearer ${token}`;
    let body: string | undefined;
    if (init.json !== undefined) {
        headers['Content-Type'] = 'application/json';
        body = JSON.stringify(init.json);
    } else if (init.text !== undefined) {
        headers['Content-Type'] = 'text/plain; charset=utf-8';
        body = init.text;
    }
    if (init.ifMatch) headers['If-Match'] = `"${init.ifMatch}"`;
    let response: Response;
    try {
        response = await fetch(new URL(`api/${path}`, document.baseURI), {
            method,
            headers,
            ...(body === undefined ? {} : { body }),
        });
    } catch {
        return {
            ok: false,
            status: 0,
            problem: { code: 'Network', detail: 'The server cannot be reached.' },
            body: null,
        };
    }
    const type = response.headers.get('content-type') ?? '';
    const raw =
        response.status === 204
            ? undefined
            : type.includes('json')
              ? ((await response.json()) as unknown)
              : await response.text();
    if (response.ok) {
        const etag = response.headers.get('etag')?.replace(/^W\//, '').replace(/"/g, '');
        return { ok: true, status: response.status, value: raw as T, ...(etag ? { etag } : {}) };
    }
    const problem =
        typeof raw === 'object' && raw !== null && 'code' in raw
            ? (raw as Problem)
            : { detail: typeof raw === 'string' ? raw : response.statusText };
    return { ok: false, status: response.status, problem, body: raw };
}

const enc = encodeURIComponent;
const filePath = (path: string): string => path.split('/').map(enc).join('/');

export const listDrafts = (): Promise<Answer<Draft[]>> => call('GET', 'drafts');
export const getDraft = (id: string): Promise<Answer<Draft>> => call('GET', `drafts/${enc(id)}`);
export const openDraft = (title: string, reason: string): Promise<Answer<Draft>> =>
    call('POST', 'drafts', { json: { title, reason } });
export const updateDraft = (id: string, change: { title?: string; reason?: string }): Promise<Answer<Draft>> =>
    call('PATCH', `drafts/${enc(id)}`, { json: change });
export const discardDraft = (id: string): Promise<Answer<undefined>> => call('DELETE', `drafts/${enc(id)}`);

/** Applies operations together; `revision` refuses them (412) when the session moved on. */
export const edit = (id: string, operations: EditOp[], revision?: string): Promise<Answer<EditResponse>> =>
    call('POST', `drafts/${enc(id)}/edits`, { json: { operations, ...(revision ? { revision } : {}) } });

/** A file of the session; `etag` is the revision to save against. */
/** A property the edit form can set (`EditableField`, Language/Editing/ItemReader.cs). */
export interface EditableField {
    property: string;
    kind: 'text' | 'list' | 'flag';
    values: string[];
    references: string[];
}

/** An item as written: its declared values (not inherited ones) and what can be set (`ItemDetails`). */
export interface ItemDetails {
    path: string;
    kind: string;
    file: string;
    line: number;
    values: Record<string, string[]>;
    fields: EditableField[];
}

/** An item of the session by path (`element:web`), or the one declared at a file's line (connections). */
export const readItem = (
    id: string,
    at: { path: string } | { file: string; line: number },
): Promise<Answer<ItemDetails>> =>
    call(
        'GET',
        `drafts/${enc(id)}/item?` +
            new URLSearchParams('path' in at ? { path: at.path } : { file: at.file, line: String(at.line) }).toString(),
    );

/** The landscape files of the session, sorted (new ones included). */
export const listFiles = (id: string): Promise<Answer<string[]>> => call('GET', `drafts/${enc(id)}/files`);
export const readFile = (id: string, path: string): Promise<Answer<string>> =>
    call('GET', `drafts/${enc(id)}/files/${filePath(path)}`);

/** Saves a file; others' changes since `base` are merged, a clash of the same lines is a 409 with a {@link FileConflict}. */
export const saveFile = (id: string, path: string, text: string, base: string): Promise<Answer<EditResponse>> =>
    call('PUT', `drafts/${enc(id)}/files/${filePath(path)}`, { text, ifMatch: base });

export const impact = (id: string): Promise<Answer<ImpactResponse>> => call('GET', `drafts/${enc(id)}/impact`);

export const previewPullRequest = (
    id: string,
    rollback: string | null,
    risk: Risk | null,
): Promise<Answer<PullRequestPreview>> =>
    call('POST', `drafts/${enc(id)}/pull-request/preview`, { json: { rollback, risk } });

export const submitPullRequest = (id: string, rollback: string | null, risk: Risk | null): Promise<Answer<Draft>> =>
    call('POST', `drafts/${enc(id)}/pull-request`, { json: { rollback, risk } });

/** A live update of a session (`DraftEvent`). */
/** `DraftEvent` (Drafts/DraftModels.cs): the application event `atlas.session-changed`, keyed by the session's id. */
export interface DraftEvent {
    type: 'changed' | 'status';
    draft: string;
    revision?: string;
    author?: AtlasUser;
    items?: string[];
    files?: string[];
    status?: DraftStatus;
}

/** Someone in a session (the hub's `UiPresenceUser`: the token's `sub` and name). */
export interface PresentUser {
    id: string;
    name?: string | null;
}

/**
 * Live updates of one session; following them is being present in it. `onReconnect` runs after the connection was lost
 * and is back (events in between are not replayed: reload). Returns the close function.
 */
export function draftEvents(id: string, onEvent: (e: DraftEvent) => void, onReconnect: () => void): () => void {
    const hub = push();
    const unsubscribe = hub.subscribe<DraftEvent>('atlas.session-changed', id, (m) => {
        onEvent(m.data);
    });
    const unlisten = hub.onReconnect(onReconnect);
    return () => {
        unsubscribe();
        unlisten();
    };
}

/** Who is in a session, now and on every change; watching does not make one present. Returns the close function. */
export function draftPresence(id: string, onUsers: (users: PresentUser[]) => void): () => void {
    return push().subscribe<{ users: PresentUser[] }>('atlas.session-presence', id, (m) => {
        onUsers(m.data.users);
    });
}

// ---- the code editor's language service ------------------------------------------------------------------------------

export interface CompletionItem {
    label: string;
    type: string;
    detail?: string;
}

export interface FileProblem {
    severity: 'error' | 'warning' | 'info';
    code: string;
    message: string;
    line: number;
    column: number;
}

export interface Hover {
    from: number;
    to: number;
    markdown: string;
    definition?: SourceLocation;
}

export interface SourceLocation {
    file: string;
    line: number;
    column: number;
}

const language = <T>(id: string, op: string, path: string, text: string, offset = 0): Promise<Answer<T>> =>
    call('POST', `drafts/${enc(id)}/language/${op}`, { json: { path, text, offset } });

export const complete = (
    id: string,
    path: string,
    text: string,
    offset: number,
): Promise<Answer<{ from: number; items: CompletionItem[] }>> => language(id, 'complete', path, text, offset);
export const hover = (id: string, path: string, text: string, offset: number): Promise<Answer<Hover | undefined>> =>
    language(id, 'hover', path, text, offset);
export const definition = (
    id: string,
    path: string,
    text: string,
    offset: number,
): Promise<Answer<SourceLocation | undefined>> => language(id, 'definition', path, text, offset);
export const check = (id: string, path: string, text: string): Promise<Answer<FileProblem[]>> =>
    language(id, 'check', path, text);
