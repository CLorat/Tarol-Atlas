// My landscape (D-45, ADR-006 E-10): the signed-in person, their teams and what those teams own, computed over the snapshot
// like the other lists (landscape.ts says why). Who is signed in comes from the host (`/api/me`: the subject; a name and a
// mail address once Tarol-Net's `/me` gives them, upstream Tarol-Net 13); a person is found by that identity, see `personFor`. Pure
// functions, unit-tested in me.test.ts.
import type { PeopleRow } from './api';
import type { Snapshot } from './landscape';
import { ownedByTeam, type OwnedItem } from './teams';

/** Who the host says is signed in: the subject (`sub`), and a name and mail address if it has them. */
export interface SignedIn {
    readonly subject: string;
    readonly name?: string | undefined;
    readonly mail?: string | undefined;
}

const same = (a: string | null | undefined, b: string | null | undefined): boolean =>
    !!a && !!b && a.trim().toLocaleLowerCase('en') === b.trim().toLocaleLowerCase('en');

/**
 * The person signed in: the first active person whose login at their identity provider is the subject, else whose mail is
 * the subject or the signed-in mail, else whose name is the subject or the signed-in name; case is ignored. `undefined`
 * when none matches (the development sign-in's subject `dev` matches nobody in the seed).
 */
export function personFor(s: Snapshot, me: SignedIn): PeopleRow | undefined {
    const people = s.people.filter((p) => p.state === 'Active');
    return (
        people.find((p) => same(p.login, me.subject)) ??
        people.find((p) => same(p.mail, me.subject) || same(p.mail, me.mail)) ??
        people.find((p) => same(p.name, me.subject) || same(p.name, me.name))
    );
}

/** A person's landscape: their active teams and what those teams own, each item once. */
export interface MyLandscape {
    readonly teams: readonly { readonly id: string; readonly name: string }[];
    /** Everything the teams own that is still in use, by kind, sorted by name. */
    readonly owned: readonly OwnedItem[];
}

/** The landscape of a person: their active teams and the items in use those teams own. */
export function myLandscape(s: Snapshot, person: string): MyLandscape {
    const teams = s.teams
        .filter((t) => t.state === 'Active' && t.members.includes(person))
        .map((t) => ({ id: t.id, name: t.name }))
        .sort((a, b) => a.name.localeCompare(b.name, 'en'));
    const by = ownedByTeam(s);
    const seen = new Set<string>();
    const owned = teams
        .flatMap((t) => by.get(t.id) ?? [])
        .filter((i) => i.active && !seen.has(i.id) && seen.add(i.id))
        .sort((a, b) => a.name.localeCompare(b.name, 'en'));
    return { teams, owned };
}
