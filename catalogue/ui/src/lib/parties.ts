// Accounts, certificates and vendors (D-15 … D-17): the rows of their lists, computed over the snapshot
// like the other lists (landscape.ts says why); what the lists' rollups give (a certificate's accounts, what a vendor makes
// and supports) is taken from the rows. Pure functions, unit-tested in parties.test.ts.
import type {
    AccountKind,
    AccountState,
    CertificateKind,
    CertificateState,
    Credential,
    Renewal,
    VendorRole,
    VendorState,
} from './api';
import type { Snapshot } from './landscape';

const byText = (a: string, b: string): number => a.localeCompare(b, 'en');
const sorted = (values: Iterable<string>): string[] => [...new Set(values)].sort(byText);

/** A certificate expires within this many days: its expiry is shown amber in the Certificates list. */
export const expiringWithinDays = 30;

/** Days from `from` to `to` (ISO dates), negative when `to` is earlier. */
export function daysBetween(from: string, to: string): number {
    return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
}

/** `day` (ISO date) plus `days`. */
export function addDays(day: string, days: number): string {
    const d = new Date(`${day}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
}

/**
 * The last day to give notice: the contract's end minus its notice period (`30d`, `6w`, `3m`, `1y`), as the prototype
 * computes it (.NET's AddMonths and AddYears). `null` for a period it can't read.
 */
export function noticeBy(ends: string, notice: string): string | null {
    const m = /^(\d+)([dwmy])$/.exec(notice);
    if (!m) return null;
    const n = Number(m[1]);
    if (m[2] === 'd') return addDays(ends, -n);
    if (m[2] === 'w') return addDays(ends, -7 * n);
    // .NET's AddMonths and AddYears: the day is kept, or the month's last day where the month is shorter (Jun 30 - 4m = Feb 28)
    const [year, month, day] = ends.split('-').map(Number) as [number, number, number];
    const months = year * 12 + (month - 1) - (m[2] === 'm' ? n : 12 * n);
    const y = Math.floor(months / 12);
    const mo = months % 12;
    const last = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate();
    return new Date(Date.UTC(y, mo, Math.min(day, last))).toISOString().slice(0, 10);
}

export interface AccountRow {
    readonly id: string;
    readonly name: string;
    readonly kind: AccountKind;
    readonly system: string;
    readonly systemId: string | null;
    /** The owner team (D-43): its name, empty when none is recorded, and its id. */
    readonly owner: string;
    readonly ownerId: string | null;
    /** The identity provider it is in (D-33): its name, empty when none is recorded, and its id. */
    readonly identityProvider: string;
    readonly identityProviderId: string | null;
    readonly credential: Credential | null;
    /** The client certificate's subject. */
    readonly certificate: string;
    readonly rotationDays: number | null;
    readonly rotatedOn: string | null;
    /** When the secret must be changed next: last change plus the rotation period. */
    readonly rotationDue: string | null;
    readonly state: AccountState;
    /** Active links that authenticate with it, as `System/component → System/component`, sorted. */
    readonly usedBy: readonly string[];
}

export interface CertificateRow {
    readonly id: string;
    readonly subject: string;
    readonly kind: CertificateKind;
    readonly issuer: string;
    readonly expires: string;
    /** Days until it expires on `today`, negative once expired. */
    readonly daysLeft: number;
    readonly renewal: Renewal;
    /** The owner team (D-43): its name, empty when none is recorded, and its id. */
    readonly owner: string;
    readonly ownerId: string | null;
    readonly state: CertificateState;
    /** The components it is installed on, as `System/component`, sorted. */
    readonly installedOn: readonly string[];
    readonly systems: readonly string[];
    /** Active accounts that authenticate with it: the Certificates list's rollup. */
    readonly accounts: readonly string[];
}

export interface VendorRow {
    readonly id: string;
    readonly name: string;
    readonly roles: readonly VendorRole[];
    /** The owner team (D-43): its name, empty when none is recorded, and its id. */
    readonly owner: string;
    readonly ownerId: string | null;
    readonly contractEnds: string | null;
    readonly notice: string | null;
    /** The last day to give notice. */
    readonly noticeBy: string | null;
    readonly dpa: boolean;
    readonly certifications: readonly string[];
    readonly state: VendorState;
    /** Systems it makes or provides, and components (`System/component`): the Vendors list's rollups. */
    readonly makes: readonly string[];
    /** Systems it supports or operates: the Vendors list's rollup. */
    readonly supports: readonly string[];
}

function names(s: Snapshot) {
    const systems = new Map(s.systems.map((x) => [x.id, x.name]));
    const components = new Map(s.components.map((c) => [c.id, c]));
    const label = (id: string): string => {
        const c = components.get(id);
        return c ? `${systems.get(c.system) ?? c.system}/${c.name}` : id;
    };
    // links that count: active, from and to an active component
    const live = (id: string): boolean => components.get(id)?.state === 'Active';
    const links = s.links.filter((l) => l.state === 'Active' && live(l.source) && live(l.target));
    return { systems, components, label, links };
}

export function accountRows(s: Snapshot): AccountRow[] {
    const { systems, label, links } = names(s);
    const certificates = new Map(s.certificates.map((c) => [c.id, c.subject]));
    const providers = new Map(s.identityProviders.map((p) => [p.id, p.name]));
    return s.accounts.map((a) => ({
        id: a.id,
        name: a.name,
        kind: a.kind,
        system: a.system ? (systems.get(a.system) ?? a.system) : '',
        systemId: a.system,
        identityProvider: a.identityProvider ? (providers.get(a.identityProvider) ?? a.identityProviderName ?? '') : '',
        identityProviderId: a.identityProvider,
        owner: a.teamName ?? '',
        ownerId: a.team,
        credential: a.credential,
        certificate: a.certificate ? (certificates.get(a.certificate) ?? a.certificate) : '',
        rotationDays: a.rotationDays,
        rotatedOn: a.rotatedOn,
        rotationDue: a.rotatedOn && a.rotationDays ? addDays(a.rotatedOn, a.rotationDays) : null,
        state: a.state,
        usedBy: sorted(links.filter((l) => l.account === a.id).map((l) => `${label(l.source)} → ${label(l.target)}`)),
    }));
}

export function certificateRows(s: Snapshot, today: string): CertificateRow[] {
    const { systems, components, label } = names(s);
    return s.certificates.map((c) => {
        const on = c.installedOn.filter((id) => components.get(id)?.state === 'Active');
        return {
            id: c.id,
            subject: c.subject,
            kind: c.kind,
            issuer: c.issuer ?? '',
            expires: c.expires,
            daysLeft: daysBetween(today, c.expires),
            renewal: c.renewal,
            owner: c.teamName ?? '',
            ownerId: c.team,
            state: c.state,
            installedOn: sorted(on.map(label)),
            systems: sorted(on.map((id) => systems.get(components.get(id)?.system ?? '') ?? '')),
            accounts: sorted(c.accounts ?? []),
        };
    });
}

export function vendorRows(s: Snapshot): VendorRow[] {
    const { label } = names(s);
    return s.vendors.map((v) => ({
        id: v.id,
        name: v.name,
        roles: v.roles,
        owner: v.teamName ?? '',
        ownerId: v.team,
        contractEnds: v.contractEnds,
        notice: v.notice,
        noticeBy: v.contractEnds && v.notice ? noticeBy(v.contractEnds, v.notice) : null,
        dpa: v.dpa,
        certifications: v.certifications,
        state: v.state,
        makes: sorted([...(v.makesSystems ?? []), ...(v.makesComponents ?? []).map(label)]),
        supports: sorted(v.supports ?? []),
    }));
}
