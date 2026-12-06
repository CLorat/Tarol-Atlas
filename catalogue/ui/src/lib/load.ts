// Reads the whole landscape for the lists (see landscape.ts for why): every page of the eight lists and of the findings, then the details of
// every component (its frameworks) and framework (its majors). Reads go through the client's ETag cache, so a reload
// after a change costs mostly 304s.
import type { Result, TarolClient } from '@clorat/tarol-client';
import { tarol, type ComponentId, type FrameworkId } from './api';
import type { Snapshot } from './landscape';

/** A read that failed: its code (`Auth.Forbidden`, `Projection.Building`, …) for the message catalogue. */
export class LoadError extends Error {
    constructor(readonly code: string) {
        super(code);
        this.name = 'LoadError';
    }
}

function value<T>(r: Result<T>): T {
    if (r.ok) return r.value;
    throw new LoadError(r.violation.kind === 'invalid' ? 'error.generic' : r.violation.code);
}

interface Paged<T> {
    readonly items: readonly T[];
    readonly next: string | null;
}

/** Every row of a keyset-paged list (the server's maximum page size is 200). */
export async function all<T>(read: (after: string | undefined) => Promise<Result<Paged<T>>>): Promise<T[]> {
    const rows: T[] = [];
    let after: string | undefined;
    for (;;) {
        const page = value(await read(after));
        rows.push(...page.items);
        if (page.next === null) return rows;
        after = page.next;
    }
}

/** Runs `work` over the items, at most `width` at a time, keeping their order. */
export async function batched<I, O>(items: readonly I[], width: number, work: (item: I) => Promise<O>): Promise<O[]> {
    const out: O[] = new Array<O>(items.length);
    let next = 0;
    const lane = async (): Promise<void> => {
        while (next < items.length) {
            const i = next++;
            out[i] = await work(items[i] as I);
        }
    };
    await Promise.all(Array.from({ length: Math.min(width, items.length) }, lane));
    return out;
}

/** The snapshot the lists are computed from. Throws {@link LoadError} when a read is refused. */
export async function loadSnapshot(client: TarolClient): Promise<Snapshot> {
    const q = tarol(client).queries;
    const limit = 200;
    const [systems, componentRows, frameworkRows, interfaces, links, accounts, certificates, vendors, reported] =
        await Promise.all([
            all((after) => q.systems({ limit, after })),
            all((after) => q.components({ limit, after })),
            all((after) => q.frameworks({ limit, after })),
            all((after) => q.interfaces({ limit, after })),
            all((after) => q.links({ limit, after })),
            all((after) => q.accounts({ limit, after })),
            all((after) => q.certificates({ limit, after })),
            all((after) => q.vendors({ limit, after })),
            all((after) => q.tarolFindings({ limit, after })),
        ]);
    const [components, frameworks] = await Promise.all([
        batched(componentRows, 8, async (c) => value(await q.componentDetails({ component: c.id as ComponentId }))),
        batched(frameworkRows, 8, async (f) => value(await q.frameworkDetails({ framework: f.id as FrameworkId }))),
    ]);
    return { systems, components, frameworks, interfaces, links, accounts, certificates, vendors, reported };
}
