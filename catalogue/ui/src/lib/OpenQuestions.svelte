<!--
  @component
  Open questions (D-52, ADR-006 E-12): what the landscape doesn't say yet, one named list per question with its count, each
  a link to its lines (the Open questions list filtered to it). "Help complete the landscape": no severity, no colours that
  mean bad, nothing reported (D-22, D-50); a question answered everywhere says so.
-->
<script lang="ts">
    import type { Translate } from '@clorat/tarol-design';
    import type { Snapshot } from './landscape';
    import type { ListDefinition } from './lists';
    import { questionCounts, questions, type QuestionRow } from './questions';
    import { initialState, writeState } from './url-state';

    interface Props {
        snapshot: Snapshot;
        t: Translate;
        /** The list the questions' links open, filtered to one question. */
        list: ListDefinition<QuestionRow>;
    }
    const { snapshot, t, list }: Props = $props();
    const counts = $derived(questionCounts(list.rows(snapshot)));
    const href = (q: string): string =>
        `${writeState(list, { ...initialState, chosen: { question: [q] } })}#/questions/list`;
</script>

<section aria-labelledby="questions-title">
    <h1 id="questions-title">{t('questions.title')}</h1>
    <p class="hint">{t('questions.hint')}</p>
    <ul class="questions">
        {#each questions as q (q)}
            <li>
                <a href={href(q)}>{t(`questions.${q}`)}</a>
                <span class="count">
                    {counts[q] > 0 ? t('questions.count', { count: String(counts[q]) }) : t('questions.none')}
                </span>
            </li>
        {/each}
    </ul>
    <p><a href="#/questions/list">{t('questions.all')}</a></p>
</section>

<style>
    h1 {
        font-size: var(--t-text-2xl);
        margin-block: 0 var(--t-space-2);
    }
    .hint {
        color: var(--t-color-fg-muted);
        margin-block: 0 var(--t-space-4);
    }
    .questions {
        list-style: none;
        margin: 0;
        padding: 0;
        display: grid;
        gap: var(--t-space-2);
        max-inline-size: 48rem;
    }
    .questions li {
        display: flex;
        justify-content: space-between;
        gap: var(--t-space-4);
        padding: var(--t-space-3);
        border: 1px solid var(--t-color-border);
        border-radius: var(--t-radius-md);
    }
    .count {
        color: var(--t-color-fg-muted);
        white-space: nowrap;
    }
</style>
