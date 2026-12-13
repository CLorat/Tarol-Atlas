// Patch windows (D-32): when each comes next, what goes down in it and what that takes with it along the links, and the
// windows of the coming weeks. Computed over the snapshot like the other lists (landscape.ts says why). Pure functions,
// unit-tested in windows.test.ts.
import type { MaintenanceWindowsRow, MonthWeek, RecoveryObjective, Weekday } from './api';
import { recoveryRank, type Snapshot } from './landscape';
import { neighbourhood } from './map/landscape-graph';
import { partsTouched } from './subsystems';

const byText = (a: string, b: string): number => a.localeCompare(b, 'en');
const sorted = (values: Iterable<string>): string[] => [...new Set(values)].sort(byText);
const day = 86_400_000;

/** The schedule of a window: its readable fields. */
export type Schedule = Pick<MaintenanceWindowsRow, 'frequency' | 'weekday' | 'week' | 'offsetDays' | 'start' | 'hours'>;

/** One coming of a window, on the wall clock of its time zone: `2026-12-15 22:00`. */
export interface Occurrence {
    readonly start: string;
    readonly end: string;
    /** It has started and not ended yet. */
    readonly running: boolean;
}

const weekdayIndex: Record<Weekday, number> = {
    Sunday: 0,
    Monday: 1,
    Tuesday: 2,
    Wednesday: 3,
    Thursday: 4,
    Friday: 5,
    Saturday: 6,
};
const weekdays = Object.keys(weekdayIndex).sort(
    (a, b) => weekdayIndex[a as Weekday] - weekdayIndex[b as Weekday],
) as Weekday[];
const weekNumber: Record<Exclude<MonthWeek, 'Last'>, number> = { First: 1, Second: 2, Third: 3, Fourth: 4 };
/** A quarterly window comes in the first month of each quarter: January, April, July, October. */
export const quarterMonths: readonly number[] = [0, 3, 6, 9];

/**
 * The wall clock of a time zone at `now`, as a Date whose UTC fields are that wall clock (so the calendar arithmetic below
 * needs no zone). `null` for a zone the browser doesn't know.
 */
export function wallClock(now: Date, timeZone: string): Date | null {
    let parts: Intl.DateTimeFormatPart[];
    try {
        parts = new Intl.DateTimeFormat('en-CA', {
            timeZone,
            hourCycle: 'h23',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
        }).formatToParts(now);
    } catch {
        return null;
    }
    const n = (type: string): number => Number(parts.find((p) => p.type === type)?.value ?? 0);
    return new Date(Date.UTC(n('year'), n('month') - 1, n('day'), n('hour'), n('minute')));
}

// the day of a monthly window in a month (UTC midnight): the n-th or last weekday, then the days after it
function monthDay(s: Schedule, year: number, month: number): number {
    const wd = weekdayIndex[s.weekday];
    let d: number;
    if (s.week === 'Last' || s.week === null) {
        const last = new Date(Date.UTC(year, month + 1, 0));
        d = last.getUTCDate() - ((last.getUTCDay() - wd + 7) % 7);
    } else {
        const first = new Date(Date.UTC(year, month, 1)).getUTCDay();
        d = 1 + ((wd - first + 7) % 7) + 7 * (weekNumber[s.week] - 1);
    }
    return Date.UTC(year, month, d) + (s.offsetDays ?? 0) * day;
}

const minutes = (clock: string): number => {
    const [h, m] = clock.split(':').map(Number);
    return ((h ?? 0) * 60 + (m ?? 0)) * 60_000;
};
const text = (t: number): string => new Date(t).toISOString().slice(0, 16).replace('T', ' ');

/**
 * The window's comings that end after `from` and start before `from + days`, on its wall clock (`from` is a wall clock,
 * see {@link wallClock}), earliest first. A window that runs over a change of daylight saving time is taken as its
 * hours on the wall clock.
 */
export function occurrences(s: Schedule, from: Date, days: number): Occurrence[] {
    const at = from.getTime();
    const until = at + days * day;
    const starts: number[] = [];
    const today = Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate());
    if (s.frequency === 'Weekly') {
        // from a few days back, so a window still running is found
        for (let d = today - 3 * day; d < until; d += day)
            if (new Date(d).getUTCDay() === weekdayIndex[s.weekday]) starts.push(d + minutes(s.start));
    } else {
        // from the month before (its window may run into this one, or be offset into it) to past the end
        const months = Math.ceil(days / 28) + 2;
        for (let i = -1; i <= months; i++) {
            const m = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + i, 1));
            if (s.frequency === 'Quarterly' && !quarterMonths.includes(m.getUTCMonth())) continue;
            starts.push(monthDay(s, m.getUTCFullYear(), m.getUTCMonth()) + minutes(s.start));
        }
    }
    return starts
        .sort((a, b) => a - b)
        .map((start) => ({ start, end: start + s.hours * 3_600_000 }))
        .filter((o) => o.end > at && o.start < until)
        .map((o) => ({ start: text(o.start), end: text(o.end), running: o.start <= at }));
}

/** The next coming of a window at `now` (or the one running), on its wall clock; `null` for an unknown time zone. */
export function nextOccurrence(w: Schedule & { readonly timeZone: string }, now: Date): Occurrence | null {
    const from = wallClock(now, w.timeZone);
    // a quarterly window comes within about 100 days
    return from ? (occurrences(w, from, 120)[0] ?? null) : null;
}

/** What a window takes down: its hosts, their components and systems, and the systems that need those along the links. */
export interface WindowImpact {
    /** Active hosts patched in it, by name, sorted. */
    readonly hosts: readonly string[];
    /** Active components on them, as `System/component`. */
    readonly components: readonly string[];
    /** Active devices patched in it (D-62), by name, sorted. */
    readonly devices: readonly string[];
    /** Their systems' ids: down while the window runs. */
    readonly down: ReadonlySet<string>;
    /** Per system down: its components on the window's hosts and its devices in the window, sorted. */
    readonly downThrough: ReadonlyMap<string, readonly string[]>;
    /** Other systems that need one of those components, directly or along a chain of links, by id, with what they need. */
    readonly needing: ReadonlyMap<string, readonly string[]>;
    /** The subsystems hit, by system id: those down, or those that need what is down (D-67); none for an unsplit system. */
    readonly parts: ReadonlyMap<string, readonly string[]>;
}

/** Every window's impact, by window id. */
export function windowImpacts(s: Snapshot): Map<string, WindowImpact> {
    const systems = new Map(s.systems.map((x) => [x.id, x.name]));
    // the ends of links (D-63): active components and devices; a device of no system takes no system down
    const active = [
        ...s.components
            .filter((c) => c.state === 'Active')
            .map((c) => ({
                id: c.id,
                system: c.system,
                host: c.host,
                window: null as string | null,
                label: `${systems.get(c.system) ?? c.system}/${c.name}`,
                device: false,
            })),
        ...s.devices
            .filter((d) => d.state === 'Active')
            .map((d) => ({
                id: d.id,
                system: d.system ?? '',
                host: null as string | null,
                window: d.patchWindow,
                label: d.name,
                device: true,
            })),
    ];
    const activeIds = new Set(active.map((c) => c.id));
    const links = s.links.filter((l) => l.state === 'Active' && activeIds.has(l.source) && activeIds.has(l.target));
    const byId = new Map(active.map((c) => [c.id, c]));
    const label = (id: string): string => byId.get(id)?.label ?? id;
    return new Map(
        s.maintenanceWindows.map((w): [string, WindowImpact] => {
            const hosts = s.hosts.filter((h) => h.state === 'Active' && h.patchWindow === w.id);
            const hostIds = new Set(hosts.map((h) => h.id));
            // what runs on its hosts, and the devices whose firmware is updated in it (D-62)
            const on = active.filter((c) => (c.host !== null && hostIds.has(c.host)) || c.window === w.id);
            const down = new Set(on.map((c) => c.system).filter((x) => x !== ''));
            const downThrough = new Map<string, string[]>();
            for (const c of on)
                if (c.system !== '') downThrough.set(c.system, [...(downThrough.get(c.system) ?? []), c.label]);
            // the map's "what needs it" (V3), from every component that goes down
            const needing = new Map<string, Set<string>>();
            const needers = new Set<string>();
            for (const c of on)
                for (const n of neighbourhood(active, links, c.id, Infinity, 'neededBy')) {
                    const system = byId.get(n)?.system;
                    if (system === undefined || system === '' || down.has(system)) continue;
                    needing.set(system, (needing.get(system) ?? new Set()).add(label(c.id)));
                    needers.add(n);
                }
            return [
                w.id,
                {
                    hosts: sorted(hosts.map((h) => h.name)),
                    components: sorted(on.filter((c) => !c.device).map((c) => label(c.id))),
                    devices: sorted(on.filter((c) => c.device).map((c) => c.label)),
                    down,
                    downThrough: new Map([...downThrough].map(([k, v]) => [k, sorted(v)])),
                    needing: new Map([...needing].map(([k, v]) => [k, sorted(v)])),
                    parts: partsTouched(s, [...on.map((c) => c.id), ...needers]),
                },
            ];
        }),
    );
}

export interface WindowRow extends MaintenanceWindowsRow {
    /** The owner team (D-43): its name, empty when none is recorded, and its id. */
    readonly owner: string;
    readonly ownerId: string | null;
    /** The next coming (or the one running); null for an unknown time zone or a retired window. */
    readonly next: Occurrence | null;
    readonly impact: WindowImpact;
    /** Names of the systems down in it, and of those that need them, sorted. */
    readonly downSystems: readonly string[];
    readonly needingSystems: readonly string[];
    /** The strictest RTO of the systems down in it. */
    readonly strictestRto: RecoveryObjective | null;
}

const strictest = (objectives: readonly (RecoveryObjective | null)[]): RecoveryObjective | null =>
    objectives.reduce<RecoveryObjective | null>((a, b) => (recoveryRank(b) < recoveryRank(a) ? b : a), null);

/** The patch windows list: schedule, next coming at `now`, hosts and what goes down. */
export function windowRows(s: Snapshot, now: Date): WindowRow[] {
    const impacts = windowImpacts(s);
    const systems = new Map(s.systems.map((x) => [x.id, x]));
    const names = (ids: Iterable<string>): string[] => sorted([...ids].map((id) => systems.get(id)?.name ?? id));
    return s.maintenanceWindows.map((w) => {
        const impact = impacts.get(w.id) ?? {
            hosts: [],
            components: [],
            devices: [],
            down: new Set(),
            downThrough: new Map(),
            needing: new Map(),
            parts: new Map(),
        };
        return {
            owner: w.teamName ?? '',
            ownerId: w.team,
            ...w,
            next: w.state === 'Active' ? nextOccurrence(w, now) : null,
            impact,
            downSystems: names(impact.down),
            needingSystems: names(impact.needing.keys()),
            strictestRto: strictest([...impact.down].map((id) => systems.get(id)?.recoveryTime ?? null)),
        };
    });
}

/** "What goes down in window X": one row per window and system it takes down or that needs what it takes down. */
export interface ImpactRow {
    readonly id: string;
    readonly window: string;
    readonly windowId: string;
    readonly system: string;
    readonly systemId: string;
    /** `down`: components of it run on a host in the window, or devices of it are patched in it (D-62); `needs`: it needs
     * one of those along the links. */
    readonly how: 'down' | 'needs';
    /** Its components on the window's hosts, or the components it needs that go down. */
    readonly through: readonly string[];
    /** Its subsystems that go down, or that need what does, "(core)" last; none for a system that isn't split (D-67). */
    readonly subsystems: readonly string[];
    readonly rto: RecoveryObjective | null;
    readonly next: Occurrence | null;
    /** The system's owner team (D-43): whom to tell, with its contact card (D-44). */
    readonly owner: string;
    readonly ownerId: string | null;
}

/** The impact rows of every active window. */
export function impactRows(s: Snapshot, now: Date): ImpactRow[] {
    const systems = new Map(s.systems.map((x) => [x.id, x]));
    return windowRows(s, now)
        .filter((w) => w.state === 'Active')
        .flatMap((w) => {
            const row = (systemId: string, how: ImpactRow['how'], through: readonly string[]): ImpactRow => ({
                id: `${w.id}/${systemId}`,
                window: w.name,
                windowId: w.id,
                system: systems.get(systemId)?.name ?? systemId,
                systemId,
                how,
                through,
                subsystems: w.impact.parts.get(systemId) ?? [],
                rto: systems.get(systemId)?.recoveryTime ?? null,
                next: w.next,
                owner: systems.get(systemId)?.teamName ?? '',
                ownerId: systems.get(systemId)?.team ?? null,
            });
            return [
                ...[...w.impact.down].map((id) => row(id, 'down', w.impact.downThrough.get(id) ?? [])),
                ...[...w.impact.needing].map(([id, through]) => row(id, 'needs', through)),
            ];
        });
}

/** A coming of a window in the next weeks. */
export interface UpcomingRow {
    readonly id: string;
    readonly window: string;
    readonly windowId: string;
    readonly timeZone: string;
    readonly occurrence: Occurrence;
    /** The weekday it starts on. */
    readonly weekday: Weekday;
    readonly hosts: number;
    readonly downSystemIds: readonly string[];
    readonly downSystems: readonly string[];
    readonly needingSystems: readonly string[];
    readonly strictestRto: RecoveryObjective | null;
}

/** Every active window's comings within `days` of `now`, earliest first. */
export function upcomingRows(s: Snapshot, now: Date, days = 28): UpcomingRow[] {
    return windowRows(s, now)
        .filter((w) => w.state === 'Active')
        .flatMap((w) => {
            const from = wallClock(now, w.timeZone);
            return (from ? occurrences(w, from, days) : []).map((o) => ({
                id: `${w.id}/${o.start}`,
                window: w.name,
                windowId: w.id,
                timeZone: w.timeZone,
                occurrence: o,
                weekday: weekdays[new Date(`${o.start.slice(0, 10)}T00:00:00Z`).getUTCDay()] ?? w.weekday,
                hosts: w.impact.hosts.length,
                downSystemIds: [...w.impact.down],
                downSystems: w.downSystems,
                needingSystems: w.needingSystems,
                strictestRto: w.strictestRto,
            }));
        })
        .sort((a, b) => byText(a.occurrence.start, b.occurrence.start) || byText(a.window, b.window));
}

/**
 * A system's patch windows (D-32): the windows of the active hosts its active components run on. `single` names the one
 * window when every such host is in it (a failure of the window takes all of them down together); null otherwise, or
 * when a host has none.
 */
export interface SystemWindows {
    readonly hosts: number;
    readonly windows: readonly string[];
    readonly single: string | null;
    readonly unassigned: number;
}

export function systemWindows(s: Snapshot): Map<string, SystemWindows> {
    const windows = new Map(s.maintenanceWindows.map((w) => [w.id, w.name]));
    const hosts = new Map(s.hosts.filter((h) => h.state === 'Active').map((h) => [h.id, h]));
    return new Map(
        s.systems.map((x): [string, SystemWindows] => {
            const on = new Set(
                s.components
                    .filter((c) => c.system === x.id && c.state === 'Active' && c.host !== null && hosts.has(c.host))
                    .map((c) => c.host ?? ''),
            );
            const of = [...on].map((h) => hosts.get(h)?.patchWindow ?? null);
            const named = sorted(of.flatMap((w) => (w ? [windows.get(w) ?? w] : [])));
            const unassigned = of.filter((w) => w === null).length;
            return [
                x.id,
                {
                    hosts: on.size,
                    windows: named,
                    single: on.size > 0 && unassigned === 0 && named.length === 1 ? (named[0] ?? null) : null,
                    unassigned,
                },
            ];
        }),
    );
}
