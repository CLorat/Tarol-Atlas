<!--
  @component
  The roadmap as a timeline (ADR-006 E-7): quarters across, each with its changes in date order. It shows the rows the
  Roadmap list below shows (its filters, search and tab), so both read the same: the current quarter and the seven after
  it, empty ones included so a gap reads as a gap, with what lies before in "Earlier" (overdue or done) and after in
  "Later". An overdue change says so in words and is marked; the current quarter is marked. The catalogue's own drawing, as the map (ADR-005 O-7):
  tarol-components has no timeline (Tarol-Svelte suggestion 33).
-->
<script lang="ts">
    import type { Translate } from '@clorat/tarol-design';
    import { quarterOf, quartersBetween, type RoadmapRow } from './roadmap';

    interface Props {
        rows: readonly RoadmapRow[];
        today: string;
        t: Translate;
    }

    const { rows, today, t }: Props = $props();
    const now = $derived(quarterOf(today));
    // the current quarter and the seven after it, empty ones included; what lies before is one column ("Earlier": overdue
    // or done), what lies after another ("Later")
    const columns = $derived.by(() => {
        const ahead = quartersBetween(now, `${String(Number(now.slice(0, 4)) + 2)} Q4`).slice(0, 8);
        const byDate = [...rows].sort((a, b) => a.date.localeCompare(b.date));
        const last = ahead[ahead.length - 1] ?? now;
        const earlier = byDate.filter((r) => r.quarter < now);
        const later = byDate.filter((r) => r.quarter > last);
        return [
            ...(earlier.length > 0 ? [{ key: 'earlier', label: t('roadmap.earlier'), rows: earlier, year: true }] : []),
            ...ahead.map((q) => ({ key: q, label: q, rows: byDate.filter((r) => r.quarter === q), year: false })),
            ...(later.length > 0 ? [{ key: 'later', label: t('roadmap.later'), rows: later, year: true }] : []),
        ];
    });
</script>

<section class="timeline" aria-label={t('roadmap.timeline')}>
    {#if rows.length === 0}
        <p class="empty">{t('roadmap.nothing')}</p>
    {:else}
        <ol class="quarters">
            {#each columns as c (c.key)}
                <li class="quarter" class:now={c.key === now} aria-current={c.key === now ? 'date' : undefined}>
                    <h3>
                        {c.label}{#if c.key === now}<span class="now-label">{t('roadmap.thisQuarter')}</span>{/if}
                    </h3>
                    {#if c.rows.length === 0}
                        <p class="none">—</p>
                    {:else}
                        <ul>
                            {#each c.rows as r (r.id)}
                                <li class="change status-{r.status}">
                                    <span class="when">{c.year ? r.date : r.date.slice(5)}</span>
                                    <span class="what">{t(`roadmap.kind.${r.kind}`)}</span>
                                    <a href={r.href}>{r.subject}</a>
                                    {#if r.status !== 'planned'}
                                        <span class="status">{t(`roadmap.status.${r.status}`)}</span>
                                    {/if}
                                </li>
                            {/each}
                        </ul>
                    {/if}
                </li>
            {/each}
        </ol>
    {/if}
</section>

<style>
    .timeline {
        margin-block-end: var(--t-space-4);
    }
    .quarters {
        display: flex;
        align-items: flex-start;
        gap: var(--t-space-2);
        overflow-x: auto;
        padding: 0 0 var(--t-space-2);
        margin: 0;
        list-style: none;
    }
    .quarter {
        flex: 0 0 13rem;
        border: 1px solid var(--t-color-border);
        border-radius: var(--t-radius-2);
        padding: var(--t-space-2);
        background: var(--t-color-bg);
    }
    .quarter.now {
        border-color: var(--t-color-accent);
        box-shadow: inset 0 3px 0 var(--t-color-accent);
    }
    h3 {
        margin: 0 0 var(--t-space-2);
        font-size: 0.875rem;
        display: flex;
        justify-content: space-between;
        gap: var(--t-space-2);
    }
    .now-label {
        font-weight: normal;
        color: var(--t-color-accent);
    }
    ul {
        list-style: none;
        margin: 0;
        padding: 0;
        display: grid;
        gap: var(--t-space-1);
    }
    .change {
        display: flex;
        flex-wrap: wrap;
        gap: 0 var(--t-space-2);
        padding: var(--t-space-1) var(--t-space-2);
        border-inline-start: 3px solid var(--t-color-border-strong);
        font-size: 0.875rem;
    }
    .status-overdue {
        border-inline-start-color: var(--t-color-danger);
    }
    .status-done {
        color: var(--t-color-fg-muted);
    }
    .when {
        font-variant-numeric: tabular-nums;
        color: var(--t-color-fg-muted);
    }
    .what {
        color: var(--t-color-fg-muted);
    }
    .status {
        font-weight: 600;
    }
    .status-overdue .status {
        color: var(--t-color-danger);
    }
    .none,
    .empty {
        color: var(--t-color-fg-muted);
        margin: 0;
    }
</style>
