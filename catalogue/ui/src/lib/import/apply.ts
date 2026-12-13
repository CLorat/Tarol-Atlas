// Applying a planned import (D-71): each line that is new or changed becomes the model's commands, run one after another in
// the order of the file, as the person signed in; each change is in the item's history like any other. A line is done when
// all its commands were accepted. The first command the backend refuses stops the run: that line says why, the lines after
// it are not run, and the file can be applied again (the lines done match by name and are unchanged then). Commands that
// set several fields at once (ChangePerson, ChangeTeam, ChangeHost) take what the line doesn't give from the item's details,
// read just before. Pure over an injected client, unit-tested in apply.test.ts.
import type { ChangeRequest, Result } from '@clorat/tarol-client';
import {
    requests,
    type ComponentId,
    type HostDetails,
    type HostId,
    type IdOfHost,
    type IdOfPerson,
    type IdOfSoftwareSystem,
    type IdOfTeam,
    type PersonDetails,
    type PersonId,
    type SoftwareSystemId,
    type SystemDetails,
    type TeamDetails,
    type TeamId,
    type ComponentKind,
    type EnvironmentKind,
    type HostKind,
    type ProtectionNeed,
} from '../api';
import type { ImportKind, PlannedLine, Value } from './plan';

/** What the apply step needs of the client: run a change, read a view. */
export interface Io {
    change<T>(request: ChangeRequest<T>): Promise<Result<T>>;
    read<T>(path: string): Promise<Result<T>>;
}

/** How one line ended. */
export type Outcome =
    | { readonly line: number; readonly status: 'done'; readonly id: string }
    | {
          readonly line: number;
          readonly status: 'refused';
          readonly code: string;
          readonly requestId?: string | undefined;
      }
    | { readonly line: number; readonly status: 'skipped' }
    /** The item changed since the preview was built: these fields no longer hold what the preview showed; `current` is
     * what they hold now, read from the item's details (the lists may not have caught up yet). */
    | {
          readonly line: number;
          readonly status: 'stale';
          readonly id: string;
          readonly fields: readonly string[];
          readonly current: Readonly<Record<string, Value>>;
      };

// a line's values, read by type
const str = (v: Readonly<Record<string, Value>>, k: string): string | undefined => {
    const x = v[k];
    return typeof x === 'string' ? x : undefined;
};
const list = (v: Readonly<Record<string, Value>>, k: string): string[] | undefined => {
    const x = v[k];
    return x === null || x === undefined || typeof x === 'string' ? undefined : [...x];
};

class Refused extends Error {
    constructor(
        readonly code: string,
        readonly requestId: string | undefined,
    ) {
        super(code);
    }
}

// the first code of what the backend refused: a coded problem, else the first field's code
function codeOf(r: Extract<Result<unknown>, { ok: false }>): string {
    const v = r.violation;
    if (v.kind === 'invalid') return Object.values(v.errors)[0]?.[0] ?? 'Invalid';
    return v.code;
}

async function run<T>(io: Io, request: ChangeRequest<T>): Promise<T> {
    const r = await io.change(request);
    if (!r.ok) throw new Refused(codeOf(r), r.requestId);
    return r.value;
}

async function details<T>(io: Io, path: string): Promise<T> {
    const r = await io.read<T>(path);
    if (!r.ok) throw new Refused(codeOf(r), r.requestId);
    return r.value;
}

// the commands of one line; returns the item's id
async function applyLine(kind: ImportKind, l: PlannedLine, io: Io, reason: string): Promise<string> {
    const v = l.values;
    const has = (k: string): boolean => v[k] !== undefined;
    const changed = (k: string): boolean => l.changes.some((c) => c.field === k);
    const desc = str(v, 'description');
    switch (kind) {
        case 'people': {
            if (!l.id) {
                const r = await run(
                    io,
                    requests.addPerson({
                        name: str(v, 'name') ?? '',
                        mail: str(v, 'mail') ?? null,
                        phone: str(v, 'phone') ?? null,
                        login: str(v, 'login') ?? null,
                        identityProvider: null,
                    }),
                );
                return r.id;
            }
            const person = l.id as PersonId;
            const d = await details<PersonDetails>(io, requests.personDetails({ person }).path);
            await run(
                io,
                requests.changePerson({
                    person,
                    name: d.name,
                    mail: str(v, 'mail') ?? d.mail,
                    phone: str(v, 'phone') ?? d.phone,
                    login: str(v, 'login') ?? d.login,
                    identityProvider: d.identityProvider,
                }),
            );
            return l.id;
        }
        case 'teams': {
            if (!l.id) {
                const r = await run(
                    io,
                    requests.formTeam({
                        name: str(v, 'name') ?? '',
                        description: desc ?? null,
                        mail: str(v, 'mail') ?? null,
                        chat: str(v, 'chat') ?? null,
                        phone: str(v, 'phone') ?? null,
                        onCall: null,
                        onCallSchedule: null,
                        members: (list(v, 'members') ?? []) as IdOfPerson[],
                    }),
                );
                return r.id;
            }
            const team = l.id as TeamId;
            if (['description', 'mail', 'chat', 'phone'].some(changed)) {
                const d = await details<TeamDetails>(io, requests.teamDetails({ team }).path);
                await run(
                    io,
                    requests.changeTeam({
                        team,
                        description: desc ?? d.description,
                        mail: str(v, 'mail') ?? d.mail,
                        chat: str(v, 'chat') ?? d.chat,
                        phone: str(v, 'phone') ?? d.phone,
                        onCall: d.onCall,
                        onCallSchedule: d.onCallSchedule,
                    }),
                );
            }
            if (changed('members')) {
                await run(io, requests.setTeamMembers({ team, members: (list(v, 'members') ?? []) as IdOfPerson[] }));
            }
            return l.id;
        }
        case 'systems': {
            if (!l.id) {
                const r = await run(
                    io,
                    requests.planSystem({
                        name: str(v, 'name') ?? '',
                        team: (str(v, 'team') ?? null) as IdOfTeam | null,
                        description: desc ?? null,
                        confidentiality: str(v, 'confidentiality') as ProtectionNeed,
                        integrity: str(v, 'integrity') as ProtectionNeed,
                        availability: str(v, 'availability') as ProtectionNeed,
                        environment: str(v, 'environment') as EnvironmentKind,
                    }),
                );
                return r.id;
            }
            const softwareSystem = l.id as SoftwareSystemId;
            if (changed('team')) {
                await run(
                    io,
                    requests.changeSystemOwner({ softwareSystem, team: (str(v, 'team') ?? null) as IdOfTeam | null }),
                );
            }
            if (['confidentiality', 'integrity', 'availability'].some(changed)) {
                const d = await details<SystemDetails>(io, requests.systemDetails({ softwareSystem }).path);
                await run(
                    io,
                    requests.classifySystem({
                        softwareSystem,
                        confidentiality: (str(v, 'confidentiality') as ProtectionNeed | undefined) ?? d.confidentiality,
                        integrity: (str(v, 'integrity') as ProtectionNeed | undefined) ?? d.integrity,
                        availability: (str(v, 'availability') as ProtectionNeed | undefined) ?? d.availability,
                        // a review asks for one (D-57); the file is the reason
                        reason,
                    }),
                );
            }
            if (changed('environment')) {
                await run(
                    io,
                    requests.changeSystemEnvironment({
                        softwareSystem,
                        environment: str(v, 'environment') as EnvironmentKind,
                    }),
                );
            }
            if (changed('description'))
                await run(io, requests.describeSystem({ softwareSystem, description: desc ?? null }));
            return l.id;
        }
        case 'components': {
            let component = l.id as ComponentId | undefined;
            if (!component) {
                const r = await run(
                    io,
                    requests.addComponent({
                        system: str(v, 'system') as IdOfSoftwareSystem,
                        name: str(v, 'name') ?? '',
                        kind: str(v, 'kind') as ComponentKind,
                        description: desc ?? null,
                    }),
                );
                component = r.id;
            } else {
                if (changed('kind')) {
                    await run(io, requests.changeComponentKind({ component, kind: str(v, 'kind') as ComponentKind }));
                }
                if (changed('description')) {
                    await run(io, requests.describeComponent({ component, description: desc ?? null }));
                }
            }
            if (has('host') && (!l.id || changed('host'))) {
                await run(io, requests.assignComponentHost({ component, host: str(v, 'host') as IdOfHost }));
            }
            return component;
        }
        case 'hosts': {
            if (!l.id) {
                const r = await run(
                    io,
                    requests.registerHost({
                        name: str(v, 'name') ?? '',
                        kind: str(v, 'kind') as HostKind,
                        team: (str(v, 'team') ?? null) as IdOfTeam | null,
                        description: desc ?? null,
                        operatingSystem: null,
                        osVersion: null,
                    }),
                );
                return r.id;
            }
            const host = l.id as HostId;
            const d = await details<HostDetails>(io, requests.hostDetails({ host }).path);
            await run(
                io,
                requests.changeHost({
                    host,
                    kind: (str(v, 'kind') as HostKind | undefined) ?? d.kind,
                    team: (str(v, 'team') ?? d.team) as IdOfTeam | null,
                    description: desc ?? d.description,
                    operatingSystem: d.operatingSystem,
                    osVersion: d.osVersion,
                }),
            );
            return l.id;
        }
    }
}

/** The path of an item's details, for each kind. */
export function viewPath(kind: ImportKind, id: string): string {
    return kind === 'people'
        ? requests.personDetails({ person: id as PersonId }).path
        : (detailPaths[kind]?.(id) ?? '');
}

// a value as the plan compares it: a list sorted, nothing as null
const comparable = (v: unknown): Value =>
    Array.isArray(v) ? [...(v as string[])].sort() : typeof v === 'string' ? v : null;
const equal = (a: Value, b: Value): boolean =>
    a === null || b === null || typeof a === 'string' || typeof b === 'string'
        ? a === b
        : a.length === b.length && a.every((x, i) => x === b[i]);

/** The fields of a matched line whose current value differs from what the preview showed, and what they hold now, read
 * from the item's details. */
export async function staleFields(
    kind: ImportKind,
    l: PlannedLine,
    io: Io,
): Promise<{ fields: string[]; current: Record<string, Value> }> {
    if (!l.id || !l.expected) return { fields: [], current: {} };
    const view = await details<Record<string, unknown>>(io, viewPath(kind, l.id));
    const current = Object.fromEntries(Object.keys(l.expected).map((f) => [f, comparable(view[f])]));
    const fields = Object.entries(l.expected)
        .filter(([field, was]) => !equal(current[field] ?? null, was))
        .map(([field]) => field);
    return { fields, current };
}

/**
 * Applies the new and changed lines in the order of the file, as `reason` (the file) says; unchanged lines and lines with
 * errors are left out. Stops at the first refusal or the first line whose item changed since the preview (`stale`): the lines after it are
 * `skipped`. `progress` hears each line's outcome.
 */
export async function applyPlan(
    kind: ImportKind,
    lines: readonly PlannedLine[],
    io: Io,
    reason: string,
    progress: (o: Outcome) => void = () => undefined,
): Promise<Outcome[]> {
    const outcomes: Outcome[] = [];
    let stopped = false;
    for (const l of lines) {
        if (l.status !== 'new' && l.status !== 'changed') continue;
        let o: Outcome;
        if (stopped) o = { line: l.line, status: 'skipped' };
        else {
            try {
                // someone changed the item since the preview was built: say so rather than overwrite it (D-71)
                const stale = await staleFields(kind, l, io);
                o =
                    stale.fields.length > 0
                        ? {
                              line: l.line,
                              status: 'stale',
                              id: l.id ?? '',
                              fields: stale.fields,
                              current: stale.current,
                          }
                        : { line: l.line, status: 'done', id: await applyLine(kind, l, io, reason) };
                if (o.status === 'stale') stopped = true;
            } catch (e) {
                if (!(e instanceof Refused)) throw e;
                o = { line: l.line, status: 'refused', code: e.code, requestId: e.requestId };
                stopped = true;
            }
        }
        outcomes.push(o);
        progress(o);
    }
    return outcomes;
}

/** The details a matched line's description is compared with (`description` of each view). */
export const detailPaths: Readonly<Record<ImportKind, ((id: string) => string) | undefined>> = {
    people: undefined,
    teams: (id) => requests.teamDetails({ team: id as TeamId }).path,
    systems: (id) => requests.systemDetails({ softwareSystem: id as SoftwareSystemId }).path,
    components: (id) => requests.componentDetails({ component: id as ComponentId }).path,
    hosts: (id) => requests.hostDetails({ host: id as HostId }).path,
};

/** Reads the descriptions of the matched items of these ids (four at a time), for the preview's comparison. */
export async function readDescriptions(
    kind: ImportKind,
    ids: readonly string[],
    io: Io,
): Promise<Map<string, string | null>> {
    const path = detailPaths[kind];
    const out = new Map<string, string | null>();
    if (!path) return out;
    const queue = [...new Set(ids)];
    const worker = async (): Promise<void> => {
        for (let id = queue.shift(); id !== undefined; id = queue.shift()) {
            const r = await io.read<{ description: string | null }>(path(id));
            if (r.ok) out.set(id, r.value.description);
        }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    return out;
}
