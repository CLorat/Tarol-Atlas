// Reports (ADR-006 E-13, D-74): clean pages for reviewers and management, made to print or attach, built from what the
// landscape already records. A report is facts (a label and a value) and tables of text, so the page, the print and the
// CSV show exactly the same. Lists and columns, never findings (D-22): nothing here is rated, only counted and shown.
// Pure functions over the snapshot, unit-tested in reports.test.ts.
import type { Column } from '@clorat/tarol-components';
import { toCsv } from '@clorat/tarol-components';
import type { Translate } from '@clorat/tarol-design';
import type { ProtectionNeed, RecoveryObjective, SystemsRow } from './api';
import { needRank, recoveryOrder, systemRows, type Snapshot, type SystemRow } from './landscape';
import { dueItems } from './due';
import { campaignProgress, reviewDueRows } from './reviews';
import { quarterOf, roadmapRows } from './roadmap';

/** One fact at the top of a report. */
export interface ReportFact {
    readonly label: string;
    readonly value: string;
}

/** One table of a report, as text. */
export interface ReportTable {
    /** The CSV file's name (without `.csv`) and the table's id on the page. */
    readonly key: string;
    readonly title: string;
    readonly headers: readonly string[];
    readonly rows: readonly (readonly string[])[];
    /** Right-aligned columns (counts), by index. */
    readonly numeric?: readonly number[];
}

export interface Report {
    readonly key: string;
    readonly title: string;
    /** What it answers, in one sentence. */
    readonly lead: string;
    readonly facts: readonly ReportFact[];
    readonly tables: readonly ReportTable[];
    /** What it can't say yet, plainly. */
    readonly notes: readonly string[];
}

/** A table as CSV, with the same rules as the lists' CSV (a formula-like cell is quoted as text). */
export function tableCsv(table: ReportTable): string {
    const columns: Column<readonly string[]>[] = table.headers.map((header, i) => ({
        key: `c${String(i)}`,
        header,
        text: (r) => r[i] ?? '',
    }));
    return toCsv(columns, table.rows);
}

const byText = (a: string, b: string): number => a.localeCompare(b, 'en');
const yes = (t: Translate, v: boolean): string => (v ? t('report.yes') : '');
const of = (t: Translate, n: number, total: number): string =>
    t('report.of', { count: String(n), total: String(total) });

const highestNeed = (x: Pick<SystemRow, 'confidentiality' | 'integrity' | 'availability'>): ProtectionNeed =>
    [x.confidentiality, x.integrity, x.availability].reduce<ProtectionNeed>(
        (a, b) => (needRank[b] > needRank[a] ? b : a),
        'Normal',
    );

const live = (s: Snapshot): SystemRow[] =>
    systemRows(s)
        .filter((x) => x.state === 'Live')
        .sort((a, b) => byText(a.name, b.name));

/**
 * Protection need and compliance: the live systems' needs per owner team, the regimes and the systems under each, and every
 * live system with its needs, data and regimes.
 */
export function protectionReport(s: Snapshot, t: Translate): Report {
    const systems = live(s);
    const need = (n: ProtectionNeed): string => t(`enum.ProtectionNeed.${n}`);
    const noTeam = t('report.noTeam');
    const teams = [...new Set(systems.map((x) => x.owner || noTeam))].sort(byText);
    const regimeIds = new Map(s.regimes.map((r) => [r.name, r]));
    const regimes = s.regimes.filter((r) => r.state === 'Active').sort((a, b) => byText(a.name, b.name));
    const countNeed = (xs: readonly SystemRow[], n: ProtectionNeed): number =>
        xs.filter((x) => highestNeed(x) === n).length;
    const classified = (xs: readonly SystemRow[]): number => xs.filter((x) => x.classification !== null).length;
    const regulated = (xs: readonly SystemRow[]): number => xs.filter((x) => x.regimes.length > 0).length;
    const ordered = [...systems].sort(
        (a, b) => needRank[highestNeed(b)] - needRank[highestNeed(a)] || byText(a.name, b.name),
    );
    return {
        key: 'protection',
        title: t('report.protection.title'),
        lead: t('report.protection.lead'),
        facts: [
            { label: t('report.liveSystems'), value: String(systems.length) },
            { label: t('report.protection.veryHigh'), value: of(t, countNeed(systems, 'VeryHigh'), systems.length) },
            { label: t('report.protection.classified'), value: of(t, classified(systems), systems.length) },
            { label: t('report.protection.regulated'), value: of(t, regulated(systems), systems.length) },
        ],
        tables: [
            {
                key: 'protection-by-team',
                title: t('report.protection.byTeam'),
                headers: [
                    t('col.team'),
                    need('VeryHigh'),
                    need('High'),
                    need('Normal'),
                    t('report.protection.classifiedCol'),
                    t('report.protection.regulatedCol'),
                ],
                numeric: [1, 2, 3, 4, 5],
                rows: teams.map((team) => {
                    const xs = systems.filter((x) => (x.owner || noTeam) === team);
                    return [
                        team,
                        String(countNeed(xs, 'VeryHigh')),
                        String(countNeed(xs, 'High')),
                        String(countNeed(xs, 'Normal')),
                        of(t, classified(xs), xs.length),
                        of(t, regulated(xs), xs.length),
                    ];
                }),
            },
            {
                key: 'protection-regimes',
                title: t('report.protection.regimes'),
                headers: [t('report.regime'), t('col.team'), t('report.liveSystems'), t('col.systems')],
                numeric: [2],
                rows: regimes.map((r) => {
                    const xs = systems.filter((x) => x.regimes.some((name) => regimeIds.get(name)?.id === r.id));
                    return [r.name, r.teamName ?? '', String(xs.length), xs.map((x) => x.name).join(', ')];
                }),
            },
            {
                key: 'protection-systems',
                title: t('report.protection.systems'),
                headers: [
                    t('col.system'),
                    t('col.team'),
                    t('col.environment'),
                    t('col.confidentiality'),
                    t('report.i'),
                    t('report.a'),
                    t('col.classification'),
                    t('col.dataCategories'),
                    t('col.regimes'),
                ],
                rows: ordered.map((x) => [
                    x.name,
                    x.owner,
                    t(`enum.EnvironmentKind.${x.environment}`),
                    need(x.confidentiality),
                    need(x.integrity),
                    need(x.availability),
                    x.classification ? t(`enum.DataClassification.${x.classification}`) : t('report.notClassified'),
                    x.categories.map((c) => t(`enum.DataCategory.${c}`)).join(', '),
                    x.regimes.join(', '),
                ]),
            },
        ],
        notes: [],
    };
}

/** The hosts and sites a system's active components run on, by name. */
function placement(s: Snapshot, system: string): { hosts: string[]; sites: string[] } {
    const hosts = new Map(s.hosts.map((h) => [h.id, h]));
    const on = s.components.flatMap((c) => {
        const h = c.system === system && c.state === 'Active' && c.host !== null ? hosts.get(c.host) : undefined;
        return h !== undefined && h.state !== 'Decommissioned' ? [h] : [];
    });
    return {
        hosts: [...new Set(on.map((h) => h.name))].sort(byText),
        sites: [...new Set(on.flatMap((h) => (h.siteName ? [h.siteName] : [])))].sort(byText),
    };
}

/**
 * Continuity: the live systems' recovery objectives (D-30) by tier, and each with its availability need and where it runs.
 * "One site" is a column, not a warning: everything it runs on is in one site.
 */
export function continuityReport(s: Snapshot, t: Translate): Report {
    const systems = live(s);
    const objective = (o: RecoveryObjective | null): string =>
        o ? t(`enum.RecoveryObjective.${o}`) : t('report.continuity.none');
    const rank = (o: RecoveryObjective | null): number => (o ? recoveryOrder.indexOf(o) : recoveryOrder.length);
    const rows = systems
        .map((x) => ({ x, where: placement(s, x.id) }))
        .sort((a, b) => rank(a.x.rto) - rank(b.x.rto) || byText(a.x.name, b.x.name));
    const oneSite = rows.filter((r) => r.where.sites.length === 1).length;
    const tiers = [...recoveryOrder, null].map((o) => ({ o, xs: systems.filter((x) => x.rto === o) }));
    return {
        key: 'continuity',
        title: t('report.continuity.title'),
        lead: t('report.continuity.lead'),
        facts: [
            { label: t('report.liveSystems'), value: String(systems.length) },
            {
                label: t('report.continuity.withRto'),
                value: of(t, systems.filter((x) => x.rto !== null).length, systems.length),
            },
            {
                label: t('report.continuity.withRpo'),
                value: of(t, systems.filter((x) => x.rpo !== null).length, systems.length),
            },
            { label: t('report.continuity.oneSite'), value: of(t, oneSite, systems.length) },
        ],
        tables: [
            {
                key: 'continuity-tiers',
                title: t('report.continuity.tiers'),
                headers: [t('col.rto'), t('report.liveSystems'), t('col.systems')],
                numeric: [1],
                rows: tiers
                    .filter((x) => x.xs.length > 0)
                    .map(({ o, xs }) => [objective(o), String(xs.length), xs.map((x) => x.name).join(', ')]),
            },
            {
                key: 'continuity-systems',
                title: t('report.continuity.systems'),
                headers: [
                    t('col.system'),
                    t('col.team'),
                    t('report.a'),
                    t('col.rto'),
                    t('col.rpo'),
                    t('col.hosts'),
                    t('col.sites'),
                    t('report.continuity.oneSiteCol'),
                ],
                rows: rows.map(({ x, where }) => [
                    x.name,
                    x.owner,
                    t(`enum.ProtectionNeed.${x.availability}`),
                    objective(x.rto),
                    objective(x.rpo),
                    where.hosts.join(', '),
                    where.sites.join(', '),
                    yes(t, where.sites.length === 1),
                ]),
            },
        ],
        notes: [t('report.continuity.notYet')],
    };
}

/** A review campaign's result (E-11): its progress per team and every system's answer, with who and why. */
export function campaignReport(s: Snapshot, t: Translate, campaignId: string, today: string): Report | null {
    const campaign = s.reviewCampaigns.find((c) => c.id === campaignId);
    if (!campaign) return null;
    const teams = new Map(s.teams.map((x) => [x.id, x.name]));
    const people = new Map(s.people.flatMap((p) => (p.login === null ? [] : [[p.login, p.name] as const])));
    const systems = s.systems.filter((x) => x.reviewCampaign === campaignId).sort((a, b) => byText(a.name, b.name));
    const count = (status: SystemsRow['reviewStatus']): number =>
        systems.filter((x) => x.reviewStatus === status).length;
    const answer = (x: SystemsRow): string => (x.reviewStatus ? t(`enum.ReviewStatus.${x.reviewStatus}`) : '');
    const who = (x: SystemsRow): string => {
        // the Systems list carries who confirmed, not who handed it back (`declinedBy` is on the system's page)
        const id = x.reviewStatus === 'Confirmed' ? x.lastReviewedBy : null;
        return id ? (people.get(id) ?? id) : '';
    };
    return {
        key: 'review',
        title: t('report.review.title', { name: campaign.name }),
        lead: t('report.review.lead'),
        facts: [
            { label: t('col.team'), value: campaign.teamName ?? teams.get(campaign.team) ?? '' },
            { label: t('report.review.started'), value: campaign.startedOn },
            { label: t('report.review.due'), value: campaign.due },
            { label: t('report.review.state'), value: t(`state.ReviewCampaign.${campaign.state}`) },
            { label: t('enum.ReviewStatus.Confirmed'), value: of(t, count('Confirmed'), systems.length) },
            { label: t('enum.ReviewStatus.NotMine'), value: of(t, count('NotMine'), systems.length) },
            { label: t('enum.ReviewStatus.Pending'), value: of(t, count('Pending'), systems.length) },
            { label: t('enum.ReviewStatus.Lapsed'), value: of(t, count('Lapsed'), systems.length) },
        ],
        tables: [
            {
                key: 'review-teams',
                title: t('report.review.byTeam'),
                headers: [
                    t('col.team'),
                    t('col.systems'),
                    t('enum.ReviewStatus.Confirmed'),
                    t('enum.ReviewStatus.NotMine'),
                    t('enum.ReviewStatus.Pending'),
                    t('enum.ReviewStatus.Lapsed'),
                    t('report.review.late'),
                ],
                numeric: [1, 2, 3, 4, 5],
                rows: campaignProgress(s, campaignId, today).map((p) => [
                    p.team || t('report.noTeam'),
                    String(p.systems),
                    String(p.confirmed),
                    String(p.notMine),
                    String(p.waiting),
                    String(p.notReviewed),
                    yes(t, p.late),
                ]),
            },
            {
                key: 'review-systems',
                title: t('report.review.systems'),
                headers: [
                    t('col.system'),
                    t('col.team'),
                    t('report.review.answer'),
                    t('report.review.by'),
                    t('report.review.on'),
                    t('report.review.reason'),
                ],
                rows: systems.map((x) => [
                    x.name,
                    x.team ? (teams.get(x.team) ?? '') : '',
                    answer(x),
                    who(x),
                    x.reviewStatus === 'Confirmed' ? (x.lastReviewedOn ?? '') : '',
                    x.reviewStatus === 'NotMine' ? (x.declineReason ?? '') : '',
                ]),
            },
        ],
        notes: [],
    };
}

/** The quarter `n` quarters after `quarter` (`2027 Q1` + 1 → `2027 Q2`), in `quarterOf`'s notation. */
export function quarterPlus(quarter: string, n: number): string {
    const i = Number(quarter.slice(0, 4)) * 4 + Number(quarter.slice(6)) - 1 + n;
    return `${String(Math.floor(i / 4))} Q${String((i % 4) + 1)}`;
}

/**
 * The roadmap outlook (E-7): what is overdue, and what is planned for this quarter and the three after it: go-lives,
 * sunsets, retirements, decommissions, ends of support and contract ends.
 */
export function roadmapReport(s: Snapshot, t: Translate, today: string): Report {
    const rows = roadmapRows(s, today);
    const first = quarterOf(today);
    const last = quarterPlus(first, 3);
    const overdue = rows.filter((r) => r.status === 'overdue').sort((a, b) => a.date.localeCompare(b.date));
    const coming = rows
        .filter((r) => r.status === 'planned' && r.quarter >= first && r.quarter <= last)
        .sort((a, b) => a.date.localeCompare(b.date) || byText(a.subject, b.subject));
    const kind = (k: string): string => t(`roadmap.kind.${k}`);
    const count = (k: string): string => String(coming.filter((r) => r.kind === k).length);
    const line = (r: (typeof rows)[number]): string[] => [r.date, kind(r.kind), r.subject, r.teams.join(', ')];
    return {
        key: 'roadmap',
        title: t('report.roadmap.title'),
        lead: t('report.roadmap.lead', { first, last }),
        facts: [
            { label: t('roadmap.status.overdue'), value: String(overdue.length) },
            { label: t('report.roadmap.coming'), value: String(coming.length) },
            { label: kind('goLive'), value: count('goLive') },
            { label: kind('retire'), value: count('retire') },
            { label: kind('endOfSupport'), value: count('endOfSupport') },
        ],
        tables: [
            {
                key: 'roadmap-overdue',
                title: t('report.roadmap.overdue'),
                headers: [t('report.date'), t('col.what'), t('report.subject'), t('col.teams')],
                rows: overdue.map(line),
            },
            {
                key: 'roadmap-coming',
                title: t('report.roadmap.comingTable', { first, last }),
                headers: [t('report.quarter'), t('report.date'), t('col.what'), t('report.subject'), t('col.teams')],
                rows: coming.map((r) => [r.quarter, ...line(r)]),
            },
        ],
        notes: [],
    };
}

/** One open question of a team: what to do, about what, by when. */
interface Question {
    readonly team: string;
    readonly kind: 'due' | 'review' | 'classify' | 'objectives' | 'overdue';
    readonly what: string;
    readonly when: string;
}

/**
 * The open questions per owner team (D-50: to-dos, not warnings): what comes due within 90 days, systems waiting for or
 * due a review, live systems without a data classification or recovery objectives, and lifecycle dates that passed (ends
 * of support and contracts are already what comes due).
 */
export function questionsReport(s: Snapshot, t: Translate, today: string): Report {
    const noTeam = t('report.noTeam');
    const teamName = new Map(s.teams.map((x) => [x.id, x.name]));
    const nameOf = (id: string | null): string => (id ? (teamName.get(id) ?? noTeam) : noTeam);
    const questions: Question[] = [];
    const each = (teams: readonly string[]): readonly string[] => (teams.length > 0 ? teams : [noTeam]);
    for (const d of dueItems(s, today).filter((x) => x.days <= 90)) {
        for (const team of each(d.owners))
            questions.push({ team, kind: 'due', what: t(`due.kind.${d.kind}`, { what: d.what }), when: d.when });
    }
    for (const r of reviewDueRows(s, today).filter((x) => x.due === 'never' || x.due === 'overdue')) {
        questions.push({ team: r.team || noTeam, kind: 'review', what: r.name, when: r.nextDue ?? '' });
    }
    for (const x of s.systems.filter((y) => y.state === 'Live')) {
        if (x.dataClassification === null)
            questions.push({ team: nameOf(x.team), kind: 'classify', what: x.name, when: '' });
        if (x.recoveryTime === null || x.recoveryPoint === null)
            questions.push({ team: nameOf(x.team), kind: 'objectives', what: x.name, when: '' });
    }
    // the lifecycle steps only: ends of support and contracts are already what comes due
    const steps = new Set(['goLive', 'sunset', 'retire', 'componentEnds', 'hostEnds']);
    for (const r of roadmapRows(s, today).filter((x) => x.status === 'overdue' && steps.has(x.kind))) {
        for (const team of each(r.teams))
            questions.push({
                team,
                kind: 'overdue',
                what: `${t(`roadmap.kind.${r.kind}`)}: ${r.subject}`,
                when: r.date,
            });
    }
    const kinds: Question['kind'][] = ['due', 'review', 'classify', 'objectives', 'overdue'];
    const teams = [...new Set(questions.map((q) => q.team))].sort(
        (a, b) => Number(a === noTeam) - Number(b === noTeam) || byText(a, b),
    );
    const ordered = [...questions].sort(
        (a, b) =>
            byText(a.team, b.team) ||
            kinds.indexOf(a.kind) - kinds.indexOf(b.kind) ||
            (a.when || '9999').localeCompare(b.when || '9999') ||
            byText(a.what, b.what),
    );
    return {
        key: 'questions',
        title: t('report.questions.title'),
        lead: t('report.questions.lead'),
        facts: [
            { label: t('report.questions.open'), value: String(questions.length) },
            { label: t('report.questions.teams'), value: String(teams.filter((x) => x !== noTeam).length) },
        ],
        tables: [
            {
                key: 'questions-by-team',
                title: t('report.questions.byTeam'),
                headers: [t('col.team'), ...kinds.map((k) => t(`report.questions.kind.${k}`))],
                numeric: [1, 2, 3, 4, 5],
                rows: teams.map((team) => [
                    team,
                    ...kinds.map((k) => String(questions.filter((q) => q.team === team && q.kind === k).length)),
                ]),
            },
            {
                key: 'questions-all',
                title: t('report.questions.all'),
                headers: [t('col.team'), t('report.questions.question'), t('col.what'), t('report.date')],
                rows: ordered.map((q) => [q.team, t(`report.questions.kind.${q.kind}`), q.what, q.when]),
            },
        ],
        notes: [],
    };
}

/**
 * A system sheet: one system on one page, for its owners and its reviewers. Its facts (owner, environment, needs, data,
 * objectives, review, planned dates), its active components with their hosts, its active links both ways, how users sign
 * in, its accounts and its retention rules.
 */
export function systemSheet(s: Snapshot, t: Translate, id: string): Report | null {
    const x = s.systems.find((y) => y.id === id);
    if (!x) return null;
    const label = (type: string, v: string | null | undefined): string => (v ? t(`enum.${type}.${v}`) : '');
    const team = x.team ? (s.teams.find((y) => y.id === x.team)?.name ?? '') : '';
    const regimes = new Map(s.regimes.map((r) => [r.id, r.name]));
    const hosts = new Map(s.hosts.map((h) => [h.id, h]));
    const subsystems = new Map(s.subsystems.map((y) => [y.id, y.name]));
    const frameworks = new Map(s.frameworks.map((f) => [f.id, f.name]));
    const own = s.components
        .filter((c) => c.system === id && c.state === 'Active')
        .sort((a, b) => byText(a.name, b.name));
    const ownIds = new Set(own.map((c) => c.id));
    const end = (component: string | null, name?: string, system?: string, device?: string): string =>
        component ? `${system ?? ''}/${name ?? component}` : (device ?? '');
    const links = s.links
        .filter((l) => l.state === 'Active')
        .flatMap((l) => {
            const out = l.sourceComponent !== null && ownIds.has(l.sourceComponent);
            const into = l.targetComponent !== null && ownIds.has(l.targetComponent);
            if (!out && !into) return [];
            return [
                [
                    out ? t('report.sheet.uses') : t('report.sheet.usedBy'),
                    end(l.sourceComponent, l.sourceName, l.sourceSystem, l.sourceDeviceName),
                    end(l.targetComponent, l.targetName, l.targetSystem, l.targetDeviceName),
                    label('LinkKind', l.kind),
                    label('Authentication', l.authentication),
                    l.purpose ?? '',
                ],
            ];
        })
        .sort(
            (a, b) =>
                byText(a[0] ?? '', b[0] ?? '') || byText(a[1] ?? '', b[1] ?? '') || byText(a[2] ?? '', b[2] ?? ''),
        );
    const planned = [
        x.goLiveOn ? `${t('roadmap.kind.goLive')} ${x.goLiveOn}` : '',
        x.sunsetOn ? `${t('roadmap.kind.sunset')} ${x.sunsetOn}` : '',
        x.retireOn ? `${t('roadmap.kind.retire')} ${x.retireOn}` : '',
    ].filter(Boolean);
    return {
        key: 'system',
        title: t('report.sheet.title', { name: x.name }),
        lead: t('report.sheet.lead'),
        facts: [
            { label: t('col.team'), value: team || t('report.noTeam') },
            { label: t('col.environment'), value: label('EnvironmentKind', x.environment) },
            { label: t('report.sheet.state'), value: t(`state.SoftwareSystem.${x.state}`) },
            { label: t('col.confidentiality'), value: label('ProtectionNeed', x.confidentiality) },
            { label: t('report.i'), value: label('ProtectionNeed', x.integrity) },
            { label: t('report.a'), value: label('ProtectionNeed', x.availability) },
            {
                label: t('col.classification'),
                value: x.dataClassification
                    ? label('DataClassification', x.dataClassification)
                    : t('report.notClassified'),
            },
            {
                label: t('col.regimes'),
                value:
                    x.regimes
                        .map((r) => regimes.get(r) ?? r)
                        .sort(byText)
                        .join(', ') || '—',
            },
            {
                label: t('col.rto'),
                value: x.recoveryTime ? label('RecoveryObjective', x.recoveryTime) : t('report.continuity.none'),
            },
            {
                label: t('col.rpo'),
                value: x.recoveryPoint ? label('RecoveryObjective', x.recoveryPoint) : t('report.continuity.none'),
            },
            { label: t('report.sheet.reviewed'), value: x.lastReviewedOn ?? t('report.sheet.never') },
            { label: t('report.sheet.planned'), value: planned.join(' · ') || '—' },
        ],
        tables: [
            {
                key: 'system-components',
                title: t('col.components'),
                headers: [
                    t('col.name'),
                    t('col.kind'),
                    t('col.subsystem'),
                    t('col.host'),
                    t('col.site'),
                    t('col.frameworks'),
                ],
                rows: own.map((c) => {
                    const h = c.host ? hosts.get(c.host) : undefined;
                    return [
                        c.name,
                        label('ComponentKind', c.kind),
                        c.subsystem ? (subsystems.get(c.subsystem) ?? '') : '',
                        h?.name ?? '',
                        h?.siteName ?? '',
                        c.frameworks
                            .map((f) => `${frameworks.get(f.framework) ?? f.framework} ${f.major}`)
                            .sort(byText)
                            .join(', '),
                    ];
                }),
            },
            {
                key: 'system-links',
                title: t('report.sheet.links'),
                headers: [
                    t('report.sheet.direction'),
                    t('col.from'),
                    t('col.to'),
                    t('col.kind'),
                    t('col.authentication'),
                    t('col.purpose'),
                ],
                rows: links,
            },
            {
                key: 'system-sign-ins',
                title: t('report.sheet.signIns'),
                headers: [t('col.identityProvider'), t('col.users'), t('col.protocol'), t('col.sso'), t('col.mfa')],
                rows: s.signIns
                    .filter((y) => y.system === id && y.state === 'Active')
                    .map((y) => [
                        y.identityProviderName ?? '',
                        label('UserGroup', y.users),
                        label('SignInProtocol', y.protocol),
                        yes(t, y.sso),
                        yes(t, y.mfa),
                    ]),
            },
            {
                key: 'system-accounts',
                title: t('col.accounts'),
                headers: [t('col.name'), t('col.kind'), t('col.credential'), t('report.sheet.rotatedOn')],
                rows: s.accounts
                    .filter((a) => a.system === id && a.state === 'Active')
                    .sort((a, b) => byText(a.name, b.name))
                    .map((a) => [
                        a.name,
                        label('AccountKind', a.kind),
                        label('Credential', a.credential),
                        a.rotatedOn ?? '',
                    ]),
            },
            {
                key: 'system-retention',
                title: t('report.sheet.retention'),
                headers: [t('col.dataCategory'), t('col.kind'), t('report.sheet.months'), t('col.retentionBasis')],
                rows: s.retentions
                    .filter((r) => r.system === id && r.state !== 'Cleared')
                    .map((r) => [
                        label('DataCategory', r.category),
                        label('RetentionKind', r.kind),
                        r.months === null ? '' : String(r.months),
                        r.basis ?? '',
                    ]),
            },
        ],
        notes: [],
    };
}
