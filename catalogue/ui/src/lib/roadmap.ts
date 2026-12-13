// The roadmap (ADR-006 E-7, D-54): every dated change of the landscape as a row, with its quarter. Planned dates of systems
// (go-live, sunset, retirement), components and hosts (decommission), the end of support of the framework and OS majors in
// use, and vendors' contract ends. A date that passed without the change is overdue: a status of the row, shown on the
// timeline, never a finding (D-22). Pure functions, unit-tested in roadmap.test.ts.
import type { Translate } from '@clorat/tarol-design';
import type { EnvironmentKind, ProtectionNeed, SystemsRow } from './api';
import { majorRows, type Snapshot } from './landscape';
import type { ListDefinition } from './lists';
import { vendorRows } from './parties';
import type { TableColumn, Tone } from './table';

export type RoadmapKind =
    'goLive' | 'sunset' | 'retire' | 'componentEnds' | 'hostEnds' | 'endOfSupport' | 'contractEnds';
export type RoadmapStatus = 'planned' | 'overdue' | 'done';

export interface RoadmapRow {
    readonly id: string;
    /** The day, `YYYY-MM-DD`. */
    readonly date: string;
    /** `2027 Q1`: sorts as text. */
    readonly quarter: string;
    readonly kind: RoadmapKind;
    /** What changes: a system, `System/component`, a host, `PostgreSQL 12`, a vendor. */
    readonly subject: string;
    /** Its page. */
    readonly href: string;
    readonly status: RoadmapStatus;
    /** The systems it concerns, by name and id; their owners, environments and highest protection need. */
    readonly systems: readonly string[];
    readonly systemIds: readonly string[];
    /** The owner teams (D-43) of the systems it concerns and, for a host or a vendor, its own. */
    readonly teams: readonly string[];
    readonly environments: readonly EnvironmentKind[];
    readonly need: ProtectionNeed | null;
}

const rank: Record<ProtectionNeed, number> = { Normal: 1, High: 2, VeryHigh: 3 };
const byText = (a: string, b: string): number => a.localeCompare(b, 'en');
const sorted = <T extends string>(values: Iterable<T>): T[] => [...new Set(values)].sort(byText);

/** The quarter of a day: `2027 Q1`. */
export function quarterOf(day: string): string {
    const month = Number(day.slice(5, 7));
    return `${day.slice(0, 4)} Q${String(Math.ceil(month / 3))}`;
}

/** The quarters from `first` to `last` (both `2027 Q1`), in order. */
export function quartersBetween(first: string, last: string): string[] {
    const index = (q: string): number => Number(q.slice(0, 4)) * 4 + Number(q.slice(6)) - 1;
    const out: string[] = [];
    for (let i = index(first); i <= index(last); i++) out.push(`${String(Math.floor(i / 4))} Q${String((i % 4) + 1)}`);
    return out;
}

/** Every dated change, the earliest first. `today` (`YYYY-MM-DD`) decides what is overdue. */
export function roadmapRows(s: Snapshot, today: string): RoadmapRow[] {
    const systems = new Map(s.systems.map((x) => [x.id, x]));
    const byName = new Map(s.systems.map((x) => [x.name, x]));
    const teamNames = new Map(s.teams.map((t) => [t.id, t.name]));
    const teamOf = (team: string | null): string => (team ? (teamNames.get(team) ?? '') : '');
    const vendorTeams = new Map(s.vendors.map((v) => [v.id, v.team]));
    const rows: RoadmapRow[] = [];
    const add = (
        id: string,
        date: string,
        kind: RoadmapKind,
        subject: string,
        href: string,
        status: RoadmapStatus,
        about: readonly SystemsRow[],
        team?: string | null,
    ): void => {
        const highest = about
            .flatMap((x) => [x.confidentiality, x.integrity, x.availability])
            .reduce<ProtectionNeed | null>((a, b) => (a === null || rank[b] > rank[a] ? b : a), null);
        rows.push({
            id,
            date,
            quarter: quarterOf(date),
            kind,
            subject,
            href,
            status,
            systems: sorted(about.map((x) => x.name)),
            systemIds: sorted(about.map((x) => x.id)),
            teams: sorted([...about.map((x) => teamOf(x.team)), teamOf(team ?? null)].filter((o) => o !== '')),
            environments: sorted(about.map((x) => x.environment)),
            need: highest,
        });
    };
    // a planned step: done once the system has moved past it, overdue once its day passed without it
    const step = (done: boolean, date: string): RoadmapStatus => (done ? 'done' : date < today ? 'overdue' : 'planned');

    for (const x of s.systems) {
        const href = `#/systems/${x.id}`;
        if (x.goLiveOn)
            add(`${x.id}/goLive`, x.goLiveOn, 'goLive', x.name, href, step(x.state !== 'Planned', x.goLiveOn), [x]);
        if (x.sunsetOn)
            add(
                `${x.id}/sunset`,
                x.sunsetOn,
                'sunset',
                x.name,
                href,
                step(x.state === 'Retiring' || x.state === 'Retired', x.sunsetOn),
                [x],
            );
        if (x.retireOn)
            add(`${x.id}/retire`, x.retireOn, 'retire', x.name, href, step(x.state === 'Retired', x.retireOn), [x]);
    }
    for (const c of s.components) {
        if (!c.decommissionOn) continue;
        const system = systems.get(c.system);
        add(
            `${c.id}/ends`,
            c.decommissionOn,
            'componentEnds',
            `${system?.name ?? c.system}/${c.name}`,
            `#/components/${c.id}`,
            step(c.state === 'Decommissioned', c.decommissionOn),
            system ? [system] : [],
        );
    }
    for (const h of s.hosts) {
        if (!h.decommissionOn) continue;
        // the systems of the active components on it
        const on = s.components.filter((c) => c.host === h.id && c.state === 'Active');
        const about = sorted(on.map((c) => c.system)).flatMap((id) => systems.get(id) ?? []);
        add(
            `${h.id}/ends`,
            h.decommissionOn,
            'hostEnds',
            h.name,
            `#/hosts/${h.id}`,
            step(h.state === 'Decommissioned', h.decommissionOn),
            about,
            h.team,
        );
    }
    // a major's end of support matters while something active uses it (a component, or a host running the operating system)
    for (const m of majorRows(s, today)) {
        if (!m.endOfSupport || m.usedBy.length === 0) continue;
        add(
            `${m.id}/support`,
            m.endOfSupport,
            'endOfSupport',
            `${m.framework} ${m.major}`,
            `#/frameworks/${m.frameworkId}`,
            m.endOfSupport < today ? 'overdue' : 'planned',
            m.systems.flatMap((n) => byName.get(n) ?? []),
        );
    }
    // a contract of an active vendor; it concerns what the vendor makes or supports
    for (const v of vendorRows(s)) {
        if (!v.contractEnds || v.state !== 'Active') continue;
        const names = [...v.makes, ...v.supports].map((n) => n.split('/')[0] ?? n);
        add(
            `${v.id}/contract`,
            v.contractEnds,
            'contractEnds',
            v.name,
            `#/vendors/${v.id}`,
            v.contractEnds < today ? 'overdue' : 'planned',
            sorted(names).flatMap((n) => byName.get(n) ?? []),
            vendorTeams.get(v.id) ?? null,
        );
    }
    return rows.sort((a, b) => byText(a.date, b.date) || byText(a.subject, b.subject));
}

const statusTone: Record<RoadmapStatus, Tone | undefined> = { overdue: 'bad', planned: undefined, done: 'muted' };

/** The Roadmap list: its rows over the snapshot, as a list and, above it, as a timeline of quarters. */
export function roadmapList(t: Translate, today: string): ListDefinition<RoadmapRow> {
    const list = (values: readonly string[]): string => values.join(', ');
    const kind = (k: string): string => t(`roadmap.kind.${k}`);
    const env = (e: string): string => t(`enum.EnvironmentKind.${e}`);
    const need = (n: string): string => t(`enum.ProtectionNeed.${n}`);
    const columns: TableColumn<RoadmapRow>[] = [
        { key: 'date', header: t('col.date'), text: (r) => r.date, sortBy: (r) => `${r.date} ${r.subject}` },
        { key: 'quarter', header: t('col.quarter'), text: (r) => r.quarter, sortBy: (r) => `${r.date} ${r.subject}` },
        { key: 'kind', header: t('col.change'), text: (r) => kind(r.kind), sortBy: (r) => kind(r.kind) },
        {
            key: 'subject',
            header: t('col.what'),
            text: (r) => r.subject,
            sortBy: (r) => r.subject,
            href: (r) => r.href,
        },
        {
            key: 'status',
            header: t('col.status'),
            text: (r) => t(`roadmap.status.${r.status}`),
            sortBy: (r) => r.status,
            tone: (r) => statusTone[r.status],
        },
        { key: 'systems', header: t('col.systems'), text: (r) => list(r.systems), wrap: true },
        { key: 'teams', header: t('col.team'), text: (r) => list(r.teams), wrap: true },
        { key: 'environments', header: t('col.environment'), text: (r) => list(r.environments.map(env)) },
        {
            key: 'need',
            header: t('col.roadmapNeed'),
            text: (r) => (r.need ? need(r.need) : ''),
            sortBy: (r) => (r.need ? rank[r.need] : 0),
            sortFirst: 'descending',
        },
    ];
    return {
        key: 'roadmap',
        title: t('list.roadmap'),
        rows: (s) => roadmapRows(s, today),
        sort: 'date',
        rowKey: (r) => r.id,
        systemsOf: (r) => r.systemIds,
        columns,
        filters: [
            { key: 'kind', label: t('col.change'), values: (r) => [r.kind], textOf: kind },
            {
                key: 'status',
                label: t('col.status'),
                values: (r) => [r.status],
                textOf: (v) => t(`roadmap.status.${v}`),
            },
            { key: 'team', label: t('col.team'), values: (r) => r.teams },
            { key: 'environment', label: t('col.environment'), values: (r) => r.environments, textOf: env },
            { key: 'need', label: t('col.roadmapNeed'), values: (r) => (r.need ? [r.need] : []), textOf: need },
            { key: 'system', label: t('col.systems'), values: (r) => r.systems },
            { key: 'quarter', label: t('col.quarter'), values: (r) => [r.quarter] },
        ],
    };
}
