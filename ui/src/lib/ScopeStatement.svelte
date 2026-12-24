<!--
  @component
  A scope's printable statement (D-12, ISO/IEC 27001 4.3): the statement text, the business areas (with their processes) and
  sites in scope, what is left out and why, what is still undecided, the interfaces and dependencies, and the requirements
  the scope takes in, by source (also through its spaces and technical systems, D-22); the regimes its processes fall under are named at the top and listed with those processes (D-17). Changes happen on the scope's page; this one only reads.
-->
<script lang="ts">
    import { getMessages } from '@clorat/tarol-design';
    import { all, query } from '@clorat/tarol-svelte';
    import { asId } from '@clorat/tarol-client';
    import {
        requests,
        type BusinessAreasRow,
        type BusinessProcessesRow,
        type RegimesRow,
        type RequirementSource,
        type RequirementsRow,
        type ScopeDetails,
        type SitesRow,
        type SpacesRow,
        type SystemNeedsRow,
        type TeamsRow,
        type TechnicalSystemsRow,
    } from './api';
    import Incomplete from './Incomplete.svelte';
    import { statement } from './scope';

    const { id }: { id: string } = $props();
    const t = getMessages();
    const scope = query<ScopeDetails>(() => requests.scopeDetails({ scope: asId<'Scope'>(id) }));
    const areas = all<BusinessAreasRow>(() => requests.businessAreas());
    const processes = all<BusinessProcessesRow>(() => requests.businessProcesses());
    const sites = all<SitesRow>(() => requests.sites());
    const requirements = all<RequirementsRow>(() => requests.requirements());
    const teams = all<TeamsRow>(() => requests.teams());
    const regimes = all<RegimesRow>(() => requests.regimes());
    // the assets a requirement can reach the scope through (D-22)
    const spaces = all<SpacesRow>(() => requests.spaces());
    const systems = all<TechnicalSystemsRow>(() => requests.technicalSystems());
    const systemNeeds = all<SystemNeedsRow>(() => requests.systemNeeds());
    const lists = [areas, processes, sites, requirements, teams, regimes, spaces, systems, systemNeeds];
    const failed = $derived(scope.violation ?? lists.find((l) => l.violation)?.violation);
    const ready = $derived(scope.value !== undefined && lists.every((l) => l.ready));
    const s = $derived(
        scope.value
            ? statement(scope.value, areas.items, processes.items, sites.items, requirements.items, regimes.items, {
                  spaces: spaces.items,
                  systems: systems.items,
                  systemNeeds: systemNeeds.items,
              })
            : undefined,
    );
    const owner = $derived(teams.items.find((x) => x.id === scope.value?.owner)?.name ?? '');
    const today = new Date().toLocaleDateString('en-CA');
    const sources: readonly RequirementSource[] = ['Standard', 'Law', 'Contract', 'Other'];
</script>

<article class="statement">
    <Incomplete {lists} />
    {#if failed}
        <p role="alert">{t(failed.kind === 'invalid' ? 'error.generic' : failed.code)}</p>
    {:else if !ready || !scope.value || !s}
        <p aria-busy="true">{t('statement.loading')}</p>
    {:else}
        <p class="no-print">
            <a href="#/scopes/{id}">{t('statement.back')}</a> · <a href="#/scope-statements">{t('statement.all')}</a>
        </p>
        <h1>{t('statement.title', { scope: scope.value.name })}</h1>
        <dl class="facts">
            <div>
                <dt>{t('statement.regimes')}</dt>
                <dd>{s.regimes.map((r) => r.name).join(', ') || t('statement.none')}</dd>
            </div>
            <div>
                <dt>{t('statement.owner')}</dt>
                <dd>{owner}</dd>
            </div>
            <div>
                <dt>{t('statement.state')}</dt>
                <dd>{t(`state.Scope.${scope.value.state}`)}</dd>
            </div>
            <div>
                <dt>{t('statement.asOf')}</dt>
                <dd>{today}</dd>
            </div>
        </dl>
        {#if scope.value.statement}
            <p class="text">{scope.value.statement}</p>
        {/if}
        <button
            type="button"
            class="print no-print"
            onclick={() => {
                print();
            }}
        >
            {t('statement.print')}
        </button>

        <section aria-labelledby="in">
            <h2 id="in">{t('statement.in')}</h2>
            {#if s.areasIn.length === 0 && s.sitesIn.length === 0}
                <p>{t('statement.none')}</p>
            {:else}
                <h3>{t('statement.areas')}</h3>
                <ul>
                    {#each s.areasIn as a (a.id)}
                        <li>
                            <strong>{a.name}</strong>{#if a.processes.length > 0}:
                                {a.processes.join(', ')}{/if}
                        </li>
                    {/each}
                </ul>
                <h3>{t('statement.sites')}</h3>
                <p>{s.sitesIn.map((x) => x.name).join(', ') || t('statement.none')}</p>
            {/if}
        </section>

        <section aria-labelledby="regimes">
            <h2 id="regimes">{t('statement.regimesUnder')}</h2>
            {#if s.regimes.length === 0}
                <p>{t('statement.none')}</p>
            {:else}
                <ul>
                    {#each s.regimes as r (r.id)}
                        <li>
                            <a href="#/regimes/{r.id}">{r.name}</a>
                            <span class="muted">{r.kind ? `(${t(`enum.RegimeKind.${r.kind}`)})` : ''}</span>:
                            {r.processes.join(', ')}
                        </li>
                    {/each}
                </ul>
            {/if}
        </section>

        <section aria-labelledby="out">
            <h2 id="out">{t('statement.out')}</h2>
            {#if s.areasOut.length === 0 && s.sitesOut.length === 0}
                <p>{t('statement.none')}</p>
            {:else}
                <table>
                    <thead>
                        <tr><th scope="col">{t('statement.what')}</th><th scope="col">{t('statement.reason')}</th></tr>
                    </thead>
                    <tbody>
                        {#each s.areasOut as a (a.id)}
                            <tr><td>{a.name}</td><td>{a.reason}</td></tr>
                        {/each}
                        {#each s.sitesOut as x (x.id)}
                            <tr><td>{x.name}</td><td>{x.reason}</td></tr>
                        {/each}
                    </tbody>
                </table>
            {/if}
        </section>

        {#if s.undecided.length > 0}
            <section aria-labelledby="undecided" class="undecided">
                <h2 id="undecided">{t('statement.undecided')}</h2>
                <p>{s.undecided.map((x) => x.name).join(', ')}</p>
            </section>
        {/if}

        <section aria-labelledby="interfaces">
            <h2 id="interfaces">{t('statement.interfaces')}</h2>
            {#if s.interfaces.length === 0}
                <p>{t('statement.none')}</p>
            {:else}
                <table>
                    <thead>
                        <tr>
                            <th scope="col">{t('statement.with')}</th>
                            <th scope="col">{t('statement.kind')}</th>
                            <th scope="col">{t('statement.description')}</th>
                        </tr>
                    </thead>
                    <tbody>
                        {#each s.interfaces as x (x.counterpart)}
                            <tr>
                                <td>{x.counterpart}</td><td>{t(`enum.InterfaceKind.${x.kind}`)}</td><td>
                                    {x.description ?? ''}
                                </td>
                            </tr>
                        {/each}
                    </tbody>
                </table>
            {/if}
        </section>

        <section aria-labelledby="requirements">
            <h2 id="requirements">{t('statement.requirements')}</h2>
            {#if s.requirements.length === 0}
                <p>{t('statement.none')}</p>
            {:else}
                {#each sources.filter((x) => s.requirements.some((r) => r.source === x)) as source (source)}
                    <h3>{t(`enum.RequirementSource.${source}`)}</h3>
                    <ul>
                        {#each s.requirements.filter((r) => r.source === source) as r (r.id)}
                            <li>
                                <a href="#/requirements/{r.id}">{r.title}</a>
                                <span class="muted">({[r.party, r.reference].filter((v) => v).join(', ')})</span>
                            </li>
                        {/each}
                    </ul>
                {/each}
            {/if}
        </section>
    {/if}
</article>

<style>
    .statement {
        max-width: 56rem;
    }
    .facts {
        display: flex;
        flex-wrap: wrap;
        gap: var(--t-space-4);
        margin: 0;
    }
    .facts dt {
        color: var(--t-color-fg-muted);
        font-size: var(--t-text-sm);
    }
    .facts dd {
        margin: 0;
    }
    .text {
        max-width: 48rem;
    }
    .print {
        font: inherit;
        padding: var(--t-space-1) var(--t-space-3);
        border: 1px solid var(--t-color-border-strong);
        border-radius: var(--t-radius-2);
        background: var(--t-color-bg);
        color: var(--t-color-fg);
        cursor: pointer;
    }
    table {
        border-collapse: collapse;
        width: 100%;
    }
    th,
    td {
        text-align: left;
        vertical-align: top;
        padding: var(--t-space-1) var(--t-space-2);
        border-bottom: 1px solid var(--t-color-border);
    }
    .muted {
        color: var(--t-color-fg-muted);
    }
    .undecided {
        border-left: 3px solid var(--t-color-warning);
        padding-left: var(--t-space-3);
    }
    @media print {
        .no-print {
            display: none;
        }
    }
</style>
