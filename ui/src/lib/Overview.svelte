<!--
  @component
  The start page: the organisation as described, its figures (business areas, value-creating processes, interested parties,
  requirements the management system addresses, open sites by kind, teams) and a short to-do list of what is missing: core
  areas without processes, parties without requirements,
  addressed requirements that apply nowhere, areas and sites a scope hasn't decided on, what is due (a policy to review),
  drafts to approve, teams no role leads. To-dos, never findings. Issues and people are taken out (D-24).
-->
<script lang="ts">
    import { getMessages } from '@clorat/tarol-design';
    import { query } from '@clorat/tarol-svelte';
    import type { Page } from '@clorat/tarol-client';
    import {
        type SystemNeedsRow,
        type TechnicalSystemsRow,
        type DevicesRow,
        type ApplicationsRow,
        type DataStoresRow,
        type HostsRow,
        type InterfacesRow,
        type NeedsRow,
        type SpaceTypeNeedsRow,
        type SpacesRow,
        requests,
        type BusinessAreasRow,
        type BusinessDomainsRow,
        type BusinessProcessesRow,
        type InterestedPartiesRow,
        type ManagementRolesRow,
        type ObjectivesRow,
        type PoliciesRow,
        type TarolFindingsRow,
        type RequirementsRow,
        type ScopesRow,
        type OrganisationDetails,
        type SiteCategoriesRow,
        type SitesRow,
        type TeamsRow,
    } from './api';
    import { partyContext } from './context';
    import { businessToDos } from './landscape';
    import { due, leadership } from './leadership';
    import { overview } from './overview';
    import { partsOfRetiredSystems, protectionNeeds } from './protection';
    import { interfacesToRetired } from './components';
    import { onRetiredHosts } from './hosts';
    import { undecided } from './scope';

    const t = getMessages();
    const organisation = query<OrganisationDetails>(() => requests.organisationDetails());
    const sites = query<Page<SitesRow>>(() => requests.sites({ limit: 200 }));
    const siteCategories = query<Page<SiteCategoriesRow>>(() => requests.siteCategories({ limit: 200 }));
    const teams = query<Page<TeamsRow>>(() => requests.teams({ limit: 200 }));
    const domains = query<Page<BusinessDomainsRow>>(() => requests.businessDomains({ limit: 200 }));
    const areas = query<Page<BusinessAreasRow>>(() => requests.businessAreas({ limit: 200 }));
    const processes = query<Page<BusinessProcessesRow>>(() => requests.businessProcesses({ limit: 200 }));
    const parties = query<Page<InterestedPartiesRow>>(() => requests.interestedParties({ limit: 200 }));
    const requirements = query<Page<RequirementsRow>>(() => requests.requirements({ limit: 200 }));
    // one page of each list (the server's limit is 200): enough for an organisation's areas, sites, teams and contacts
    const scopes = query<Page<ScopesRow>>(() => requests.scopes({ limit: 200 }));
    const policies = query<Page<PoliciesRow>>(() => requests.policies({ limit: 200 }));
    const roles = query<Page<ManagementRolesRow>>(() => requests.managementRoles({ limit: 200 }));
    const objectives = query<Page<ObjectivesRow>>(() => requests.objectives({ limit: 200 }));
    const dueRows = query<Page<TarolFindingsRow>>(() => requests.tarolFindings({ limit: 200 }));
    const spaces = query<Page<SpacesRow>>(() => requests.spaces({ limit: 200 }));
    const spaceNeeds = query<Page<NeedsRow>>(() => requests.needs({ limit: 200 }));
    const spaceTypeNeeds = query<Page<SpaceTypeNeedsRow>>(() => requests.spaceTypeNeeds({ limit: 200 }));
    const systems = query<Page<TechnicalSystemsRow>>(() => requests.technicalSystems({ limit: 200 }));
    const devices = query<Page<DevicesRow>>(() => requests.devices({ limit: 200 }));
    const applications = query<Page<ApplicationsRow>>(() => requests.applications({ limit: 200 }));
    const dataStores = query<Page<DataStoresRow>>(() => requests.dataStores({ limit: 200 }));
    const interfaces = query<Page<InterfacesRow>>(() => requests.interfaces({ limit: 200 }));
    const hosts = query<Page<HostsRow>>(() => requests.hosts({ limit: 200 }));
    const systemNeeds = query<Page<SystemNeedsRow>>(() => requests.systemNeeds({ limit: 200 }));
    const lists = [
        sites,
        siteCategories,
        teams,
        domains,
        areas,
        processes,
        parties,
        requirements,
        scopes,
        policies,
        roles,
        objectives,
        dueRows,
        spaces,
        spaceNeeds,
        spaceTypeNeeds,
        systems,
        devices,
        applications,
        dataStores,
        interfaces,
        hosts,
        systemNeeds,
    ];
    const ready = $derived(lists.every((l) => l.value !== undefined));
    const failed = $derived(lists.find((l) => l.violation)?.violation);
    const activeAreas = $derived((areas.value?.items ?? []).filter((a) => a.state === 'Active'));
    const activeProcesses = $derived((processes.value?.items ?? []).filter((p) => p.state === 'Active'));
    const valueCreating = $derived(activeProcesses.filter((p) => p.kind === 'ValueCreating').length);
    const b = $derived(businessToDos(domains.value?.items ?? [], processes.value?.items ?? []));
    const c = $derived(partyContext(parties.value?.items ?? [], requirements.value?.items ?? []));
    const activeScopes = $derived((scopes.value?.items ?? []).filter((x) => x.state === 'Active').length);
    const open = $derived(undecided(scopes.value?.items ?? [], areas.value?.items ?? [], sites.value?.items ?? []));
    const l = $derived(leadership(policies.value?.items ?? [], roles.value?.items ?? []));
    const dueNow = $derived(due(dueRows.value?.items ?? []));
    const o = $derived(
        overview(
            organisation.value ?? null,
            sites.value?.items ?? [],
            teams.value?.items ?? [],
            siteCategories.value?.items ?? [],
        ),
    );
    // D-21, D-23: a space or technical system nothing needs has no protection need
    const unneeded = $derived(
        protectionNeeds({
            spaces: spaces.value?.items ?? [],
            spaceNeeds: spaceNeeds.value?.items ?? [],
            spaceTypeNeeds: spaceTypeNeeds.value?.items ?? [],
            processes: processes.value?.items ?? [],
            systems: systems.value?.items ?? [],
            systemNeeds: systemNeeds.value?.items ?? [],
            hosts: hosts.value?.items ?? [],
            applications: applications.value?.items ?? [],
            dataStores: dataStores.value?.items ?? [],
        }).unneeded,
    );
    // D-26: a part still in use of a system no longer used
    const orphans = $derived(partsOfRetiredSystems(systems.value?.items ?? []));
    // D-27: an active interface that still connects a component no longer used
    const dangling = $derived(
        interfacesToRetired(
            interfaces.value?.items ?? [],
            devices.value?.items ?? [],
            applications.value?.items ?? [],
            dataStores.value?.items ?? [],
        ),
    );
    // D-28: a host, application or data store in use on a host no longer used
    const stranded = $derived(
        onRetiredHosts(hosts.value?.items ?? [], applications.value?.items ?? [], dataStores.value?.items ?? []),
    );
    const strandedPage = { host: 'hosts', application: 'applications', store: 'data-stores' } as const;
    const nothingToDo = $derived(
        unneeded.length === 0 &&
            orphans.length === 0 &&
            dangling.length === 0 &&
            stranded.length === 0 &&
            o.teamsWithoutLead.length === 0 &&
            b.domainsWithoutValueProcesses.length === 0 &&
            c.partiesWithoutRequirements.length === 0 &&
            c.requirementsWithoutPlace.length === 0 &&
            open.length === 0 &&
            dueNow.length === 0 &&
            l.drafts.length === 0,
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
                    <dt><a href="#/business-areas">{t('overview.areas')}</a></dt>
                    <dd>{activeAreas.length}</dd>
                </div>
                <div>
                    <dt><a href="#/processes">{t('overview.valueCreating')}</a></dt>
                    <dd>{valueCreating}</dd>
                </div>
                <div>
                    <dt><a href="#/interested-parties">{t('overview.parties')}</a></dt>
                    <dd>{c.parties}</dd>
                </div>
                <div>
                    <dt><a href="#/requirements">{t('overview.addressed')}</a></dt>
                    <dd>{c.addressed}</dd>
                </div>
                <div>
                    <dt><a href="#/scope-statements">{t('overview.scopes')}</a></dt>
                    <dd>{activeScopes}</dd>
                </div>
                <div>
                    <dt><a href="#/policies">{t('overview.policies')}</a></dt>
                    <dd>{l.inForce}</dd>
                </div>
                <div>
                    <dt><a href="#/roles">{t('overview.roles')}</a></dt>
                    <dd>{l.roles}</dd>
                </div>
                <div>
                    <dt><a href="#/objectives">{t('overview.objectives')}</a></dt>
                    <dd>{(objectives.value?.items ?? []).filter((x) => x.state === 'Open').length}</dd>
                </div>
                <div>
                    <dt><a href="#/sites">{t('overview.sites')}</a></dt>
                    <dd>{o.sites}</dd>
                </div>
                <div>
                    <dt><a href="#/teams">{t('overview.teams')}</a></dt>
                    <dd>{o.teams}</dd>
                </div>
            </dl>
        </section>
        <section aria-labelledby="areas">
            <h2 id="areas">{t('overview.processesByKind')}</h2>
            <p><a href="#/landscape">{t('overview.landscape')}</a></p>
            <ul class="kinds">
                {#each ['ValueCreating', 'Management', 'Supporting'] as const as kind (kind)}
                    <li>
                        {t(`enum.ProcessKind.${kind}`)}
                        <span class="count">{activeProcesses.filter((p) => p.kind === kind).length}</span>
                    </li>
                {/each}
            </ul>
        </section>
        <section aria-labelledby="sources">
            <h2 id="sources">{t('overview.requirementsBySource')}</h2>
            <ul class="kinds">
                {#each c.bySource as s (s.source)}
                    <li>{t(`enum.RequirementSource.${s.source}`)} <span class="count">{s.count}</span></li>
                {/each}
            </ul>
        </section>
        <section aria-labelledby="kinds">
            <h2 id="kinds">{t('overview.sitesByCategory')}</h2>
            <ul class="kinds">
                {#each o.sitesByCategory as c (c.id)}
                    <li>{c.name} <span class="count">{c.count}</span></li>
                {/each}
            </ul>
        </section>
        <section aria-labelledby="todo">
            <h2 id="todo">{t('overview.todo')}</h2>
            {#if nothingToDo}
                <p>{t('overview.todo.none')}</p>
            {:else}
                <ul aria-labelledby="todo">
                    {#each dueNow as item (`${item.code}/${item.id}`)}
                        <li><a href={item.href}>{t(`due.${item.code}`, item.values)}</a></li>
                    {/each}
                    {#each l.drafts as p (p.id)}
                        <li>
                            <a href="#/policies/{p.id}">
                                {t('overview.todo.approve', { policy: p.title, approver: p.approver ?? '' })}
                            </a>
                        </li>
                    {/each}
                    {#each b.domainsWithoutValueProcesses as d (d.id)}
                        <li>
                            <a href="#/business-domains/{d.id}">{t('overview.todo.processes', { domain: d.name })}</a>
                        </li>
                    {/each}
                    {#each open as u (`${u.scope.id}/${u.item.id}`)}
                        <li>
                            <a href="#/scopes/{u.scope.id}">
                                {t(`overview.todo.scope.${u.item.kind}`, { item: u.item.name, scope: u.scope.name })}
                            </a>
                        </li>
                    {/each}
                    {#each c.requirementsWithoutPlace as r (r.id)}
                        <li>
                            <a href="#/requirements/{r.id}">{t('overview.todo.place', { requirement: r.title })}</a>
                        </li>
                    {/each}
                    {#each c.partiesWithoutRequirements as p (p.id)}
                        <li>
                            <a href="#/interested-parties/{p.id}">
                                {t('overview.todo.requirements', { party: p.name })}
                            </a>
                        </li>
                    {/each}
                    {#each unneeded as u (u.id)}
                        <li>
                            <a href="#/{u.kind === 'space' ? 'spaces' : 'technical-systems'}/{u.id}">
                                {t(`overview.todo.need.${u.kind}`, { item: u.name })}
                            </a>
                        </li>
                    {/each}
                    {#each dangling as d (`${d.id}/${d.component}`)}
                        <li>
                            <a href="#/interfaces/{d.id}">
                                {t('overview.todo.dangling', { item: d.name, component: d.component })}
                            </a>
                        </li>
                    {/each}
                    {#each stranded as h (`${h.kind}/${h.id}/${h.host}`)}
                        <li>
                            <a href="#/{strandedPage[h.kind]}/{h.id}">
                                {t('overview.todo.stranded', { item: h.name, host: h.host })}
                            </a>
                        </li>
                    {/each}
                    {#each orphans as p (p.id)}
                        <li>
                            <a href="#/technical-systems/{p.id}">
                                {t('overview.todo.orphan', { item: p.name, whole: p.whole })}
                            </a>
                        </li>
                    {/each}
                    {#each o.teamsWithoutLead as team (team.id)}
                        <li><a href="#/teams/{team.id}">{t('overview.todo.lead', { team: team.name })}</a></li>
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
        flex-wrap: wrap;
        gap: var(--t-space-4);
        margin: 0;
    }
    .figures div {
        border: 1px solid var(--t-color-border);
        border-radius: var(--t-radius-2);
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
