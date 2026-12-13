// Reviews (ADR-006 E-11, D-56, D-57): when each system is due for its next review, and a campaign's progress per team.
// A system is reviewed every 12 months, every 6 where a protection need is very high; its next review is due that long
// after its last confirmation, or now when it was never confirmed. Late is a status, never a finding (D-22). Pure
// functions, unit-tested in reviews.test.ts.
import type { Translate } from '@clorat/tarol-design';
import type { ProtectionNeed, ReviewStatus, SystemsRow } from './api';
import type { Snapshot } from './landscape';
import type { ListDefinition } from './lists';
import type { Tone } from './table';

/** Months between two reviews of a system: 6 where a protection need is very high, else 12. */
export function reviewInterval(x: Pick<SystemsRow, 'confidentiality' | 'integrity' | 'availability'>): 6 | 12 {
    return [x.confidentiality, x.integrity, x.availability].includes('VeryHigh') ? 6 : 12;
}

/** `day` (`YYYY-MM-DD`) plus `months`, the month's last day where it is shorter. */
export function addMonths(day: string, months: number): string {
    const [y, m, d] = day.split('-').map(Number) as [number, number, number];
    const total = y * 12 + (m - 1) + months;
    const year = Math.floor(total / 12);
    const month = total % 12;
    const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    return new Date(Date.UTC(year, month, Math.min(d, last))).toISOString().slice(0, 10);
}

export type DueState = 'never' | 'overdue' | 'due' | 'ok';

export interface ReviewDueRow {
    readonly id: string;
    readonly name: string;
    readonly team: string;
    readonly environment: SystemsRow['environment'];
    readonly need: ProtectionNeed;
    readonly interval: 6 | 12;
    readonly lastReviewed: string | null;
    /** The day the next review is due; `null` when it was never confirmed (due now). */
    readonly nextDue: string | null;
    /** never confirmed, past its due day, due within 30 days, or fine. */
    readonly due: DueState;
    /** Its latest campaign and its answer there. */
    readonly campaign: string;
    readonly status: ReviewStatus | null;
}

const rank: Record<ProtectionNeed, number> = { Normal: 1, High: 2, VeryHigh: 3 };

/** The systems not retired, with their review interval and when the next review is due on `today`. */
export function reviewDueRows(s: Snapshot, today: string): ReviewDueRow[] {
    const teams = new Map(s.teams.map((t) => [t.id, t.name]));
    const campaigns = new Map(s.reviewCampaigns.map((c) => [c.id, c.name]));
    const soon = addMonths(today, 1);
    return s.systems
        .filter((x) => x.state !== 'Retired')
        .map((x) => {
            const interval = reviewInterval(x);
            const nextDue = x.lastReviewedOn ? addMonths(x.lastReviewedOn, interval) : null;
            const due: DueState = !nextDue ? 'never' : nextDue < today ? 'overdue' : nextDue <= soon ? 'due' : 'ok';
            const need = [x.confidentiality, x.integrity, x.availability].reduce((a, b) => (rank[b] > rank[a] ? b : a));
            return {
                id: x.id,
                name: x.name,
                team: x.team ? (teams.get(x.team) ?? '') : '',
                environment: x.environment,
                need,
                interval,
                lastReviewed: x.lastReviewedOn,
                nextDue,
                due,
                campaign: x.reviewCampaign ? (campaigns.get(x.reviewCampaign) ?? '') : '',
                status: x.reviewStatus,
            };
        });
}

export interface TeamProgress {
    readonly team: string;
    readonly systems: number;
    readonly waiting: number;
    readonly confirmed: number;
    readonly notMine: number;
    readonly notReviewed: number;
    /** Waiting after the campaign's due day. */
    readonly late: boolean;
}

/** A campaign's systems per owner team: how many are answered, and whether the team is late on `today`. */
export function campaignProgress(s: Snapshot, campaignId: string, today: string): TeamProgress[] {
    const campaign = s.reviewCampaigns.find((c) => c.id === campaignId);
    if (!campaign) return [];
    const teams = new Map(s.teams.map((t) => [t.id, t.name]));
    const inIt = s.systems.filter((x) => x.reviewCampaign === campaignId);
    const byTeam = new Map<string, SystemsRow[]>();
    for (const x of inIt) {
        const team = x.team ? (teams.get(x.team) ?? '') : '';
        byTeam.set(team, [...(byTeam.get(team) ?? []), x]);
    }
    const count = (xs: readonly SystemsRow[], status: ReviewStatus): number =>
        xs.filter((x) => x.reviewStatus === status).length;
    return [...byTeam.entries()]
        .map(([team, xs]) => {
            const waiting = count(xs, 'Pending');
            return {
                team,
                systems: xs.length,
                waiting,
                confirmed: count(xs, 'Confirmed'),
                notMine: count(xs, 'NotMine'),
                notReviewed: count(xs, 'Lapsed'),
                late: waiting > 0 && campaign.state === 'Open' && campaign.due < today,
            };
        })
        .sort((a, b) => Number(b.late) - Number(a.late) || b.waiting - a.waiting || a.team.localeCompare(b.team, 'en'));
}

/** The live systems a campaign's scope picks: an environment and an owner team, each optional. */
export function systemsInScope(s: Snapshot, environment: string | null, team: string | null): SystemsRow[] {
    return s.systems
        .filter((x) => x.state === 'Live')
        .filter((x) => !environment || x.environment === environment)
        .filter((x) => !team || x.team === team)
        .sort((a, b) => a.name.localeCompare(b.name, 'en'));
}

const dueTone: Record<DueState, Tone | undefined> = { never: 'warn', overdue: 'bad', due: 'warn', ok: undefined };

/** The Review due list: every system not retired with its interval, last review and next due day. */
export function reviewDueList(t: Translate, today: string): ListDefinition<ReviewDueRow> {
    const need = (n: string): string => t(`enum.ProtectionNeed.${n}`);
    const status = (r: ReviewDueRow): string => (r.status ? t(`enum.ReviewStatus.${r.status}`) : '');
    return {
        key: 'reviewDue',
        title: t('list.reviewDue'),
        rows: (s) => reviewDueRows(s, today),
        sort: 'nextDue',
        rowKey: (r) => r.id,
        systemsOf: (r) => [r.id],
        columns: [
            {
                key: 'name',
                header: t('col.name'),
                text: (r) => r.name,
                sortBy: (r) => r.name,
                href: (r) => `#/systems/${r.id}`,
            },
            { key: 'team', header: t('col.team'), text: (r) => r.team, sortBy: (r) => r.team },
            {
                key: 'environment',
                header: t('col.environment'),
                text: (r) => t(`enum.EnvironmentKind.${r.environment}`),
            },
            {
                key: 'need',
                header: t('col.roadmapNeed'),
                text: (r) => need(r.need),
                sortBy: (r) => rank[r.need],
                sortFirst: 'descending',
            },
            {
                key: 'interval',
                header: t('col.reviewInterval'),
                text: (r) => t(`review.every${String(r.interval)}`),
                sortBy: (r) => r.interval,
            },
            {
                key: 'lastReviewed',
                header: t('col.lastReviewed'),
                text: (r) => r.lastReviewed ?? '',
                sortBy: (r) => r.lastReviewed ?? '',
            },
            {
                key: 'nextDue',
                header: t('col.nextReview'),
                text: (r) => r.nextDue ?? t('review.dueNow'),
                sortBy: (r) => r.nextDue ?? '0000',
                tone: (r) => dueTone[r.due],
            },
            { key: 'campaign', header: t('col.campaign'), text: (r) => r.campaign, sortBy: (r) => r.campaign },
            { key: 'status', header: t('col.reviewStatus'), text: status, sortBy: status },
        ],
        filters: [
            { key: 'due', label: t('col.nextReview'), values: (r) => [r.due], textOf: (v) => t(`review.due.${v}`) },
            { key: 'team', label: t('col.team'), values: (r) => (r.team ? [r.team] : []) },
            {
                key: 'environment',
                label: t('col.environment'),
                values: (r) => [r.environment],
                textOf: (v) => t(`enum.EnvironmentKind.${v}`),
            },
            { key: 'need', label: t('col.roadmapNeed'), values: (r) => [r.need], textOf: need },
            {
                key: 'status',
                label: t('col.reviewStatus'),
                values: (r) => (r.status ? [r.status] : []),
                textOf: (v) => t(`enum.ReviewStatus.${v}`),
            },
        ],
    };
}
