// Teams and people (D-42, D-43): who owns what, computed over the snapshot like the other lists (landscape.ts says why).
// A team's row counts what it owns, item by kind; a person's row names their teams. Pure functions, unit-tested in
// teams.test.ts.
import type { PersonState, TeamState } from './api';
import type { Snapshot } from './landscape';

const byText = (a: string, b: string): number => a.localeCompare(b, 'en');
const sorted = (values: Iterable<string>): string[] => [...new Set(values)].sort(byText);

/** The kinds of item a team owns, in the order the lists and a team's page show them. */
export const ownedKinds = [
    'systems',
    'subsystems',
    'hosts',
    'accounts',
    'certificates',
    'vendors',
    'sites',
    'segments',
    'clientNetworks',
    'wirelessNetworks',
    'networkDevices',
    'haGroups',
    'maintenanceWindows',
    'identityProviders',
    'regimes',
] as const;
export type OwnedKind = (typeof ownedKinds)[number];

/** An item a team owns: its kind, id and name, and whether it is still in use (not retired, decommissioned …). */
export interface OwnedItem {
    readonly kind: OwnedKind;
    readonly id: string;
    readonly name: string;
    readonly active: boolean;
}

/** Everything each team owns, by the team's id (D-43). */
export function ownedByTeam(s: Snapshot): Map<string, OwnedItem[]> {
    const by = new Map<string, OwnedItem[]>();
    const add = (team: string | null, item: OwnedItem): void => {
        if (team) by.set(team, [...(by.get(team) ?? []), item]);
    };
    for (const x of s.systems) add(x.team, { kind: 'systems', id: x.id, name: x.name, active: x.state !== 'Retired' });
    for (const x of s.subsystems)
        add(x.team, { kind: 'subsystems', id: x.id, name: x.name, active: x.state === 'Active' });
    for (const x of s.hosts) add(x.team, { kind: 'hosts', id: x.id, name: x.name, active: x.state === 'Active' });
    for (const x of s.accounts) add(x.team, { kind: 'accounts', id: x.id, name: x.name, active: x.state === 'Active' });
    for (const x of s.certificates)
        add(x.team, { kind: 'certificates', id: x.id, name: x.subject, active: x.state === 'Active' });
    for (const x of s.vendors) add(x.team, { kind: 'vendors', id: x.id, name: x.name, active: x.state === 'Active' });
    for (const x of s.sites) add(x.team, { kind: 'sites', id: x.id, name: x.name, active: x.state === 'Active' });
    for (const x of s.segments) add(x.team, { kind: 'segments', id: x.id, name: x.name, active: x.state === 'Active' });
    for (const x of s.clientNetworks)
        add(x.team, { kind: 'clientNetworks', id: x.id, name: x.name, active: x.state === 'Active' });
    for (const x of s.wirelessNetworks)
        add(x.team, { kind: 'wirelessNetworks', id: x.id, name: x.ssid, active: x.state === 'Active' });
    for (const x of s.networkDevices)
        add(x.team, { kind: 'networkDevices', id: x.id, name: x.name, active: x.state === 'Active' });
    for (const x of s.haGroups) add(x.team, { kind: 'haGroups', id: x.id, name: x.name, active: x.state === 'Active' });
    for (const x of s.maintenanceWindows)
        add(x.team, { kind: 'maintenanceWindows', id: x.id, name: x.name, active: x.state === 'Active' });
    for (const x of s.identityProviders)
        add(x.team, { kind: 'identityProviders', id: x.id, name: x.name, active: x.state === 'Active' });
    for (const x of s.regimes) add(x.team, { kind: 'regimes', id: x.id, name: x.name, active: x.state === 'Active' });
    for (const items of by.values()) items.sort((a, b) => byText(a.name, b.name));
    return by;
}

export interface TeamRow {
    readonly id: string;
    readonly name: string;
    readonly mail: string;
    readonly chat: string;
    readonly phone: string;
    readonly onCall: string;
    readonly onCallSchedule: string;
    /** Its members' names, the active ones only, sorted. */
    readonly members: readonly string[];
    /** How many items of each kind it owns that are still in use. */
    readonly counts: Readonly<Record<OwnedKind, number>>;
    /** Every item it owns, also those no longer in use. */
    readonly owned: readonly OwnedItem[];
    readonly state: TeamState;
}

/** Every team, with its active members and what it owns. */
export function teamRows(s: Snapshot): TeamRow[] {
    const people = new Map(s.people.map((p) => [p.id, p]));
    const owned = ownedByTeam(s);
    return s.teams.map((x) => {
        const items = owned.get(x.id) ?? [];
        const counts = Object.fromEntries(
            ownedKinds.map((k) => [k, items.filter((i) => i.kind === k && i.active).length]),
        ) as Record<OwnedKind, number>;
        return {
            id: x.id,
            name: x.name,
            mail: x.mail ?? '',
            chat: x.chat ?? '',
            phone: x.phone ?? '',
            onCall: x.onCall ?? '',
            onCallSchedule: x.onCallSchedule ?? '',
            members: sorted(
                x.members.flatMap((m) => {
                    const p = people.get(m);
                    return p?.state === 'Active' ? [p.name] : [];
                }),
            ),
            counts,
            owned: items,
            state: x.state,
        };
    });
}

export interface PersonRow {
    readonly id: string;
    readonly name: string;
    readonly mail: string;
    readonly phone: string;
    /** Where they sign in (D-29) and as whom. */
    readonly identityProvider: string;
    readonly identityProviderId: string | null;
    readonly login: string;
    /** The active teams they are in, sorted. */
    readonly teams: readonly string[];
    readonly state: PersonState;
}

/** Everyone, with their teams. */
export function personRows(s: Snapshot): PersonRow[] {
    return s.people.map((p) => ({
        id: p.id,
        name: p.name,
        mail: p.mail ?? '',
        phone: p.phone ?? '',
        identityProvider: p.identityProviderName ?? '',
        identityProviderId: p.identityProvider,
        login: p.login ?? '',
        teams: sorted(s.teams.filter((t) => t.state === 'Active' && t.members.includes(p.id)).map((t) => t.name)),
        state: p.state,
    }));
}

/** A member on a team's contact card. */
export interface CardMember {
    readonly id: string;
    readonly name: string;
    readonly mail: string;
    readonly phone: string;
}

/** A team's contact card (D-44): how to reach it, how it is on call, and its active members. */
export interface TeamCard {
    readonly id: string;
    readonly name: string;
    readonly mail: string;
    readonly chat: string;
    readonly phone: string;
    readonly onCall: string;
    readonly onCallSchedule: string;
    readonly members: readonly CardMember[];
}

/** The contact card of a team, or `undefined` when the snapshot doesn't know it. */
export function teamCard(s: Snapshot, id: string): TeamCard | undefined {
    const x = s.teams.find((t) => t.id === id);
    if (!x) return undefined;
    const people = new Map(s.people.map((p) => [p.id, p]));
    const members = x.members
        .flatMap((m) => {
            const p = people.get(m);
            return p?.state === 'Active' ? [{ id: p.id, name: p.name, mail: p.mail ?? '', phone: p.phone ?? '' }] : [];
        })
        .sort((a, b) => byText(a.name, b.name));
    return {
        id: x.id,
        name: x.name,
        mail: x.mail ?? '',
        chat: x.chat ?? '',
        phone: x.phone ?? '',
        onCall: x.onCall ?? '',
        onCallSchedule: x.onCallSchedule ?? '',
        members,
    };
}
