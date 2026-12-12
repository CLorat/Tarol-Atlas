// Identity (D-29): the providers people and accounts sign in with, computed over the snapshot like the other lists
// (landscape.ts says why): where each runs, whom it takes its users from and trusts, and who takes users from it or trusts
// it, which fails with it. Pure functions, unit-tested in identity.test.ts.
import type { IdentityProviderKind, IdentityProviderState } from './api';
import type { Snapshot } from './landscape';

const byText = (a: string, b: string): number => a.localeCompare(b, 'en');
const sorted = (values: Iterable<string>): string[] => [...new Set(values)].sort(byText);

export interface IdentityProviderRow {
    readonly id: string;
    readonly name: string;
    readonly kind: IdentityProviderKind;
    readonly product: string;
    readonly domain: string;
    /** The site it runs at (D-24): its name, empty when none is recorded, and its id. */
    readonly site: string;
    readonly siteId: string | null;
    /** A cloud service, at no site of the landscape. */
    readonly cloud: boolean;
    readonly mfa: boolean;
    /** The providers it takes its users from and those it trusts, by name. */
    readonly syncedFrom: readonly string[];
    readonly trusts: readonly string[];
    /** The other way round: the providers that take their users from it, and those that trust it. */
    readonly syncedTo: readonly string[];
    readonly trustedBy: readonly string[];
    readonly owner: string;
    readonly state: IdentityProviderState;
}

/** Every identity provider, with the providers on both sides of its synchronisations and trusts. */
export function identityProviderRows(s: Snapshot): IdentityProviderRow[] {
    const names = new Map(s.identityProviders.map((p) => [p.id, p.name]));
    const siteNames = new Map(s.sites.map((x) => [x.id, x.name]));
    const nameOf = (id: string): string => names.get(id) ?? id;
    // the providers that name `id` in a list of theirs
    const naming = (id: string, of: (p: Snapshot['identityProviders'][number]) => readonly string[]): string[] =>
        sorted(s.identityProviders.filter((p) => p.id !== id && of(p).includes(id)).map((p) => p.name));
    return s.identityProviders.map((p) => ({
        id: p.id,
        name: p.name,
        kind: p.kind,
        product: p.product ?? '',
        domain: p.domain ?? '',
        site: p.site ? (p.siteName ?? siteNames.get(p.site) ?? '') : '',
        siteId: p.site,
        cloud: p.cloud,
        mfa: p.mfa,
        syncedFrom: sorted(p.syncedFrom.map(nameOf)),
        trusts: sorted(p.trusts.map(nameOf)),
        syncedTo: naming(p.id, (x) => x.syncedFrom),
        trustedBy: naming(p.id, (x) => x.trusts),
        owner: p.owner ?? '',
        state: p.state,
    }));
}
