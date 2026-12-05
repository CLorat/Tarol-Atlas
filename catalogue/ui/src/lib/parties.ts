// Accounts, certificates and vendors (D-15 … D-17): the rows of their lists and their findings, computed over the snapshot
// like the other lists (landscape.ts says why). Pure functions, unit-tested in parties.test.ts.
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
import { componentRows, needRank, type Snapshot } from './landscape';

const byText = (a: string, b: string): number => a.localeCompare(b, 'en');
const sorted = (values: Iterable<string>): string[] => [...new Set(values)].sort(byText);

/** A certificate expires within this many days: `certificate-expiring`. */
export const expiringWithinDays = 30;
/** A contract's notice date (or end) is reported this many days ahead: the prototype's `NoticeDays`. */
export const noticeWithinDays = 90;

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
    readonly directory: string;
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
    readonly owner: string;
    readonly state: CertificateState;
    /** The components it is installed on, as `System/component`, sorted. */
    readonly installedOn: readonly string[];
    readonly systems: readonly string[];
    /** Accounts that authenticate with it. */
    readonly accounts: readonly string[];
}

export interface VendorRow {
    readonly id: string;
    readonly name: string;
    readonly roles: readonly VendorRole[];
    readonly owner: string;
    readonly contractEnds: string | null;
    readonly notice: string | null;
    /** The last day to give notice. */
    readonly noticeBy: string | null;
    readonly dpa: boolean;
    readonly certifications: readonly string[];
    readonly state: VendorState;
    /** Systems it makes or provides, and components (`System/component`). */
    readonly makes: readonly string[];
    /** Systems it supports or operates. */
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
    return s.accounts.map((a) => ({
        id: a.id,
        name: a.name,
        kind: a.kind,
        system: a.system ? (systems.get(a.system) ?? a.system) : '',
        systemId: a.system,
        directory: a.directory ?? '',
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
            owner: c.owner ?? '',
            state: c.state,
            installedOn: sorted(on.map(label)),
            systems: sorted(on.map((id) => systems.get(components.get(id)?.system ?? '') ?? '')),
            accounts: sorted(
                s.accounts.filter((a) => a.state === 'Active' && a.certificate === c.id).map((a) => a.name),
            ),
        };
    });
}

export function vendorRows(s: Snapshot): VendorRow[] {
    const { label } = names(s);
    const live = s.systems.filter((x) => x.state !== 'Retired');
    return s.vendors.map((v) => ({
        id: v.id,
        name: v.name,
        roles: v.roles,
        owner: v.owner ?? '',
        contractEnds: v.contractEnds,
        notice: v.notice,
        noticeBy: v.contractEnds && v.notice ? noticeBy(v.contractEnds, v.notice) : null,
        dpa: v.dpa,
        certifications: v.certifications,
        state: v.state,
        makes: sorted([
            ...live.filter((x) => x.vendor === v.id).map((x) => x.name),
            ...s.components.filter((c) => c.state === 'Active' && c.vendor === v.id).map((c) => label(c.id)),
        ]),
        supports: sorted(live.filter((x) => x.supportBy.includes(v.id)).map((x) => x.name)),
    }));
}

/** A finding about an account, a certificate or a vendor; `system` is null where it belongs to none. */
export interface PartyFinding {
    readonly code: string;
    readonly severity: 'error' | 'warning' | 'info';
    readonly system: string | null;
    readonly components: readonly string[];
    readonly values: Readonly<Record<string, string>>;
}

// vendors that see the data: the prototype's DataRoles; without a role a vendor is all of them
const dataRoles: readonly VendorRole[] = ['SaasProvider', 'Hosting', 'Support', 'Contractor'];

/** The findings of D-15 … D-17 on `today` (ISO date). */
export function partyFindings(s: Snapshot, today: string): PartyFinding[] {
    const { systems, components, label, links } = names(s);
    const out: PartyFinding[] = [];
    const accounts = new Map(s.accounts.map((a) => [a.id, a]));

    // accounts
    for (const a of s.accounts) {
        if (a.state !== 'Active') continue;
        const system = a.system;
        const uses = links.filter((l) => l.account === a.id);
        if (a.rotatedOn && a.rotationDays) {
            const due = addDays(a.rotatedOn, a.rotationDays);
            if (due < today)
                out.push({
                    code: 'account-rotation-overdue',
                    severity: 'warning',
                    system,
                    components: [],
                    values: { account: a.name, date: due },
                });
        }
        if (uses.length === 0)
            out.push({ code: 'account-unused', severity: 'info', system, components: [], values: { account: a.name } });
        const from = sorted(uses.map((l) => components.get(l.source)?.system ?? ''));
        if (from.length > 1)
            out.push({
                code: 'shared-account',
                severity: 'warning',
                system: system ?? from[0] ?? null,
                components: sorted(uses.map((l) => l.source)),
                values: { account: a.name, systems: from.map((id) => systems.get(id) ?? id).join(', ') },
            });
    }
    for (const l of links) {
        if (!l.account) continue;
        const a = accounts.get(l.account);
        const source = components.get(l.source);
        if (!a || !source) continue;
        const values = { component: label(l.source), target: label(l.target), account: a.name };
        if (a.state === 'Disabled') {
            out.push({
                code: 'link-with-disabled-account',
                severity: 'warning',
                system: source.system,
                components: [l.source, l.target],
                values,
            });
            continue;
        }
        const expected = a.kind === 'Service' ? 'ServiceAccount' : 'ApiAccount';
        if (l.authentication !== expected)
            out.push({
                code: 'account-kind-mismatch',
                severity: 'info',
                system: source.system,
                components: [l.source, l.target],
                values,
            });
    }

    // certificates: one finding per system it is installed in, so the map counts it there
    for (const c of s.certificates) {
        if (c.state !== 'Active') continue;
        const on = c.installedOn.filter((id) => components.get(id)?.state === 'Active');
        const named = s.accounts.some((a) => a.state === 'Active' && a.certificate === c.id);
        if (on.length === 0 && !named) {
            if (c.kind !== 'Authority')
                out.push({
                    code: 'certificate-unused',
                    severity: 'info',
                    system: null,
                    components: [],
                    values: { certificate: c.subject },
                });
            continue;
        }
        const days = daysBetween(today, c.expires);
        const finding =
            days < 0
                ? { code: 'certificate-expired', severity: 'error' as const }
                : days <= expiringWithinDays
                  ? {
                        code: 'certificate-expiring',
                        severity: c.renewal === 'Manual' ? ('warning' as const) : ('info' as const),
                    }
                  : null;
        if (!finding) continue;
        const bySystem = new Map<string | null, string[]>();
        for (const id of on) {
            const system = components.get(id)?.system ?? null;
            bySystem.set(system, [...(bySystem.get(system) ?? []), id]);
        }
        if (bySystem.size === 0) bySystem.set(null, []);
        for (const [system, ids] of bySystem)
            out.push({
                ...finding,
                system,
                components: ids,
                values: { certificate: c.subject, date: c.expires, days: String(Math.abs(days)) },
            });
    }

    // vendors (the prototype's VendorRules, and vendor-former)
    const confidentiality = new Map(componentRows(s).map((r) => [r.id, r.protection.confidentiality.need]));
    const live = s.systems.filter((x) => x.state !== 'Retired');
    const vendors = new Map(s.vendors.map((v) => [v.id, v]));
    for (const v of s.vendors) {
        if (v.state !== 'Active') continue;
        if (v.contractEnds) {
            if (v.contractEnds < today)
                out.push({
                    code: 'contract-expired',
                    severity: 'warning',
                    system: null,
                    components: [],
                    values: { vendor: v.name, date: v.contractEnds },
                });
            else {
                const by = (v.notice === null ? null : noticeBy(v.contractEnds, v.notice)) ?? v.contractEnds;
                const days = daysBetween(today, by);
                if (days >= 0 && days <= noticeWithinDays)
                    out.push({
                        code: 'contract-notice',
                        severity: 'warning',
                        system: null,
                        components: [],
                        values: { vendor: v.name, date: by, ends: v.contractEnds, days: String(days) },
                    });
            }
        }
        if (v.dpa || (v.roles.length > 0 && !v.roles.some((r) => dataRoles.includes(r)))) continue;
        const what = sorted([
            ...live
                .filter(
                    (x) =>
                        (x.vendor === v.id || x.supportBy.includes(v.id)) &&
                        needRank[x.confidentiality] >= needRank.High,
                )
                .map((x) => x.name),
            ...s.components
                .filter(
                    (c) =>
                        c.state === 'Active' &&
                        c.vendor === v.id &&
                        needRank[confidentiality.get(c.id) ?? 'Normal'] >= needRank.High,
                )
                .map((c) => label(c.id)),
        ]);
        if (what.length > 0)
            out.push({
                code: 'vendor-without-dpa',
                severity: 'warning',
                system: null,
                components: [],
                values: { vendor: v.name, items: what.join(', ') },
            });
    }
    for (const x of live) {
        for (const id of [x.vendor, ...x.supportBy]) {
            const v = id ? vendors.get(id) : undefined;
            if (v?.state === 'Former')
                out.push({
                    code: 'vendor-former',
                    severity: 'warning',
                    system: x.id,
                    components: [],
                    values: { vendor: v.name, item: x.name },
                });
        }
    }
    for (const c of s.components) {
        if (c.state !== 'Active') continue;
        const v = c.vendor ? vendors.get(c.vendor) : undefined;
        if (v?.state === 'Former')
            out.push({
                code: 'vendor-former',
                severity: 'warning',
                system: c.system,
                components: [c.id],
                values: { vendor: v.name, item: label(c.id) },
            });
        const sys = s.systems.find((x) => x.id === c.system);
        if (c.kind === 'External' && !c.vendor && !sys?.vendor && (sys?.supportBy.length ?? 0) === 0)
            out.push({
                code: 'saas-without-vendor',
                severity: 'warning',
                system: c.system,
                components: [c.id],
                values: { component: label(c.id) },
            });
    }
    return out;
}
