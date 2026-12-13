<!--
  @component
  The start page: the organisation as described, its figures (open sites by kind, teams, people) and a short to-do list of
  what step 1 can see is missing (a team without a lead or members). To-dos, never findings.
-->
<script lang="ts">
    import { getMessages } from '@clorat/tarol-design';
    import { query } from '@clorat/tarol-svelte';
    import type { Page } from '@clorat/tarol-client';
    import { requests, type OrganisationDetails, type PeopleRow, type SitesRow, type TeamsRow } from './api';
    import { overview } from './overview';

    const t = getMessages();
    const organisation = query<OrganisationDetails>(() => requests.organisationDetails());
    const sites = query<Page<SitesRow>>(() => requests.sites({ limit: 200 }));
    const teams = query<Page<TeamsRow>>(() => requests.teams({ limit: 200 }));
    const people = query<Page<PeopleRow>>(() => requests.people({ limit: 200 }));
    // one page of each list (the server's limit is 200): enough for an organisation's sites, teams and contacts
    const ready = $derived(sites.value !== undefined && teams.value !== undefined && people.value !== undefined);
    const failed = $derived(sites.violation ?? teams.violation ?? people.violation);
    const o = $derived(
        overview(
            organisation.value ?? null,
            sites.value?.items ?? [],
            teams.value?.items ?? [],
            people.value?.items ?? [],
        ),
    );
</script>

<article class="overview">
    <h1>{o.name ?? t('overview.title')}</h1>
    {#if o.description}
        <p class="description">{o.description}</p>
    {:else if organisation.value === undefined && !organisation.loading}
        <p>{t('overview.undescribed')} <a href="#/organisation">{t('overview.describe')}</a></p>
    {/if}

    {#if failed}
        <p role="alert">{t(failed.kind === 'invalid' ? 'error.generic' : failed.code)}</p>
    {:else if !ready}
        <p aria-busy="true">{t('app.loading')}</p>
    {:else}
        <section aria-labelledby="figures">
            <h2 id="figures">{t('overview.figures')}</h2>
            <dl class="figures">
                <div>
                    <dt><a href="#/sites">{t('overview.sites')}</a></dt>
                    <dd>{o.sites}</dd>
                </div>
                <div>
                    <dt><a href="#/teams">{t('overview.teams')}</a></dt>
                    <dd>{o.teams}</dd>
                </div>
                <div>
                    <dt><a href="#/people">{t('overview.people')}</a></dt>
                    <dd>{o.people}</dd>
                </div>
            </dl>
        </section>
        <section aria-labelledby="kinds">
            <h2 id="kinds">{t('overview.sitesByKind')}</h2>
            <ul class="kinds">
                {#each o.sitesByKind as k (k.kind)}
                    <li>{t(`enum.SiteKind.${k.kind}`)} <span class="count">{k.count}</span></li>
                {/each}
            </ul>
        </section>
        <section aria-labelledby="todo">
            <h2 id="todo">{t('overview.todo')}</h2>
            {#if o.teamsWithoutLead.length === 0 && o.teamsWithoutMembers.length === 0}
                <p>{t('overview.todo.none')}</p>
            {:else}
                <ul aria-labelledby="todo">
                    {#each o.teamsWithoutLead as team (team.id)}
                        <li><a href="#/teams/{team.id}">{t('overview.todo.lead', { team: team.name })}</a></li>
                    {/each}
                    {#each o.teamsWithoutMembers as team (team.id)}
                        <li><a href="#/teams/{team.id}">{t('overview.todo.members', { team: team.name })}</a></li>
                    {/each}
                </ul>
            {/if}
        </section>
    {/if}
</article>

<style>
    .overview {
        max-width: 60rem;
    }
    .description {
        max-width: 48rem;
        color: var(--t-color-fg-muted);
    }
    .figures {
        display: flex;
        gap: var(--t-space-4);
        margin: 0;
    }
    .figures div {
        border: 1px solid var(--t-color-border);
        border-radius: var(--t-radius-md, 6px);
        padding: var(--t-space-3) var(--t-space-4);
        min-width: 8rem;
    }
    .figures dd {
        margin: 0;
        font-size: var(--t-text-xl);
        font-weight: 600;
    }
    .kinds {
        display: flex;
        flex-wrap: wrap;
        gap: var(--t-space-2);
        list-style: none;
        padding: 0;
    }
    .kinds li {
        border: 1px solid var(--t-color-border);
        border-radius: 999px;
        padding: 0 var(--t-space-3);
    }
    .count {
        font-weight: 600;
    }
</style>
