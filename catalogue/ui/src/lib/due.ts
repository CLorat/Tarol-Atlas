// The "Due" inbox (D-51, ADR-006 E-4): what comes due in the landscape, one line per thing to do, sorted by date. Each line
// says what, when, whose and what to do. It is a to-do list a person opens, not a warning (D-22, D-50): nothing here has a
// severity, a badge or a code. Pure functions over the snapshot, unit-tested in due.test.ts; `dueItems` and `dueFor` are
// what a "My landscape" page uses for "Due for me".
import type { Translate } from '@clorat/tarol-design';
import { yearAfter } from './continuity';
import { majorRows, type Snapshot } from './landscape';
import { addDays, daysBetween, noticeBy } from './parties';
import { nextOccurrence } from './windows';

const byText = (a: string, b: string): number => a.localeCompare(b, 'en');
const sorted = (values: Iterable<string>): string[] => [...new Set(values)].filter((v) => v !== '').sort(byText);

/** What comes due. Retention has no date to review in the model (D-37), so it isn't here. */
export type DueKind = 'certificate' | 'credential' | 'support' | 'contract' | 'patch' | 'restore';
/** What to do about it: the line's verb. */
export type DueAction = 'renew' | 'rotate' | 'planMigration' | 'decideContract' | 'preparePatching' | 'testRestore';

/** One thing that comes due. */
export interface DueItem {
    /** `<kind>:<id>`, unique on the page. */
    readonly id: string;
    readonly kind: DueKind;
    readonly action: DueAction;
    /** What it is: a certificate's subject, an account's name, `Ubuntu 20.04`, a vendor's or a window's name. */
    readonly what: string;
    /**
     * The day it comes due (ISO date): the expiry, the rotation, the end of support, the last day to give notice, the window,
     * 12 months after a backup's last restore test.
     */
    readonly when: string;
    /** For a patch window, its time on the window's wall clock (`22:00–02:00`); empty otherwise. */
    readonly time: string;
    /** Days from today to `when`; negative once it has passed. */
    readonly days: number;
    /** Whose it is (D-43): the item's owner team, or for a major the teams of the systems and hosts on it; their names, sorted. */
    readonly owners: readonly string[];
    /** The same teams' ids, for "Due for me" (`dueFor`). */
    readonly teams: readonly string[];
    /** What it touches: the systems, components or hosts it concerns, sorted. */
    readonly concerns: readonly string[];
    /** The page to act on it. */
    readonly href: string;
}

/**
 * Everything that comes due in the landscape on `today` (ISO date; `now` places the patch windows), sorted by date: what
 * has passed first. Only what is in use counts: active certificates and accounts, majors that active components or hosts
 * use, active vendors with a notice period, active windows, active backups with a restore test on record.
 */
export function dueItems(s: Snapshot, today: string, now: Date = new Date(`${today}T12:00:00Z`)): DueItem[] {
    const systems = new Map(s.systems.map((x) => [x.id, x]));
    const components = new Map(s.components.map((c) => [c.id, c]));
    const label = (componentId: string): string => {
        const c = components.get(componentId);
        return c ? `${systems.get(c.system)?.name ?? c.system}/${c.name}` : componentId;
    };
    const teamNames = new Map(s.teams.map((x) => [x.id, x.name]));
    const item = (
        i: Omit<DueItem, 'days' | 'time' | 'owners' | 'teams'> & {
            readonly time?: string;
            readonly teams: readonly (string | null)[];
        },
    ): DueItem => {
        const teams = [...new Set(i.teams.filter((x): x is string => x !== null))];
        return {
            ...i,
            time: i.time ?? '',
            days: daysBetween(today, i.when),
            teams: teams.sort((a, b) => byText(teamNames.get(a) ?? a, teamNames.get(b) ?? b)),
            owners: sorted(teams.map((x) => teamNames.get(x) ?? x)),
        };
    };
    const items: DueItem[] = [];

    for (const c of s.certificates) {
        if (c.state !== 'Active') continue;
        const on = c.installedOn.filter((id) => components.get(id)?.state === 'Active');
        items.push(
            item({
                id: `certificate:${c.id}`,
                kind: 'certificate',
                action: 'renew',
                what: c.subject,
                when: c.expires,
                teams: [c.team],
                concerns: sorted(on.map(label)),
                href: `#/certificates/${c.id}`,
            }),
        );
    }

    for (const a of s.accounts) {
        if (a.state !== 'Active' || !a.rotatedOn || !a.rotationDays) continue;
        items.push(
            item({
                id: `credential:${a.id}`,
                kind: 'credential',
                action: 'rotate',
                what: a.name,
                when: addDays(a.rotatedOn, a.rotationDays),
                teams: [a.team],
                concerns: sorted([a.system ? (systems.get(a.system)?.name ?? '') : '']),
                href: `#/accounts/${a.id}`,
            }),
        );
    }

    // a major running out of support: the owners of the systems whose active components use it, and of the hosts running it
    const hostsByMajor = new Map<string, string[]>();
    for (const h of s.hosts)
        if (h.state === 'Active' && h.operatingSystem && h.osVersion) {
            const key = `${h.operatingSystem}/${h.osVersion}`;
            hostsByMajor.set(key, [...(hostsByMajor.get(key) ?? []), h.id]);
        }
    const hosts = new Map(s.hosts.map((h) => [h.id, h]));
    for (const m of majorRows(s, today)) {
        if (!m.endOfSupport || m.usedBy.length === 0) continue;
        const users = s.components.filter(
            (c) =>
                c.state === 'Active' && c.frameworks.some((u) => u.framework === m.frameworkId && u.major === m.major),
        );
        const onHosts = (hostsByMajor.get(m.id) ?? []).map((id) => hosts.get(id));
        items.push(
            item({
                id: `support:${m.id}`,
                kind: 'support',
                action: 'planMigration',
                what: `${m.framework} ${m.major}`,
                when: m.endOfSupport,
                teams: [
                    ...users.map((c) => systems.get(c.system)?.team ?? null),
                    ...onHosts.map((h) => h?.team ?? null),
                ],
                concerns: m.usedBy,
                href: `#/frameworks/${m.frameworkId}`,
            }),
        );
    }

    for (const v of s.vendors) {
        if (v.state !== 'Active' || !v.contractEnds || !v.notice) continue;
        const by = noticeBy(v.contractEnds, v.notice);
        if (!by) continue;
        items.push(
            item({
                id: `contract:${v.id}`,
                kind: 'contract',
                action: 'decideContract',
                what: v.name,
                when: by,
                teams: [v.team],
                concerns: sorted([...(v.makesSystems ?? []), ...(v.supports ?? [])]),
                href: `#/vendors/${v.id}`,
            }),
        );
    }

    for (const w of s.maintenanceWindows) {
        if (w.state !== 'Active') continue;
        const next = nextOccurrence(w, now);
        if (!next) continue;
        const on = s.hosts.filter((h) => h.state === 'Active' && h.patchWindow === w.id);
        items.push(
            item({
                id: `patch:${w.id}`,
                kind: 'patch',
                action: 'preparePatching',
                what: w.name,
                when: next.start.slice(0, 10),
                time: `${next.start.slice(11)}–${next.end.slice(11)}`,
                teams: [w.team],
                concerns: sorted(on.map((h) => h.name)),
                href: `#/patch-windows/${w.id}`,
            }),
        );
    }

    // a backup's restore test is due 12 months after the last one (D-48's rule, continuity.ts); a backup never tested has
    // no date: the Backups list shows it ("never")
    for (const b of s.backups) {
        if (b.state !== 'Active' || !b.lastRestoreTest) continue;
        const system = b.system ?? (b.component ? (components.get(b.component)?.system ?? null) : null);
        const what = b.component ? label(b.component) : system ? (systems.get(system)?.name ?? system) : b.id;
        items.push(
            item({
                id: `restore:${b.id}`,
                kind: 'restore',
                action: 'testRestore',
                what: `${what} (${b.scope})`,
                when: yearAfter(b.lastRestoreTest),
                teams: [system ? (systems.get(system)?.team ?? null) : null],
                concerns: sorted([system ? (systems.get(system)?.name ?? '') : '']),
                href: `#/backups/${b.id}`,
            }),
        );
    }

    return items.sort((a, b) => byText(a.when, b.when) || byText(a.what, b.what));
}

/** The horizons the page filters by: what comes due within so many days, what has passed included. */
export const horizons = [30, 90, 365] as const;

/** The horizons a line falls within (`30`, `90`, `365`), or `later`. */
export function horizonsOf(i: DueItem): string[] {
    const within = horizons.filter((h) => i.days <= h).map(String);
    return within.length > 0 ? within : ['later'];
}

/** The lines of these teams (a person's teams, by id): "Due for me". */
export function dueFor(items: readonly DueItem[], teams: ReadonlySet<string>): DueItem[] {
    return items.filter((i) => i.teams.some((x) => teams.has(x)));
}

/** How far off `days` is, in words: `today`, `in 3 days`, `2 days ago`. */
export function dueIn(t: Translate, days: number): string {
    return days === 0
        ? t('due.today')
        : days > 0
          ? t(days === 1 ? 'due.inDay' : 'due.inDays', { n: String(days) })
          : t(days === -1 ? 'due.dayAgo' : 'due.daysAgo', { n: String(-days) });
}
