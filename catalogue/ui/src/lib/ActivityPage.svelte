<!--
  Activity (E-14, D-58): who changed what in the landscape, newest first, from the audit history. Filters by person, team,
  kind of object, system and period; "Download CSV" exports the changes shown.
-->
<script lang="ts">
    import { DateField, Select, type Translate } from '@clorat/tarol-design';
    import type { Change } from '@clorat/tarol-svelte';
    import {
        activityTargets,
        actorOptions,
        kindLabel,
        landscapeNames,
        noFilters,
        streamTypes,
        teamLogins,
        type ActivityFilters,
    } from './activity';
    import ActivityFeed from './ActivityFeed.svelte';
    import type { Snapshot } from './landscape';

    interface Props {
        snapshot: Snapshot;
        t: Translate;
    }
    const { snapshot, t }: Props = $props();

    let actor = $state<string | null>(null);
    let team = $state<string | null>(null);
    let kind = $state<string | null>(null);
    let system = $state<string | null>(null);
    let from = $state<string | null>(null);
    let to = $state<string | null>(null);
    let seen = $state.raw<readonly Change[]>([]);

    const filters: ActivityFilters = $derived({
        ...noFilters,
        actor: actor ?? '',
        team: team ?? '',
        kind: kind ?? '',
        system: system ?? '',
        from: from ?? '',
        to: to ?? '',
    });
    const names = $derived(landscapeNames(snapshot));
    const targets = $derived(activityTargets(snapshot, filters.system));
    const logins = $derived(teamLogins(snapshot, filters.team));
    const actors = $derived(actorOptions(snapshot, seen));
    const teams = $derived(
        [...snapshot.teams]
            .sort((a, b) => a.name.localeCompare(b.name, 'en'))
            .map((x) => ({ value: x.id, label: x.name })),
    );
    const kinds = streamTypes.map((k) => ({ value: k, label: kindLabel(t, k) }));
    const systems = $derived(
        [...snapshot.systems]
            .sort((a, b) => a.name.localeCompare(b.name, 'en'))
            .map((x) => ({ value: x.id, label: x.name })),
    );
    // the person menu keeps the actors it has seen, also once a filter narrows the feed
    function remember(changes: readonly Change[]): void {
        const known = new Set(seen.map((c) => c.actor.id));
        const fresh = changes.filter((c) => !known.has(c.actor.id));
        if (fresh.length > 0)
            seen = [...seen, ...fresh.filter((c, i, all) => all.findIndex((x) => x.actor.id === c.actor.id) === i)];
    }
</script>

<section class="activity" aria-labelledby="activity-title">
    <h1 id="activity-title">{t('activity.title')}</h1>
    <p class="lead">{t('activity.lead')}</p>
    <div class="filters" role="group" aria-label={t('activity.filters')}>
        <Select label={t('activity.person')} options={actors} bind:value={actor} anyLabel={t('list.all')} />
        <Select label={t('activity.team')} options={teams} bind:value={team} anyLabel={t('list.all')} />
        <Select label={t('activity.kind')} options={kinds} bind:value={kind} anyLabel={t('list.all')} />
        <Select label={t('activity.system')} options={systems} bind:value={system} anyLabel={t('list.all')} />
        <DateField label={t('activity.from')} bind:value={from} max={to ?? undefined} />
        <DateField label={t('activity.to')} bind:value={to} min={from ?? undefined} />
    </div>
    {#key JSON.stringify([filters, targets])}
        <ActivityFeed {filters} {targets} {logins} {names} {t} onseen={remember} />
    {/key}
</section>

<style>
    .activity {
        display: grid;
        gap: var(--t-space-3);
        padding: var(--t-space-4);
    }
    h1 {
        margin: 0;
        font-size: 1.25rem;
    }
    .lead {
        margin: 0;
        color: var(--t-color-fg-muted);
    }
    .filters {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr));
        gap: var(--t-space-3);
        align-items: end;
    }
</style>
