import { describe, expect, it } from 'vitest';
import type { ClausesRow, RequirementsRow } from './api';
import { soa } from './soa';

const clause = (id: string, code: string, over: Partial<ClausesRow> = {}): ClausesRow => ({
    id,
    code,
    title: `Clause ${code}`,
    regime: 'gdp',
    group: null,
    applicability: null,
    justification: null,
    state: 'InForce',
    regimesClausesWhere: true,
    ...over,
});
const requirement = (id: string, clauses: string[], over: Partial<RequirementsRow> = {}): RequirementsRow =>
    ({ id, title: `Requirement ${id}`, clauses, state: 'InForce', ...over }) as RequirementsRow;

describe('the statement of applicability', () => {
    const clauses = [
        clause('c10', 'Chapter 10', { applicability: 'NotApplicable', justification: 'No brokering.' }),
        clause('c9', 'Chapter 9'),
        clause('c3', 'Chapter 3'),
        clause('old', 'Chapter 11', { state: 'Withdrawn' }),
        clause('iso', '4.1', { regime: 'iso' }),
    ];

    it('lists the regime’s clauses in force by code, with what covers each', () => {
        const result = soa('gdp', clauses, [requirement('cold', ['c9']), requirement('vans', ['c9', 'c3'])]);
        expect(result.rows.map((r) => r.clause.code)).toEqual(['Chapter 3', 'Chapter 9', 'Chapter 10']);
        expect(result.rows[1]?.coveredBy.map((q) => q.id)).toEqual(['cold', 'vans']);
    });

    it('counts only applicable clauses as covered or not', () => {
        const result = soa('gdp', clauses, [requirement('cold', ['c9', 'c10'])]);
        expect(result).toMatchObject({ applicable: 2, excluded: 1, covered: 1, uncovered: 1 });
        expect(result.rows.find((r) => r.clause.id === 'c10')?.applies).toBe(false);
    });

    it('does not count a withdrawn requirement', () => {
        const result = soa('gdp', clauses, [requirement('cold', ['c9'], { state: 'Withdrawn' })]);
        expect(result.covered).toBe(0);
        expect(result.rows.find((r) => r.clause.id === 'c9')?.coveredBy).toEqual([]);
    });
});
