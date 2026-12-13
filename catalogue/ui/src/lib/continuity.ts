// Backups, the DR site and redundancy (D-48) set against the recovery objectives (D-30): per backup whether it is taken often
// enough for the RPO of what it backs up and when a restore was last tested; per system its backups (its own and its
// components'), its DR site and redundancy, and the gaps as columns: a restore test older than 12 months or never, an RPO
// stricter than the backups, no DR site for an RTO under 4 h. Shown, never reported (D-22). Pure functions, unit-tested in
// continuity.test.ts.
import type { BackupFrequency, BackupState, RecoveryObjective, Redundancy, Standby } from './api';
import { componentRows, type Snapshot } from './landscape';
import { underFourHours } from './impact';

const byText = (a: string, b: string): number => a.localeCompare(b, 'en');
const sorted = (values: Iterable<string>): string[] => [...new Set(values)].sort(byText);

/** How often a backup is taken, as minutes between two (continuous: none). */
export const frequencyMinutes: Record<BackupFrequency, number> = {
    Continuous: 0,
    Minutes15: 15,
    Hourly: 60,
    Hours4: 240,
    Daily: 1440,
    Weekly: 10_080,
    Monthly: 43_200,
};
/** The data an RPO allows to lose, in minutes. */
export const objectiveMinutes: Record<RecoveryObjective, number> = {
    Minutes15: 15,
    Hour1: 60,
    Hours4: 240,
    Hours8: 480,
    Day1: 1440,
    Days3: 4320,
    Week1: 10_080,
};

/** A restore test: within the last 12 months, older, or never recorded. */
export type RestoreTest = 'recent' | 'old' | 'never';

/** The day 12 months before `today` (ISO dates). */
export function yearBefore(today: string): string {
    const d = new Date(`${today}T00:00:00Z`);
    d.setUTCFullYear(d.getUTCFullYear() - 1);
    return d.toISOString().slice(0, 10);
}

/** The day 12 months after `day` (ISO dates): when the next restore test is due. */
export function yearAfter(day: string): string {
    const d = new Date(`${day}T00:00:00Z`);
    d.setUTCFullYear(d.getUTCFullYear() + 1);
    return d.toISOString().slice(0, 10);
}

export const restoreTest = (last: string | null, today: string): RestoreTest =>
    last === null ? 'never' : last < yearBefore(today) ? 'old' : 'recent';

export interface BackupRow {
    readonly id: string;
    readonly scope: string;
    /** What it backs up: the system's name or `System/component`, and the system's id. */
    readonly of: string;
    readonly systemId: string;
    readonly componentId: string | null;
    /** Where it is kept: a site's or a vendor's name. */
    readonly where: string;
    readonly siteId: string | null;
    readonly frequency: BackupFrequency;
    readonly retentionDays: number | null;
    readonly lastRestoreTest: string | null;
    readonly restoreTest: RestoreTest;
    /** The RPO it must meet: the system's, or the component's effective one (D-30). */
    readonly rpo: RecoveryObjective | null;
    /** Taken less often than the RPO allows: more data is lost than agreed. */
    readonly tooRare: boolean;
    readonly state: BackupState;
}

/** Every backup, with the RPO it must meet and its restore test on `today`. */
export function backupRows(s: Snapshot, today: string): BackupRow[] {
    const systems = new Map(s.systems.map((x) => [x.id, x]));
    const components = new Map(componentRows(s).map((c) => [c.id, c]));
    return s.backups.map((b) => {
        const c = b.component ? components.get(b.component) : undefined;
        const systemId = c?.systemId ?? b.system ?? '';
        const system = systems.get(systemId);
        const rpo = c ? (c.recovery.rpo?.objective ?? null) : (system?.recoveryPoint ?? null);
        return {
            id: b.id,
            scope: b.scope,
            of: c ? `${c.system}/${c.name}` : (system?.name ?? b.systemName ?? ''),
            systemId,
            componentId: b.component,
            where: sorted([b.siteName ?? '', b.vendorName ?? ''].filter((x) => x !== '')).join(', '),
            siteId: b.site,
            frequency: b.frequency,
            retentionDays: b.retentionDays,
            lastRestoreTest: b.lastRestoreTest,
            restoreTest: restoreTest(b.lastRestoreTest, today),
            rpo,
            tooRare: rpo !== null && frequencyMinutes[b.frequency] > objectiveMinutes[rpo],
            state: b.state,
        };
    });
}

/** A system's continuity (D-48): its backups, DR site and redundancy, and the gaps. */
export interface SystemContinuity {
    /** Its active backups and its active components', counted. */
    readonly backups: number;
    /** The oldest last restore test of them (null: none recorded), and how it stands on the day. */
    readonly oldestRestoreTest: string | null;
    /** `none` when it has no backup. */
    readonly restoreTest: RestoreTest | 'none';
    /** A backup is taken less often than the RPO it must meet. */
    readonly rpoGap: boolean;
    readonly drSite: string;
    readonly drSiteId: string | null;
    readonly standby: Standby | null;
    readonly redundancy: Redundancy | null;
    /** An RTO under 4 h (15 min, 1 h) and no DR site. */
    readonly noDrForStrictRto: boolean;
}

const restoreOrder: readonly RestoreTest[] = ['never', 'old', 'recent'];

/** Every system's continuity on `today`, by its id. */
export function systemContinuity(s: Snapshot, today: string): Map<string, SystemContinuity> {
    const backups = backupRows(s, today).filter((b) => b.state === 'Active');
    const sites = new Map(s.sites.map((x) => [x.id, x.name]));
    return new Map(
        s.systems.map((x): [string, SystemContinuity] => {
            const own = backups.filter((b) => b.systemId === x.id);
            // the worst restore test counts: one never tested is a gap whatever the others say
            const worst = own
                .map((b) => b.restoreTest)
                .sort((a, b) => restoreOrder.indexOf(a) - restoreOrder.indexOf(b))[0];
            const tested = own.flatMap((b) => (b.lastRestoreTest ? [b.lastRestoreTest] : [])).sort();
            return [
                x.id,
                {
                    backups: own.length,
                    oldestRestoreTest: tested[0] ?? null,
                    restoreTest: worst ?? 'none',
                    rpoGap: own.some((b) => b.tooRare),
                    drSite: x.drSite ? (x.drSiteName ?? sites.get(x.drSite) ?? '') : '',
                    drSiteId: x.drSite,
                    standby: x.standby,
                    redundancy: x.redundancy,
                    noDrForStrictRto: underFourHours(x.recoveryTime) && x.drSite === null,
                },
            ];
        }),
    );
}

/** Backups sort with the most frequent first. */
export const frequencyRank = (f: BackupFrequency): number => frequencyMinutes[f];
