<!--
  @component
  The start page: the organisation as described, its figures (the model's OverviewScreen, counted by the backend over every
  row, D-35: business areas, processes, interested parties, requirements, scopes, policies, roles, objectives, open sites by
  category, teams) and a short to-do list: what is due (a policy to
  review), drafts to approve, what the server says is to do (D-31: parties without requirements, requirements that apply
  nowhere, parts of retired systems, interfaces to retired components, hosts on retired hosts, teams no role leads), and
  what only the app can tell yet (domains without value-creating processes, areas and sites a scope hasn't decided on,
  spaces and systems nothing needs, applications and data stores on retired hosts). To-dos, never findings. Issues and
  people are taken out (D-24).
-->
<script lang="ts">
    import { Figures } from '@clorat/tarol-components';
    import { getMessages } from '@clorat/tarol-design';
    import { query } from '@clorat/tarol-svelte';
    import type { Page } from '@clorat/tarol-client';
    import {
        type SystemNeedsRow,
        type TechnicalSystemsRow,
        type ApplicationsRow,
        type DataStoresRow,
        type HostsRow,
        type HostDependenciesRow,
        type EquipmentListRow,
        type InterfacesRow,
        type NetworkZonesRow,
        type RuleCoverageRow,
        type SegmentDevicesRow,
        type SegmentHostsRow,
        type SegmentsRow,
        type SegmentRoutingRow,
        type WanLinksRow,
        type NeedsRow,
        type SpaceTypeNeedsRow,
        type SpaceTypeProtectionRow,
        type SpacesRow,
        requests,
        type BusinessAreasRow,
        type BusinessDomainsRow,
        type BusinessProcessesRow,
        type PoliciesRow,
        type TarolFindingsRow,
        type ScopesRow,
        type OrganisationDetails,
        type SitesRow,
    } from './api';
    import { businessToDos } from './landscape';
    import { drafts, due, toDos } from './leadership';
    import { protectionNeeds } from './protection';
    import { onRetiredHosts, singleHomed } from './hosts';
    import { coverage, networkPlan, outside } from './netplan';
    import { singlePoints } from './spof';
    import { undecided } from './scope';
    import { app } from './tarol/screens';

    const t = getMessages();
    const organisation = query<OrganisationDetails>(() => requests.organisationDetails());
    // the figures: the backend's counts, without rows (D-35)
    const figures = app.screens.find((s) => s.name === 'OverviewScreen')?.figures ?? [];
    // the to-dos the app still computes read one page of each list (the server's limit is 200, upstream suggestion 53)
    const sites = query<Page<SitesRow>>(() => requests.sites({ limit: 200 }));
    const domains = query<Page<BusinessDomainsRow>>(() => requests.businessDomains({ limit: 200 }));
    const areas = query<Page<BusinessAreasRow>>(() => requests.businessAreas({ limit: 200 }));
    const processes = query<Page<BusinessProcessesRow>>(() => requests.businessProcesses({ limit: 200 }));
    const scopes = query<Page<ScopesRow>>(() => requests.scopes({ limit: 200 }));
    const policies = query<Page<PoliciesRow>>(() => requests.policies({ limit: 200 }));
    const dueRows = query<Page<TarolFindingsRow>>(() => requests.tarolFindings({ limit: 200 }));
    const spaces = query<Page<SpacesRow>>(() => requests.spaces({ limit: 200 }));
    const spaceNeeds = query<Page<NeedsRow>>(() => requests.needs({ limit: 200 }));
    const spaceTypeNeeds = query<Page<SpaceTypeNeedsRow>>(() => requests.spaceTypeNeeds({ limit: 200 }));
    const systems = query<Page<TechnicalSystemsRow>>(() => requests.technicalSystems({ limit: 200 }));
    const applications = query<Page<ApplicationsRow>>(() => requests.applications({ limit: 200 }));
    const dataStores = query<Page<DataStoresRow>>(() => requests.dataStores({ limit: 200 }));
    const hosts = query<Page<HostsRow>>(() => requests.hosts({ limit: 200 }));
    // D-75: what the hosts depend on and the equipment's redundant pairs, for the single points of failure
    const hostDependencies = query<Page<HostDependenciesRow>>(() => requests.hostDependencies({ limit: 200 }));
    const equipment = query<Page<EquipmentListRow>>(() => requests.equipmentList({ limit: 200 }));
    const systemNeeds = query<Page<SystemNeedsRow>>(() => requests.systemNeeds({ limit: 200 }));
    // D-100: the network plan's flows (D-99) against the firewall rules
    const interfaces = query<Page<InterfacesRow>>(() => requests.interfaces({ limit: 200 }));
    const segmentHosts = query<Page<SegmentHostsRow>>(() => requests.segmentHosts({ limit: 200 }));
    const segmentDevices = query<Page<SegmentDevicesRow>>(() => requests.segmentDevices({ limit: 200 }));
    const segments = query<Page<SegmentsRow>>(() => requests.segments({ limit: 200 }));
    const zones = query<Page<NetworkZonesRow>>(() => requests.networkZones({ limit: 200 }));
    const rules = query<Page<RuleCoverageRow>>(() => requests.ruleCoverage({ limit: 200 }));
    // D-102: the WAN links and the routing, for the single points of failure
    const wanLinks = query<Page<WanLinksRow>>(() => requests.wanLinks({ limit: 200 }));
    const routing = query<Page<SegmentRoutingRow>>(() => requests.segmentRouting({ limit: 200 }));
    // D-41: what a space earns through its type, kept by the server
    const spaceTypeProtection = query<Page<SpaceTypeProtectionRow>>(() => requests.spaceTypeProtection({ limit: 200 }));
    const lists = [
        sites,
        domains,
        areas,
        processes,
        scopes,
        policies,
        dueRows,
        spaces,
        spaceNeeds,
        spaceTypeNeeds,
        systems,
        applications,
        dataStores,
        hosts,
        systemNeeds,
        spaceTypeProtection,
        interfaces,
        segmentHosts,
        segmentDevices,
        segments,
        zones,
        rules,
        equipment,
        wanLinks,
        routing,
    ];
    const ready = $derived(lists.every((l) => l.value !== undefined));
    const failed = $derived(lists.find((l) => l.violation)?.violation);
    const b = $derived(businessToDos(domains.value?.items ?? [], processes.value?.items ?? []));
    const open = $derived(undecided(scopes.value?.items ?? [], areas.value?.items ?? [], sites.value?.items ?? []));
    const toApprove = $derived(drafts(policies.value?.items ?? []));
    // D-31: what is due and what the server says is to do come from one answer of /api/due, the due first
    const dueNow = $derived(due(dueRows.value?.items ?? []));
    const serverToDos = $derived(toDos(dueRows.value?.items ?? []));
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
            spaceTypeProtection: spaceTypeProtection.value?.items ?? [],
            // nor what vendors earn (D-43)
            vendors: [],
            coverage: [],
            vendorProtection: [],
            devices: [],
            // only spaces and systems can be unneeded: what hosts earn is not asked here
            hostProtection: [],
        }).unneeded,
    );
    // D-28: an application or data store in use on a host no longer used (a host on one is the server's, D-31)
    const stranded = $derived(
        onRetiredHosts(hosts.value?.items ?? [], applications.value?.items ?? [], dataStores.value?.items ?? []),
    );
    const strandedPage = { application: 'applications', store: 'data-stores' } as const;
    // D-75: a host in use that depends on power or network equipment without both of a redundant pair
    const spof = $derived(singleHomed(hostDependencies.value?.items ?? [], equipment.value?.items ?? []));
    // D-100: a flow crossing zones that no firewall rule lets through, and an allowing rule no flow needs
    const network = $derived(
        coverage(
            networkPlan({
                interfaces: interfaces.value?.items ?? [],
                applications: applications.value?.items ?? [],
                dataStores: dataStores.value?.items ?? [],
                devices: segmentDevices.value?.items ?? [],
                hosts: segmentHosts.value?.items ?? [],
                segments: segments.value?.items ?? [],
                zones: zones.value?.items ?? [],
            }),
            rules.value?.items ?? [],
            segments.value?.items ?? [],
        ),
    );
    const zoneName = (id: string): string =>
        id === outside ? t('netplan.outside') : (zones.value?.items.find((z) => z.id === id)?.name ?? id);
    const equipmentName = (id: string): string => equipment.value?.items.find((e) => e.id === id)?.name ?? id;
    const spofs = $derived(
        singlePoints({
            wanLinks: wanLinks.value?.items ?? [],
            segments: routing.value?.items ?? [],
            equipment: equipment.value?.items ?? [],
            sites: sites.value?.items ?? [],
        }),
    );
    const nothingToDo = $derived(
        unneeded.length === 0 &&
            stranded.length === 0 &&
            spof.length === 0 &&
            network.gaps.length === 0 &&
            network.unneeded.length === 0 &&
            spofs.length === 0 &&
            serverToDos.length === 0 &&
            b.domainsWithoutValueProcesses.length === 0 &&
            open.length === 0 &&
            dueNow.length === 0 &&
            toApprove.length === 0,
    );
</script>

<article class="overview">
    <h1>{organisation.value?.name ?? t('overview.title')}</h1>
    {#if organisation.value?.description}
        <p class="description">{organisation.value.description}</p>
    {:else if organisation.value === undefined && !organisation.loading}
        <p>{t('overview.undescribed')} <a href="#/organisation">{t('overview.describe')}</a></p>
    {/if}

    <!-- the figures read on their own: each is one count of the backend -->
    <h2 id="figures">{t('overview.figures')}</h2>
    <Figures {figures} label={t('overview.figures')} />
    <p><a href="#/landscape">{t('overview.landscape')}</a></p>

    {#if failed}
        <p role="alert">{t(failed.kind === 'invalid' ? 'error.generic' : failed.code)}</p>
    {:else if !ready}
        <p aria-busy="true">{t('app.loading')}</p>
    {:else}
        <section aria-labelledby="todo">
            <h2 id="todo">{t('overview.todo')}</h2>
            {#if nothingToDo}
                <p>{t('overview.todo.none')}</p>
            {:else}
                <ul aria-labelledby="todo">
                    {#each dueNow as item (`${item.code}/${item.id}`)}
                        <li><a href={item.href}>{t(item.text, item.values)}</a></li>
                    {/each}
                    {#each toApprove as p (p.id)}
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
                    {#each serverToDos as item (`${item.code}/${item.id}`)}
                        <li><a href={item.href}>{t(item.text, item.values)}</a></li>
                    {/each}
                    {#each unneeded as u (u.id)}
                        <li>
                            <a href="#/{u.kind === 'space' ? 'spaces' : 'technical-systems'}/{u.id}">
                                {t(`overview.todo.need.${u.kind}`, { item: u.name })}
                            </a>
                        </li>
                    {/each}
                    {#each spof as s (`${s.id}/${s.supply}`)}
                        <li>
                            <a href="#/hosts/{s.id}">
                                {t(`overview.todo.singleHomed.${s.supply}`, { host: s.name, via: s.via.join(', ') })}
                            </a>
                        </li>
                    {/each}
                    {#each network.gaps as g (`${g.flowId}/${g.from}/${g.to}`)}
                        <li>
                            <a href="#/network-plan">
                                {t('overview.todo.flowWithoutRule', {
                                    flow: g.flowName,
                                    from: zoneName(g.from),
                                    to: zoneName(g.to),
                                })}
                            </a>
                        </li>
                    {/each}
                    {#each network.unneeded as r (r.id)}
                        <li>
                            <a href="#/firewall-rules/{r.id}">
                                {t('overview.todo.ruleUnneeded', { rule: r.name, firewall: equipmentName(r.firewall) })}
                            </a>
                        </li>
                    {/each}
                    {#each spofs as s (s.kind + (s.kind === 'routes-alone' ? s.device.id : s.site.id))}
                        <li>
                            <a href="#/topology">
                                {s.kind === 'single-wan'
                                    ? t('spof.singleWan', { site: s.site.name, link: s.link })
                                    : s.kind === 'wan-one-device'
                                      ? t('spof.wanOneDevice', { site: s.site.name, device: s.device.name })
                                      : t('spof.routesAlone', {
                                            device: s.device.name,
                                            segments: s.segments.join(', '),
                                        })}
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
</style>
