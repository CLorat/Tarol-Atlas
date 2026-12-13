// Identity (D-29, D-31, D-33): the providers people and accounts sign in with and how users sign in to each system,
// computed over the snapshot like the other lists (landscape.ts says why): where each provider runs, whom it takes its
// users from and trusts, who takes users from it or trusts it, and the systems, accounts and client networks that depend
// on it; per system its ways in, whether people still have a password of that application alone, and whether staff get in
// without a second factor. Shown as columns and
// filters, never reported (D-22). Pure functions, unit-tested in identity.test.ts.
import type {
    IdentityProviderKind,
    IdentityProviderState,
    Provisioning,
    SignInProtocol,
    SignInState,
    SoftwareSystemState,
    UserGroup,
} from './api';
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
    /** The systems with an active way in through it (D-31), by name. */
    readonly systems: readonly string[];
    readonly systemIds: readonly string[];
    /** The active accounts in it and the active client networks signing in through it (D-33), by name. */
    readonly accounts: readonly string[];
    readonly clientNetworks: readonly string[];
    /** The owner team (D-43): its name, empty when none is recorded, and its id. */
    readonly owner: string;
    readonly ownerId: string | null;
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
    const systemNames = new Map(s.systems.map((x) => [x.id, x.name]));
    const through = (id: string): string[] =>
        sorted(s.signIns.filter((x) => x.identityProvider === id && x.state === 'Active').map((x) => x.system));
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
        systems: sorted(through(p.id).map((id) => systemNames.get(id) ?? id)),
        systemIds: through(p.id),
        accounts: sorted(
            s.accounts.filter((a) => a.identityProvider === p.id && a.state === 'Active').map((a) => a.name),
        ),
        clientNetworks: sorted(
            s.clientNetworks.filter((n) => n.identityProvider === p.id && n.state === 'Active').map((n) => n.name),
        ),
        owner: p.teamName ?? '',
        ownerId: p.team,
        state: p.state,
    }));
}

/** Whether a way in asks for a second factor: the sign-in itself, its provider for every sign-in, or neither. */
export type Mfa = 'own' | 'provider' | 'none';

export interface SignInRow {
    readonly id: string;
    readonly system: string;
    readonly systemId: string;
    readonly systemState: SoftwareSystemState | null;
    readonly provider: string;
    readonly providerId: string;
    readonly providerKind: IdentityProviderKind | null;
    readonly users: UserGroup;
    readonly protocol: SignInProtocol;
    readonly sso: boolean;
    readonly mfa: Mfa;
    readonly provisioning: Provisioning | null;
    /** Through an application's own user store: a password of that application alone. */
    readonly local: boolean;
    readonly state: SignInState;
}

/** Every sign-in, with its system's and provider's names and whether it asks for a second factor (D-31). */
export function signInRows(s: Snapshot): SignInRow[] {
    const systems = new Map(s.systems.map((x) => [x.id, x]));
    const providers = new Map(s.identityProviders.map((p) => [p.id, p]));
    return s.signIns.map((x) => {
        const system = systems.get(x.system);
        const provider = providers.get(x.identityProvider);
        return {
            id: x.id,
            system: system?.name ?? x.systemName ?? x.system,
            systemId: x.system,
            systemState: system?.state ?? null,
            provider: provider?.name ?? x.identityProviderName ?? x.identityProvider,
            providerId: x.identityProvider,
            providerKind: provider?.kind ?? null,
            users: x.users,
            protocol: x.protocol,
            sso: x.sso,
            mfa: x.mfa ? 'own' : provider?.mfa ? 'provider' : 'none',
            provisioning: x.provisioning,
            local: x.local,
            state: x.state,
        };
    });
}

/** A system's ways in, as the Systems list and its page show them (D-31). */
export interface SystemSignIn {
    /** The providers of its active sign-ins, by name. */
    readonly providers: readonly string[];
    /** People sign in with a password of this application alone (an active sign-in through its own user store). */
    readonly ownPasswords: boolean;
    /** Staff sign in: with a second factor on every way in (`yes`), on some not (`no`); `null` when no staff sign in. */
    readonly staffMfa: 'yes' | 'no' | null;
    /** Its active sign-ins. */
    readonly signIns: readonly SignInRow[];
}

/** Every system's ways in, by the system's id; a system without a sign-in has none recorded. */
export function systemSignIns(s: Snapshot): Map<string, SystemSignIn> {
    const by = new Map<string, SignInRow[]>();
    for (const r of signInRows(s)) {
        if (r.state !== 'Active') continue;
        by.set(r.systemId, [...(by.get(r.systemId) ?? []), r]);
    }
    return new Map(
        [...by].map(([id, rows]) => {
            const staff = rows.filter((r) => r.users === 'Staff');
            return [
                id,
                {
                    providers: sorted(rows.map((r) => r.provider)),
                    ownPasswords: rows.some((r) => r.local),
                    staffMfa: staff.length === 0 ? null : staff.every((r) => r.mfa !== 'none') ? 'yes' : 'no',
                    signIns: [...rows].sort((a, b) => byText(a.users, b.users) || byText(a.provider, b.provider)),
                },
            ];
        }),
    );
}

/** No way in recorded. */
export const noSignIn: SystemSignIn = { providers: [], ownPasswords: false, staffMfa: null, signIns: [] };
