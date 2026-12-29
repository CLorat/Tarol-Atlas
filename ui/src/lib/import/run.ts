/**
 * Sends an import's commands one after another, as the signed-in editor (D-146). Each command is a change of its own, as if
 * typed: the server's guards decide it, and the history shows it. A refused one is noted and the rest goes on without what
 * depended on it; a lost connection or an expired sign-in stops the run, which can go on from there.
 */
import type { ChangeRequest, Result } from '@clorat/tarol-client';
import { requests } from '../api';
import { requestOf } from './rows';
import { targets, type Resolved, type Step } from './plan';

export type Outcome =
    | { readonly kind: 'done' }
    | { readonly kind: 'refused'; readonly code: string; readonly field?: string }
    /** Not sent: what it names was refused. */
    | { readonly kind: 'blocked'; readonly by: string };

/** What a run has done so far; the next one goes on from it. */
export interface Progress {
    readonly outcomes: Map<string, Outcome>;
    /** The new items' ids by their rows. */
    readonly ids: Map<string, string>;
}
export const newProgress = (): Progress => ({ outcomes: new Map(), ids: new Map() });

export type Send = (request: ChangeRequest<unknown>, options: { key: string }) => Promise<Result<unknown>>;

// not an answer to the command but none at all: the same command can be sent again
const interrupted = (status: number): boolean => status === 0 || status === 401 || status === 429 || status >= 500;

/** Runs the steps without an outcome. Answers the code that stopped it, or nothing when it came to the end or was told to stop. */
export async function run(
    steps: readonly Step[],
    progress: Progress,
    send: Send,
    each: () => boolean = () => true,
): Promise<string | undefined> {
    const all = requests as unknown as Readonly<
        Record<string, (input: Readonly<Record<string, unknown>>) => ChangeRequest<unknown>>
    >;
    for (const step of steps) {
        if (progress.outcomes.has(step.key)) continue;
        const missing = targets(step.input).find((t) => 'row' in t && !progress.ids.has(t.row));
        if (missing && 'row' in missing) {
            progress.outcomes.set(step.key, { kind: 'blocked', by: missing.row });
        } else {
            const request = all[requestOf(step.command)];
            if (!request) throw new Error(`no request for ${step.command}`);
            const id = (v: Resolved): unknown =>
                typeof v !== 'object' || v === null
                    ? v
                    : Array.isArray(v)
                      ? (v as readonly Resolved[]).map(id)
                      : 'id' in v
                        ? v.id
                        : 'row' in v
                          ? progress.ids.get(v.row)
                          : v;
            const input = Object.fromEntries(Object.entries(step.input).map(([field, v]) => [field, id(v)]));
            const result = await send(request(input), { key: step.key });
            if (result.ok) {
                progress.outcomes.set(step.key, { kind: 'done' });
                const made = result.value as { readonly id?: string } | undefined;
                if (step.makes !== undefined) progress.ids.set(step.makes, made?.id ?? '');
            } else {
                const { violation, status } = result;
                if (interrupted(status)) return violation.kind === 'error' ? violation.code : 'error.generic';
                if (violation.kind === 'error') {
                    progress.outcomes.set(step.key, { kind: 'refused', code: violation.code });
                } else {
                    const [field, codes] = Object.entries(violation.errors)[0] ?? ['', []];
                    progress.outcomes.set(step.key, {
                        kind: 'refused',
                        code: codes[0] ?? 'error.generic',
                        ...(field ? { field } : {}),
                    });
                }
            }
        }
        if (!each()) return undefined;
    }
    return undefined;
}
