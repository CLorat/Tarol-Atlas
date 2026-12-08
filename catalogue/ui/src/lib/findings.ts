// The findings of docs/model.md ("Reported"): what the landscape allows but should not stay that way. Computed in the
// browser over the snapshot, like the lists (landscape.ts says why). Pure, so every rule is unit-tested.
import type { ComponentsRow, LinksRow, TarolFindingsRow } from './api';
import { support, type Snapshot } from './landscape';
import { addDays, partyFindings } from './parties';

export type Severity = 'error' | 'warning' | 'info';

/** One finding: its code (the prototype's), severity, the items it is about and the values its message needs. */
export interface Finding {
    readonly code: string;
    readonly severity: Severity;
    /** The system the finding belongs to, for the system detail and the map; null for a vendor's or an unused item's. */
    readonly system: string | null;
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
    const label = (c: ComponentsRow): string => `${systemName(c.system)}/${c.name}`;
    const out: Finding[] = [];
    const add = (
        code: string,
        severity: Severity,
        c: ComponentsRow,
        others: ComponentsRow[],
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
    const ends = (l: LinksRow) => ({ source: components.get(l.source), target: components.get(l.target) });
    out.push(...reportedFindings(s));

    for (const c of active) {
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

    const needed = new Set(
        s.links.filter((l) => l.state === 'Active' && ends(l).source?.state === 'Active').map((l) => l.target),
    );
    for (const c of active) {
        if (needed.has(c.id)) continue;
        if (c.kind === 'Database') add('unused-database', 'warning', c, [], {});
        if (c.kind === 'Share') add('unused-share', 'warning', c, [], {});
    }
    // an interface nothing active reaches: a firewall rule for it is one too many (D-18)
    const reached = new Set(
        s.links.filter((l) => l.state === 'Active' && ends(l).source?.state === 'Active').map((l) => l.interface),
    );
    for (const i of s.interfaces) {
        const c = components.get(i.component);
        if (i.state !== 'Active' || c?.state !== 'Active' || reached.has(i.id)) continue;
        add('interface-unused', 'info', c, [], { interface: i.name });
    }

    out.push(...partyFindings(s, today));
    const about = (f: Finding): string =>
        f.values['component'] ?? f.values['account'] ?? f.values['certificate'] ?? f.values['vendor'] ?? '';
    const order = (f: Finding): string =>
        `${severityRank[f.severity]} ${f.system ? systemName(f.system) : '~'} ${f.code} ${about(f)}`;
    return out.sort((a, b) => order(a).localeCompare(order(b), 'en'));
}

const severityOf: Record<TarolFindingsRow['severity'], Severity> = { Error: 'error', Warning: 'warning', Info: 'info' };

/**
 * The server's findings (model/findings.tarol) as the app shows them: the system they count for on the map, the components
 * they name and the message's values, labels taken from the snapshot like the app's own findings. An item the snapshot
 * doesn't hold (read between the two) is left out.
 */
export function reportedFindings(s: Snapshot): Finding[] {
    const systems = new Map(s.systems.map((x) => [x.id, x.name]));
    const components = new Map(s.components.map((c) => [c.id, c]));
    const links = new Map(s.links.map((l) => [l.id, l]));
    const accounts = new Map(s.accounts.map((a) => [a.id, a]));
    const vendors = new Map(s.vendors.map((v) => [v.id, v]));
    const label = (c: ComponentsRow): string => `${systems.get(c.system) ?? c.system}/${c.name}`;
    const out: Finding[] = [];
    for (const f of s.reported) {
        const severity = severityOf[f.severity];
        const at = (system: string | null, ids: string[], values: Record<string, string>) =>
            out.push({ code: f.code, severity, system, components: ids, values });
        if (f.aggregate === 'Component') {
            const c = components.get(f.id);
            if (!c) continue;
            const system = systems.get(c.system) ?? c.system;
            if (f.code === 'vendor-former') at(c.system, [c.id], { vendor: f.values['vendor'] ?? '', item: label(c) });
            else at(c.system, [c.id], { component: label(c), system });
        } else if (f.aggregate === 'Link') {
            const l = links.get(f.id);
            const source = l && components.get(l.source);
            const target = l && components.get(l.target);
            if (!source || !target) continue;
            const values: Record<string, string> = { component: label(source), target: label(target) };
            for (const k of ['account', 'interface']) if (f.values[k] !== undefined) values[k] = f.values[k] ?? '';
            at(source.system, [source.id, target.id], values);
        } else if (f.aggregate === 'Account') {
            const a = accounts.get(f.id);
            if (!a) continue;
            const due = a.rotatedOn && a.rotationDays ? addDays(a.rotatedOn, a.rotationDays) : '';
            at(a.system, [], { account: a.name, date: due });
        } else {
            // a Vendor: the typed row (TarolFindingsRow) names the four aggregates the model's findings are about
            const v = vendors.get(f.id);
            if (!v) continue;
            at(null, [], { vendor: v.name, ...f.values });
        }
    }
    return out;
}

/** Findings per severity, for a badge. */
export function count(list: readonly Finding[]): Record<Severity, number> {
    const n: Record<Severity, number> = { error: 0, warning: 0, info: 0 };
    for (const f of list) n[f.severity]++;
    return n;
}
