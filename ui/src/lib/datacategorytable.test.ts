import { describe, expect, it } from 'vitest';
import { spec, type Names } from './datacategorytable';
import { pasteRows, plan, type Values } from './table/engine';

const names: Names = {
    subjects: [
        { id: 'Employees', name: 'Employees' },
        { id: 'Drivers', name: 'Drivers' },
    ],
    yes: 'Yes',
    no: 'No',
};
const base: Values = { ...spec.blank, name: 'Tours', description: 'Planned tours.' };

describe('the commands a changed data category cell sends', () => {
    it('classifies personal data, special category and data subjects together by Classify', () => {
        expect(plan(spec, base, { personal: true, subjects: ['Drivers'] }).map((p) => [p.request, p.body])).toEqual([
            ['classifyDataCategory', { personal: true, special: false, subjects: ['Drivers'] }],
        ]);
    });

    it('renames by Rename alone', () => {
        expect(plan(spec, base, { name: 'Tours and orders' }).map((p) => p.request)).toEqual(['renameDataCategory']);
    });
});

describe('a new data category', () => {
    it('needs a name, and is defined with its classification in one command', () => {
        expect(spec.missing(spec.blank)).toEqual(['name']);
        const values: Values = {
            ...spec.blank,
            name: 'Health data',
            personal: true,
            special: true,
            subjects: ['Employees'],
        };
        expect(spec.create.body(values)).toEqual({
            name: 'Health data',
            description: null,
            personal: true,
            special: true,
            subjects: ['Employees'],
        });
        const created = { ...spec.blank, ...Object.fromEntries(spec.create.columns.map((c) => [c, values[c]])) };
        expect(plan(spec, created, values)).toEqual([]);
    });

    it('is pasted with Yes/No (or ja, x, 1) and subjects separated by ;', () => {
        const [row, other] = pasteRows(
            spec,
            [
                ['Health data', 'Yes', 'x', 'Employees; Drivers'],
                ['Weights', 'no', 'maybe', ''],
            ],
            'name',
            names,
        );
        expect(row?.draft).toEqual({
            name: 'Health data',
            personal: true,
            special: true,
            subjects: ['Employees', 'Drivers'],
        });
        expect(other?.draft).toEqual({ name: 'Weights', personal: false, subjects: [] });
        expect(other?.errors).toEqual({ special: 'table.yesNo' });
    });
});
