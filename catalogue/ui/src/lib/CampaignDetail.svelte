<!--
  @component
  One review campaign (ADR-006 E-11, D-56): its facts and the model's changes of it, the progress per owner team (who is
  late: waiting after the due day), its systems as a checklist with their answers, and what changed in those systems
  since it started (Tarol.Audit from the start day). A system is answered on its own page ("Still right", "Not mine"),
  where it can be fixed in place first.
-->
<script lang="ts">
    import { ChangeHistory, DetailLayout, ScreenActions } from '@clorat/tarol-components';
    import type { Translate } from '@clorat/tarol-design';
    import { changeHistory, query } from '@clorat/tarol-svelte';
    import { limits, requests, type ReviewCampaignDetails, type ReviewCampaignId } from './api';
    import type { Snapshot } from './landscape';
    import { campaignProgress } from './reviews';
    import { fieldEnums } from './tarol/messages';

    interface Props {
        id: string;
        snapshot: Snapshot;
        t: Translate;
    }
    const { id, snapshot, t }: Props = $props();

    const details = query<ReviewCampaignDetails>(() =>
        requests.reviewCampaignDetails({ reviewCampaign: id as ReviewCampaignId }),
    );
    const today = new Date().toISOString().slice(0, 10);
    const teams = $derived(new Map(snapshot.teams.map((x) => [x.id, x.name])));
    const progress = $derived(campaignProgress(snapshot, id, today));
    const systems = $derived(
        snapshot.systems.filter((x) => x.reviewCampaign === id).sort((a, b) => a.name.localeCompare(b.name, 'en')),
    );
    const total = $derived(progress.reduce((n, p) => n + p.systems, 0));
    const answered = $derived(progress.reduce((n, p) => n + p.confirmed + p.notMine, 0));

    // what changed in its systems since it started: the systems' history from the start day
    const started = $derived(details.value?.startedOn);
    const history = changeHistory(
        (q) => requests.tarolAudit({ ...q, from: started ? `${started}T00:00:00Z` : undefined }),
        () => (started ? systems.map((x) => x.id) : null),
        { limits: limits.tarolAudit },
    );
    const names = $derived(new Map(snapshot.systems.map((x) => [x.id, x.name])));
    const label = (target: string): string | undefined => names.get(target);
</script>

<p><a href="#/reviews">{t('review.back')}</a></p>
<DetailLayout query={details} title={(d: ReviewCampaignDetails) => d.name}>
    {#snippet meta(d: ReviewCampaignDetails)}
        <span class="state">{t(`state.ReviewCampaign.${d.state}`)}</span>
        <span class="sep">{t('review.due', { due: d.due })}</span>
        <span class="sep">{t('col.team')}: {teams.get(d.team) ?? ''}</span>
        <span class="sep">{t('review.startedOn', { date: d.startedOn })}</span>
    {/snippet}
    {#snippet actions()}
        <ScreenActions read="reviewCampaignDetails" {id} view={details} />
    {/snippet}
    {#snippet children(d: ReviewCampaignDetails)}
        <p>
            {t('review.scope', {
                environment: d.scopeEnvironment
                    ? t(`enum.EnvironmentKind.${d.scopeEnvironment}`)
                    : t('review.anyEnvironment'),
                team: d.scopeTeam ? (teams.get(d.scopeTeam) ?? '') : t('review.anyTeam'),
            })}
            {t('review.answered', { answered, total })}
        </p>

        <h2 id="progress">{t('review.progress')}</h2>
        <table class="progress" aria-labelledby="progress">
            <thead>
                <tr>
                    <th scope="col">{t('col.team')}</th>
                    <th scope="col" class="num">{t('col.systems')}</th>
                    <th scope="col" class="num">{t('enum.ReviewStatus.Pending')}</th>
                    <th scope="col" class="num">{t('enum.ReviewStatus.Confirmed')}</th>
                    <th scope="col" class="num">{t('enum.ReviewStatus.NotMine')}</th>
                    <th scope="col" class="num">{t('enum.ReviewStatus.Lapsed')}</th>
                    <th scope="col">{t('col.status')}</th>
                </tr>
            </thead>
            <tbody>
                {#each progress as p (p.team)}
                    <tr>
                        <th scope="row">{p.team || t('review.noTeam')}</th>
                        <td class="num">{p.systems}</td>
                        <td class="num">{p.waiting}</td>
                        <td class="num">{p.confirmed}</td>
                        <td class="num">{p.notMine}</td>
                        <td class="num">{p.notReviewed}</td>
                        <td>
                            {#if p.late}<span class="late">{t('review.late')}</span>
                            {:else if p.waiting === 0}{t('review.done')}{:else}{t('review.inTime')}{/if}
                        </td>
                    </tr>
                {/each}
            </tbody>
        </table>

        <h2 id="checklist">{t('review.systems')}</h2>
        <table class="progress" aria-labelledby="checklist">
            <thead>
                <tr>
                    <th scope="col">{t('col.name')}</th>
                    <th scope="col">{t('col.team')}</th>
                    <th scope="col">{t('col.reviewStatus')}</th>
                    <th scope="col">{t('review.answer')}</th>
                </tr>
            </thead>
            <tbody>
                {#each systems as x (x.id)}
                    <tr>
                        <th scope="row"><a href="#/systems/{x.id}">{x.name}</a></th>
                        <td>{x.team ? (teams.get(x.team) ?? '') : ''}</td>
                        <td class:late={x.reviewStatus === 'Pending' && d.state === 'Open' && d.due < today}>
                            {x.reviewStatus ? t(`enum.ReviewStatus.${x.reviewStatus}`) : ''}
                        </td>
                        <td>
                            {#if x.reviewStatus === 'Confirmed' && x.lastReviewedOn}{t('review.confirmedOn', {
                                    date: x.lastReviewedOn,
                                })}{:else if x.reviewStatus === 'NotMine'}{x.declineReason ?? ''}{/if}
                        </td>
                    </tr>
                {/each}
            </tbody>
        </table>

        <section aria-labelledby="changed">
            <h2 id="changed">{t('review.changed')}</h2>
            <ChangeHistory {history} {label} enums={fieldEnums} showTarget title={t('review.changed')} />
        </section>
    {/snippet}
</DetailLayout>

<style>
    h2 {
        font-size: var(--t-text-lg);
        margin-block: var(--t-space-4) var(--t-space-2);
    }
    .sep::before {
        content: '·';
        margin-inline: var(--t-space-2);
        color: var(--t-color-fg-muted);
    }
    .progress {
        border-collapse: collapse;
        inline-size: 100%;
    }
    .progress th,
    .progress td {
        text-align: start;
        padding: var(--t-space-1) var(--t-space-2);
        border-block-end: 1px solid var(--t-color-border);
    }
    .num {
        text-align: end;
        font-variant-numeric: tabular-nums;
    }
    .progress td.num,
    .progress th.num {
        text-align: end;
    }
    .late {
        color: var(--t-color-danger);
        font-weight: 600;
    }
</style>
