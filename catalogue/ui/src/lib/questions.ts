// Open questions (D-52, ADR-006 E-12): what the landscape doesn't say yet, as named to-do lists that help complete it. A
// line names the item, the question it leaves open, how much it matters (the highest protection need of what it serves)
// and, where one command answers it, that command to run in the row. Not findings (D-22, D-50): no severity, no codes;
// a line goes away once the landscape answers it. Pure functions, unit-tested in questions.test.ts.
import type { ProtectionNeed } from './api';
import { componentRows, needRank, type Snapshot } from './landscape';
import { retentionRows } from './retention';

/** The questions, in the order the overview names them. */
export const questions = [
    'systemOwner',
    'componentHost',
    'hostPlace',
    'linkAuthentication',
    'systemRecovery',
    'personalRetention',
    'systemSignIn',
    'unsupportedMajor',
] as const;
export type Question = (typeof questions)[number];

/** A command that answers a line in place: its request name, the aggregate's id, inputs the row fills, a view to start from. */
export interface RowFix {
    readonly command: string;
    readonly ids?: Readonly<Record<string, string>>;
    readonly fixed?: Readonly<Record<string, unknown>>;
    readonly from?: Readonly<Record<string, unknown>>;
}

export interface QuestionRow {
    /** `<question>:<item id>`. */
    readonly id: string;
    readonly question: Question;
    /** The item, as people name it: `Webshop`, `CRM/crm-db`, `app-fra1-01`, `CRM/crm-web → CRM/crm-api`. */
    readonly item: string;
    /** What it needs more precisely, where the question has a detail: the missing site or segment, the major, the category. */
    readonly detail: string;
    /** The systems it serves, by name. */
    readonly systems: readonly string[];
    /** How much it matters: the highest protection need (C, I or A) of what it serves; lists are sorted by it. */
    readonly need: ProtectionNeed;
    readonly href: string;
    readonly fix: RowFix | undefined;
}

const byText = (a: string, b: string): number => a.localeCompare(b, 'en');
const sorted = (values: Iterable<string>): string[] => [...new Set(values)].filter((v) => v !== '').sort(byText);
const highest = (needs: readonly ProtectionNeed[]): ProtectionNeed =>
    needs.reduce<ProtectionNeed>((a, b) => (needRank[b] > needRank[a] ? b : a), 'Normal');

/** Every open question of the landscape on `today` (ISO date), the most important first within each question. */
export function questionRows(s: Snapshot, today: string): QuestionRow[] {
    const systems = new Map(s.systems.map((x) => [x.id, x]));
    const live = (id: string): boolean => systems.get(id)?.state !== 'Retired';
    const systemNeed = (id: string): ProtectionNeed => {
        const x = systems.get(id);
        return x ? highest([x.confidentiality, x.integrity, x.availability]) : 'Normal';
    };
    const components = componentRows(s);
    const byComponent = new Map(components.map((c) => [c.id, c]));
    const componentNeed = (id: string): ProtectionNeed => {
        const p = byComponent.get(id)?.protection;
        return p ? highest([p.confidentiality.need, p.integrity.need, p.availability.need]) : 'Normal';
    };
    const label = (id: string): string => {
        const c = byComponent.get(id);
        return c ? `${c.system}/${c.name}` : id;
    };
    const rows: QuestionRow[] = [];
    const add = (r: QuestionRow): void => {
        rows.push(r);
    };

    // a live system (planned, live or in sunset) says who owns it, how fast it must be back, and how people sign in
    const signedIn = new Set(s.signIns.filter((x) => x.state === 'Active').map((x) => x.system));
    for (const x of s.systems) {
        if (x.state === 'Retired') continue;
        const base = { item: x.name, systems: [x.name], need: systemNeed(x.id), href: `#/systems/${x.id}` };
        if (!x.owner)
            add({
                ...base,
                id: `systemOwner:${x.id}`,
                question: 'systemOwner',
                detail: '',
                fix: { command: 'changeSystemOwner', ids: { softwareSystem: x.id } },
            });
        if (!x.recoveryTime || !x.recoveryPoint)
            add({
                ...base,
                id: `systemRecovery:${x.id}`,
                question: 'systemRecovery',
                detail: [!x.recoveryTime ? 'RTO' : '', !x.recoveryPoint ? 'RPO' : ''].filter((v) => v).join(', '),
                fix: {
                    command: 'setSystemRecoveryObjectives',
                    ids: { softwareSystem: x.id },
                    from: { recoveryTime: x.recoveryTime, recoveryPoint: x.recoveryPoint },
                },
            });
        if (!signedIn.has(x.id))
            add({
                ...base,
                id: `systemSignIn:${x.id}`,
                question: 'systemSignIn',
                detail: '',
                fix: { command: 'addSignIn', fixed: { system: x.id } },
            });
    }

    // an active component says where it runs (an external service, run by others, too: its provider's cloud is a host)
    for (const c of components) {
        if (c.state !== 'Active' || !live(c.systemId)) continue;
        if (!c.hostId)
            add({
                id: `componentHost:${c.id}`,
                question: 'componentHost',
                item: `${c.system}/${c.name}`,
                detail: '',
                systems: c.protection.servedSystems,
                need: componentNeed(c.id),
                href: `#/components/${c.id}`,
                fix: { command: 'assignComponentHost', ids: { component: c.id } },
            });
    }

    // an active host says where it is and which segment it sits in; its need is the highest of what runs on it
    for (const h of s.hosts) {
        if (h.state !== 'Active' || (h.site && h.segment)) continue;
        const on = components.filter((c) => c.hostId === h.id && c.state === 'Active');
        add({
            id: `hostPlace:${h.id}`,
            question: 'hostPlace',
            item: h.name,
            detail: !h.site ? 'site' : 'segment',
            systems: sorted(on.map((c) => c.system)),
            need: highest(on.map((c) => componentNeed(c.id))),
            href: `#/hosts/${h.id}`,
            fix: !h.site
                ? { command: 'assignHostSite', ids: { host: h.id } }
                : { command: 'assignHostSegment', ids: { host: h.id } },
        });
    }

    // an active link between active components says how its source authenticates
    for (const l of s.links) {
        const source = byComponent.get(l.source);
        const target = byComponent.get(l.target);
        if (l.state !== 'Active' || l.authentication || source?.state !== 'Active' || target?.state !== 'Active')
            continue;
        add({
            id: `linkAuthentication:${l.id}`,
            question: 'linkAuthentication',
            item: `${label(l.source)} → ${label(l.target)}`,
            detail: l.interfaceName ?? '',
            systems: sorted([source.system, target.system]),
            need: componentNeed(l.target),
            href: `#/components/link-details/${l.id}`,
            fix: {
                command: 'changeLink',
                fixed: { source: l.source, interface: l.interface, kind: l.kind },
                from: { purpose: l.purpose, account: l.account },
            },
        });
    }

    // personal data a system holds says how long it is kept (D-37)
    for (const r of retentionRows(s)) {
        if (!r.personal || r.retention || !r.held) continue;
        add({
            id: `personalRetention:${r.id}`,
            question: 'personalRetention',
            item: r.system,
            detail: r.category,
            systems: [r.system],
            need: systemNeed(r.systemId),
            href: `#/systems/${r.systemId}`,
            fix: { command: 'setDataRetention', fixed: { system: r.systemId, category: r.category } },
        });
    }

    // an active component on a major past its end of support: a migration to plan, no single command answers it
    const frameworks = new Map(s.frameworks.map((f) => [f.id, f]));
    for (const c of s.components) {
        if (c.state !== 'Active' || !live(c.system)) continue;
        for (const u of c.frameworks) {
            const f = frameworks.get(u.framework);
            const end = f?.majors.find((m) => m.version === u.major)?.endOfSupport;
            if (!f || !end || end >= today) continue;
            add({
                id: `unsupportedMajor:${c.id}/${u.framework}/${u.major}`,
                question: 'unsupportedMajor',
                item: label(c.id),
                detail: `${f.name} ${u.major}`,
                systems: byComponent.get(c.id)?.protection.servedSystems ?? [],
                need: componentNeed(c.id),
                href: `#/components/${c.id}`,
                fix: undefined,
            });
        }
    }

    return rows.sort(
        (a, b) =>
            questions.indexOf(a.question) - questions.indexOf(b.question) ||
            needRank[b.need] - needRank[a.need] ||
            byText(a.item, b.item) ||
            byText(a.detail, b.detail),
    );
}

/** How many lines each question has, every question named (a question answered everywhere counts 0). */
export function questionCounts(rows: readonly QuestionRow[]): Record<Question, number> {
    const counts = Object.fromEntries(questions.map((q) => [q, 0])) as Record<Question, number>;
    for (const r of rows) counts[r.question] += 1;
    return counts;
}
