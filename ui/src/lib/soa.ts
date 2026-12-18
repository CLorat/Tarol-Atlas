// The statement of applicability per regime (D-87): every clause in force with whether it applies (and why not), and the
// requirements in force that cover it. Coverage counts only applicable clauses. Pure, so it is tested without a server; the
// model counts a clause's covering requirements, but not a regime's covered clauses.
import type { ClausesRow, RequirementsRow } from './api';

export interface SoaRow {
    readonly clause: ClausesRow;
    readonly applies: boolean;
    readonly coveredBy: readonly { readonly id: string; readonly title: string }[];
}

export interface Soa {
    readonly rows: readonly SoaRow[];
    readonly applicable: number;
    readonly excluded: number;
    readonly covered: number;
    readonly uncovered: number;
}

const byCode = (a: ClausesRow, b: ClausesRow): number =>
    a.code.localeCompare(b.code, undefined, { numeric: true, sensitivity: 'base' });

export function soa(regime: string, clauses: readonly ClausesRow[], requirements: readonly RequirementsRow[]): Soa {
    const inForce = requirements.filter((q) => q.state === 'InForce');
    const rows = clauses
        .filter((c) => c.regime === regime && c.state === 'InForce')
        .sort(byCode)
        .map((clause): SoaRow => ({
            clause,
            applies: clause.applicability !== 'NotApplicable',
            coveredBy: inForce
                .filter((q) => q.clauses.includes(clause.id))
                .map((q) => ({ id: q.id, title: q.title }))
                .sort((a, b) => a.title.localeCompare(b.title)),
        }));
    const applicable = rows.filter((r) => r.applies);
    const covered = applicable.filter((r) => r.coveredBy.length > 0).length;
    return {
        rows,
        applicable: applicable.length,
        excluded: rows.length - applicable.length,
        covered,
        uncovered: applicable.length - covered,
    };
}
