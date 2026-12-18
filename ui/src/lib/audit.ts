// The audit view per regime (D-86, R3): pick a management system or regime and see its risks in three groups, as an auditor
// asks for them: reduced to an acceptable level, accepted (by whom, why), and open. Judged per asset: a risk on a type or a
// characteristic is reduced on one asset and open on another, since its requirements are reviewed per asset. Pure, so it is
// tested without a server; worked out here, as the model can't follow a risk to the assets that inherit it (D-84).
import type { FulfilmentsRow, FulfilmentStatus } from './api';
import type { AssetRisk, RegisterRow } from './risks';

/** A reducing requirement on one asset: its last review's status, or never reviewed. */
export interface RequirementOnAsset {
    readonly id: string;
    readonly title: string;
    readonly status: FulfilmentStatus | null;
    readonly reviewedOn: string | null;
}

export interface AuditRow {
    readonly risk: RegisterRow;
    readonly asset: AssetRisk['asset'] | null;
    readonly requirements: readonly RequirementOnAsset[];
}

export interface Audit {
    readonly reduced: readonly AuditRow[];
    readonly accepted: readonly AuditRow[];
    readonly open: readonly AuditRow[];
}

/** The asset a fulfilment is on, whichever of its seven references is set. */
const assetOf = (f: FulfilmentsRow): string | null =>
    f.space ?? f.technicalSystem ?? f.application ?? f.host ?? f.equipment ?? f.dataStore ?? f.account;

/** Met on the asset: reviewed fulfilled, or found not to apply there. */
export const met = (status: FulfilmentStatus | null): boolean => status === 'Fulfilled' || status === 'NotApplicable';

export function audit(
    regime: string,
    rows: readonly RegisterRow[],
    carried: readonly AssetRisk[],
    fulfilments: readonly FulfilmentsRow[],
): Audit {
    const reviews = new Map<string, FulfilmentsRow>();
    for (const f of fulfilments.filter((x) => x.state === 'Active')) {
        const asset = assetOf(f);
        if (asset !== null) reviews.set(`${f.requirement} ${asset}`, f);
    }
    const under = rows.filter((r) => r.regimes.some((g) => g.id === regime));
    // every risk of the regime on each asset that carries it; a risk on a type or characteristic nothing carries, alone
    const pairs: { risk: RegisterRow; asset: AssetRisk['asset'] | null }[] = [];
    for (const risk of under) {
        const on = carried.filter((c) => c.risk.id === risk.id);
        if (on.length === 0) pairs.push({ risk, asset: null });
        for (const c of on) pairs.push({ risk, asset: c.asset });
    }
    const result: { reduced: AuditRow[]; accepted: AuditRow[]; open: AuditRow[] } = {
        reduced: [],
        accepted: [],
        open: [],
    };
    for (const { risk, asset } of pairs) {
        const requirements = risk.reducedBy.map((q): RequirementOnAsset => {
            const f = asset ? reviews.get(`${q.id} ${asset.id}`) : undefined;
            return { id: q.id, title: q.title, status: f?.status ?? null, reviewedOn: f?.reviewedOn ?? null };
        });
        const row = { risk, asset, requirements };
        const judged = risk.regimes.find((g) => g.id === regime);
        if (risk.treatment === 'Accept') result.accepted.push(row);
        else if (
            asset !== null &&
            judged?.residualAcceptable === true &&
            requirements.length > 0 &&
            requirements.every((q) => met(q.status))
        )
            result.reduced.push(row);
        else result.open.push(row);
    }
    return result;
}
