// The owners' to-do lists (D-50): the Due inbox (D-51) and the open questions (D-52), in a module of their own that their
// pages load when first opened, so the main chunk keeps under its 500 kB budget (vite.config.ts) as the map and the
// reports do. Their helpers are the same as the other lists' (lists.ts).
import type { Translate } from '@clorat/tarol-design';
import { commandLabel } from './commands';
import { dueIn, dueItems, horizons, horizonsOf, type DueItem } from './due';
import { list, needRank, noTeam, type ListDefinition } from './lists';
import { questionRows, questions as questionOrder, type QuestionRow } from './questions';

/** The Due inbox and the open questions, over the snapshot of `today`. */
export function todoLists(
    t: Translate,
    today: string,
): { readonly due: ListDefinition<DueItem>; readonly questions: ListDefinition<QuestionRow> } {
    const need = (n: string): string => t(`enum.ProtectionNeed.${n}`);
    const category = (k: string): string => t(`enum.DataCategory.${k}`);

    // the Due inbox (D-50, D-51): what comes due, by date, with what to do and whose it is; a to-do list, nothing is red
    const relative = (days: number): string => dueIn(t, days);
    const due: ListDefinition<DueItem> = {
        key: 'due',
        title: t('list.due'),
        rows: (s) => dueItems(s, today),
        sort: 'when',
        rowKey: (r) => r.id,
        columns: [
            {
                key: 'when',
                header: t('col.when'),
                text: (r) => `${r.when}${r.time ? ` ${r.time}` : ''} (${relative(r.days)})`,
                sortBy: (r) => `${r.when} ${r.what}`,
            },
            {
                key: 'what',
                header: t('col.what'),
                text: (r) => t(`due.kind.${r.kind}`, { what: r.what }),
                sortBy: (r) => r.what,
                href: (r) => r.href,
            },
            { key: 'action', header: t('col.toDo'), text: (r) => t(`due.action.${r.action}`) },
            { key: 'owners', header: t('col.team'), text: (r) => list(r.owners), wrap: true },
            { key: 'concerns', header: t('col.concerns'), text: (r) => list(r.concerns), wrap: true },
        ],
        filters: [
            {
                key: 'within',
                label: t('col.within'),
                values: horizonsOf,
                options: [...horizons.map(String), 'later'].map((value) => ({
                    value,
                    label: value === 'later' ? t('due.later') : t('due.withinDays', { n: value }),
                })),
            },
            {
                key: 'kind',
                label: t('col.kind'),
                values: (r) => [r.kind],
                textOf: (v) => t(`due.kindName.${v}`),
            },
            {
                key: 'team',
                label: t('col.team'),
                values: (r) => (r.owners.length > 0 ? [...r.owners] : [noTeam]),
                textOf: (v) => (v === noTeam ? t('team.none') : v),
            },
        ],
    };

    // open questions (D-52): what the landscape doesn't say yet, the most important first, with a fix in the row where one
    // command answers it; to-do lists, not findings (D-22, D-50)
    const questionDetail = (r: QuestionRow): string =>
        r.question === 'hostPlace'
            ? t(`questions.missing.${r.detail}`)
            : r.question === 'personalRetention'
              ? category(r.detail)
              : r.detail;
    const questions: ListDefinition<QuestionRow> = {
        key: 'questions',
        title: t('list.questions'),
        rows: (s) => questionRows(s, today),
        sort: 'question',
        rowKey: (r) => r.id,
        columns: [
            {
                key: 'question',
                header: t('col.question'),
                text: (r) => t(`questions.${r.question}`),
                sortBy: (r) => `${String(questionOrder.indexOf(r.question))} ${String(9 - needRank[r.need])} ${r.item}`,
            },
            {
                key: 'item',
                header: t('col.item'),
                text: (r) => r.item,
                sortBy: (r) => r.item,
                href: (r) => r.href,
                wrap: true,
            },
            { key: 'detail', header: t('col.detail'), text: questionDetail },
            {
                key: 'need',
                header: t('col.questionNeed'),
                text: (r) => need(r.need),
                sortBy: (r) => needRank[r.need],
                sortFirst: 'descending',
            },
            { key: 'systems', header: t('col.systems'), text: (r) => list(r.systems), wrap: true },
            { key: 'fix', header: t('col.answer'), text: (r) => (r.fix ? commandLabel(r.fix.command) : '') },
        ],
        filters: [
            {
                key: 'question',
                label: t('col.question'),
                values: (r) => [r.question],
                options: questionOrder.map((value) => ({ value, label: t(`questions.${value}`) })),
            },
            {
                key: 'need',
                label: t('col.questionNeed'),
                values: (r) => [r.need],
                options: (['VeryHigh', 'High', 'Normal'] as const).map((value) => ({ value, label: need(value) })),
            },
            { key: 'system', label: t('col.systems'), values: (r) => [...r.systems] },
        ],
        fix: {
            column: 'fix',
            of: (r) => (r.fix ? { fix: r.fix, label: commandLabel(r.fix.command), item: r.item } : undefined),
        },
    };

    return { due, questions };
}
