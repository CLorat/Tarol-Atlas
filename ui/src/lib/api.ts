// The server's REST API (src/Tarol.Atlas.Server/Api): reads through @clorat/tarol-client (ETag revalidation, problem
// details as values), the live revision stream as server-sent events, and Tarol's message hub (/tarol/messages) for the
// edit sessions' live updates.
import { createClient, type Result, type TokenProvider } from '@clorat/tarol-client';
import { connectPush, type PushClient } from '@clorat/tarol-client/push';
import type { Analysis, DiagramSpec } from './model/types';

/** `GET /api/landscape` (Contracts.cs `LandscapeInfo`). */
export interface LandscapeInfo {
    configured: boolean;
    exampleAvailable: boolean;
    webhook: boolean;
    source?: string;
    revision?: string;
    loadedAt?: string;
    lastAttempt?: string;
    /** Why the last reload failed; the last good snapshot stays served. */
    loadError?: string;
    asOf?: string;
    title?: string;
    files: string[];
    counts?: { zones: number; elements: number; connections: number; rules: number; systems: number; risks: number };
    summary?: { errors: number; warnings: number; infos: number; accepted: number };
    diagram?: DiagramSpec;
}

export type ViewKind = 'network' | 'systems' | 'servers';

/** The API's base URL, next to the page (the server may run under a path base). */
export const apiBase = (): string => new URL('api', document.baseURI).href;

let tokens: TokenProvider | undefined;
let client = createClient({ baseUrl: apiBase() });

/** After a login: every request carries the token (and is repeated once after a refresh on 401). */
export function useTokens(provider: TokenProvider): void {
    tokens = provider;
    client = createClient({ baseUrl: apiBase(), tokens: provider });
    hub?.close(); // connects again, with the token, when it is used next
    hub = null;
}

let hub: PushClient | null = null;

/** The message hub (Tarol.Messaging.SignalR), connected on first use; it reconnects and resubscribes by itself. */
export function push(): PushClient {
    hub ??= connectPush({ url: new URL('tarol/messages', document.baseURI).href, ...(tokens ? { tokens } : {}) });
    return hub;
}

/** The API client (for other modules: drafts, the code editor). */
export const api = (): typeof client => client;

/** The current access token, for what cannot send headers (EventSource) and for plain fetches. */
export async function accessToken(): Promise<string | null> {
    return tokens ? await tokens.token() : null;
}

/** A URL of a server-sent event stream; EventSource cannot send headers, so the token goes in the query. */
export async function streamUrl(path: string): Promise<string> {
    const url = new URL(`api/${path}`, document.baseURI);
    const token = await accessToken();
    if (token) url.searchParams.set('access_token', token);
    return url.href;
}

export const landscapeInfo = (): Promise<Result<LandscapeInfo>> => client.read<LandscapeInfo>('/landscape');

/** A view of the analysis: the network as modelled, the systems view (one system opened, or none), the servers view. */
export const view = (kind: ViewKind, open?: string | null, draft?: string | null): Promise<Result<Analysis>> => {
    const query: Record<string, string> = {};
    if (open) query['open'] = open;
    if (draft) query['draft'] = draft; // an edit session's landscape instead of main
    return client.read<Analysis>(`/views/${kind}`, { query });
};

/** Loads the bundled example (only while no source is configured). */
export const loadExample = (): Promise<Result<LandscapeInfo>> =>
    client.change<LandscapeInfo>({ method: 'POST', path: '/example' });

/** Calls `onRevision` for every published snapshot (and once at connect); the browser reconnects by itself. */
export function revisions(onRevision: (revision: string) => void, onState: (open: boolean) => void): () => void {
    let source: EventSource | null = null;
    let closed = false;
    void streamUrl('events').then((url) => {
        if (closed) return;
        source = new EventSource(url);
        listen(source);
    });
    return () => {
        closed = true;
        source?.close();
    };

    function listen(source: EventSource): void {
        source.addEventListener('revision', (e) => {
            try {
                const data = JSON.parse((e as MessageEvent<string>).data) as { revision: string };
                onRevision(data.revision);
            } catch {
                /* a malformed event is ignored; the next one reloads */
            }
        });
        source.onopen = () => {
            onState(true);
        };
        source.onerror = () => {
            onState(false);
        };
    }
}
