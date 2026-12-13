<!--
  The reports (E-13, D-74): each a clean page to print or attach. A review campaign's result is one report per campaign.
-->
<script lang="ts">
    import type { Translate } from '@clorat/tarol-design';
    import type { Snapshot } from './landscape';

    interface Props {
        snapshot: Snapshot;
        t: Translate;
    }
    const { snapshot, t }: Props = $props();

    const landscape = $derived([
        { href: '#/reports/protection', title: t('report.protection.title'), lead: t('report.protection.lead') },
        { href: '#/reports/continuity', title: t('report.continuity.title'), lead: t('report.continuity.lead') },
        { href: '#/reports/roadmap', title: t('report.roadmap.title'), lead: t('report.roadmap.short') },
        { href: '#/reports/questions', title: t('report.questions.title'), lead: t('report.questions.lead') },
    ]);
    const campaigns = $derived(
        [...snapshot.reviewCampaigns].sort(
            (a, b) => b.startedOn.localeCompare(a.startedOn) || a.name.localeCompare(b.name, 'en'),
        ),
    );
</script>

<section class="reports" aria-labelledby="reports-title">
    <h1 id="reports-title">{t('report.title')}</h1>
    <p class="lead">{t('report.lead')}</p>
    <h2>{t('report.landscape')}</h2>
    <ul>
        {#each landscape as r (r.href)}
            <li><a href={r.href}>{r.title}</a><span>{r.lead}</span></li>
        {/each}
    </ul>
    <p class="lead">{t('report.sheet.index')}</p>
    <h2>{t('report.campaigns')}</h2>
    {#if campaigns.length === 0}
        <p class="lead">{t('report.noCampaigns')}</p>
    {:else}
        <ul>
            {#each campaigns as c (c.id)}
                <li>
                    <a href="#/reports/review/{c.id}">{t('report.review.title', { name: c.name })}</a>
                    <span>{t('report.review.line', { due: c.due, state: t(`state.ReviewCampaign.${c.state}`) })}</span>
                </li>
            {/each}
        </ul>
    {/if}
</section>

<style>
    .reports {
        display: grid;
        gap: var(--t-space-3);
        padding: var(--t-space-4);
        max-width: 60rem;
    }
    h1 {
        margin: 0;
        font-size: 1.25rem;
    }
    h2 {
        margin: var(--t-space-2) 0 0;
        font-size: 1.05rem;
    }
    .lead {
        margin: 0;
        color: var(--t-color-fg-muted);
    }
    ul {
        display: grid;
        gap: var(--t-space-2);
        margin: 0;
        padding: 0;
        list-style: none;
    }
    li {
        display: grid;
        gap: 0.125rem;
    }
    li span {
        color: var(--t-color-fg-muted);
        font-size: 0.875rem;
    }
</style>
