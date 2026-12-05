// The findings of docs/model.md ("Reported"): what the landscape allows but should not stay that way. Computed in the
// browser over the snapshot, like the lists (landscape.ts says why). Pure, so every rule is unit-tested.
import type { ComponentDetails, LinksRow } from './api';
import { support, type Snapshot } from './landscape';

export type Severity = 'error' | 'warning' | 'info';

/** One finding: its code (the prototype's), severity, the items it is about and the values its message needs. */
export interface Finding {
    readonly code: string;
    readonly severity: Severity;
    /** The system the finding belongs to, for the system detail and the map. */
    readonly system: string;
    /** The components it names (ids), first the one it is about. */
    readonly components: readonly string[];
    /** Values for the message (`findings.<code>` in the app's texts). */
    readonly values: Readonly<Record<string, string>>;
}

const severityRank: Record<Severity, number> = { error: 0, warning: 1, info: 2 };

/** Every finding of the landscape on `today` (ISO date), errors first, then by system and code. */
export function findings(s: Snapshot, today: string): Finding[] {
    const systems = new Map(s.systems.map((x) => [x.id, x]));
    const components = new Map(s.components.map((c) => [c.id, c]));
    const frameworks = new Map(s.frameworks.map((f) => [f.id, f]));
    const systemName = (id: string): string => systems.get(id)?.name ?? id;
    const label = (c: ComponentDetails): string => `${systemName(c.system)}/${c.name}`;
    const out: Finding[] = [];
    const add = (
        code: string,
        severity: Severity,
        c: ComponentDetails,
        others: ComponentDetails[],
        values: Record<string, string>,
    ) =>
        out.push({
            code,
            severity,
            system: c.system,
            components: [c.id, ...others.map((o) => o.id)],
            values: { component: label(c), ...values },
        });

    const active = s.components.filter((c) => c.state === 'Active');
    // an active link: the link is active and its source too (a decommissioned source is its own finding)
    const ends = (l: LinksRow) => ({ source: components.get(l.source), target: components.get(l.target) });

    for (const c of active) {
        const state = systems.get(c.system)?.state;
        if (state === 'Retired') add('component-of-retired-system', 'warning', c, [], { system: systemName(c.system) });
        if (state === 'Retiring') add('component-of-retiring-system', 'info', c, [], { system: systemName(c.system) });

        for (const use of c.frameworks) {
            const f = frameworks.get(use.framework);
            const major = f?.majors.find((m) => m.version === use.major);
            const name = `${f?.name ?? use.framework} ${use.major}`;
            if (!major) {
                add('unknown-major', 'error', c, [], { framework: name });
                continue;
            }
            const sup = support(major.endOfSupport, today);
            if (sup === 'ended')
                add('major-out-of-support', 'warning', c, [], { framework: name, date: major.endOfSupport ?? '' });
            if (sup === 'ending')
                add('major-support-ending', 'info', c, [], { framework: name, date: major.endOfSupport ?? '' });
        }

        if (
            c.kind === 'Database' &&
            !c.frameworks.some((u) => frameworks.get(u.framework)?.category === 'DatabaseEngine')
        )
            add('database-without-engine', 'info', c, [], {});
    }

    for (const l of s.links) {
        if (l.state !== 'Active') continue;
        const { source, target } = ends(l);
        if (!source || !target) continue;
        if (source.state === 'Decommissioned') {
            add('link-of-decommissioned', 'warning', source, [target], { target: label(target) });
            continue;
        }
        const targetState = systems.get(target.system)?.state;
        if (target.state === 'Decommissioned' || targetState === 'Retired')
            add('link-to-retired', 'warning', source, [target], { target: label(target) });
        else if (targetState === 'Retiring' && target.system !== source.system)
            add('link-to-retiring', 'info', source, [target], { target: label(target) });
    }

    // a store nothing active needs (an active link from an active component)
    const needed = new Set(
        s.links.filter((l) => l.state === 'Active' && ends(l).source?.state === 'Active').map((l) => l.target),
    );
    for (const c of active) {
        if (needed.has(c.id)) continue;
        if (c.kind === 'Database') add('unused-database', 'warning', c, [], {});
        if (c.kind === 'Share') add('unused-share', 'warning', c, [], {});
    }

    // the same name twice: two systems, or two components of one system (until unique names, Tarol-Net 01)
    const twice = <T>(items: readonly T[], key: (x: T) => string): T[][] => {
        const groups = new Map<string, T[]>();
        for (const x of items) groups.set(key(x), [...(groups.get(key(x)) ?? []), x]);
        return [...groups.values()].filter((g) => g.length > 1);
    };
    for (const group of twice(s.systems, (x) => x.name.toLowerCase())) {
        for (const x of group)
            out.push({
                code: 'duplicate-name',
                severity: 'warning',
                system: x.id,
                components: [],
                values: { name: x.name },
            });
    }
    for (const group of twice(s.components, (c) => `${c.system}/${c.name.toLowerCase()}`)) {
        const [first, ...rest] = group as [ComponentDetails, ...ComponentDetails[]];
        add('duplicate-name', 'warning', first, rest, { name: label(first) });
    }

    const order = (f: Finding): string =>
        `${severityRank[f.severity]} ${systemName(f.system)} ${f.code} ${f.values['component'] ?? ''}`;
    return out.sort((a, b) => order(a).localeCompare(order(b), 'en'));
}

/** Findings per severity, for a badge. */
export function count(list: readonly Finding[]): Record<Severity, number> {
    const n: Record<Severity, number> = { error: 0, warning: 0, info: 0 };
    for (const f of list) n[f.severity]++;
    return n;
}
