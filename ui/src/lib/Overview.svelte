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
    import { all, query } from '@clorat/tarol-svelte';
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
    import Incomplete from './Incomplete.svelte';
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
    // the to-dos the app still computes read each list to its end (D-130); a finding can't say them yet (upstream suggestion 53)
    const sites = all<SitesRow>(() => requests.sites());
    const domains = all<BusinessDomainsRow>(() => requests.businessDomains());
    const areas = all<BusinessAreasRow>(() => requests.businessAreas());
    const processes = all<BusinessProcessesRow>(() => requests.businessProcesses());
    const scopes = all<ScopesRow>(() => requests.scopes());
    const policies = all<PoliciesRow>(() => requests.policies());
    const dueRows = all<TarolFindingsRow>(() => requests.tarolFindings());
    const spaces = all<SpacesRow>(() => requests.spaces());
    const spaceNeeds = all<NeedsRow>(() => requests.needs());
    const spaceTypeNeeds = all<SpaceTypeNeedsRow>(() => requests.spaceTypeNeeds());
    const systems = all<TechnicalSystemsRow>(() => requests.technicalSystems());
    const applications = all<ApplicationsRow>(() => requests.applications());
    const dataStores = all<DataStoresRow>(() => requests.dataStores());
    const hosts = all<HostsRow>(() => requests.hosts());
    // D-75: what the hosts depend on and the equipment's redundant pairs, for the single points of failure
    const hostDependencies = all<HostDependenciesRow>(() => requests.hostDependencies());
    const equipment = all<EquipmentListRow>(() => requests.equipmentList());
    const systemNeeds = all<SystemNeedsRow>(() => requests.systemNeeds());
    // D-100: the network plan's flows (D-99) against the firewall rules
    const interfaces = all<InterfacesRow>(() => requests.interfaces());
    const segmentHosts = all<SegmentHostsRow>(() => requests.segmentHosts());
    const segmentDevices = all<SegmentDevicesRow>(() => requests.segmentDevices());
    const segments = all<SegmentsRow>(() => requests.segments());
    const zones = all<NetworkZonesRow>(() => requests.networkZones());
    const rules = all<RuleCoverageRow>(() => requests.ruleCoverage());
    // D-102: the WAN links and the routing, for the single points of failure
    const wanLinks = all<WanLinksRow>(() => requests.wanLinks());
    const routing = all<SegmentRoutingRow>(() => requests.segmentRouting());
    // D-41: what a space earns through its type, kept by the server
    const spaceTypeProtection = all<SpaceTypeProtectionRow>(() => requests.spaceTypeProtection());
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
        hostDependencies,
        wanLinks,
        routing,
    ];
    const ready = $derived(lists.every((l) => l.ready));
    const failed = $derived(lists.find((l) => l.violation)?.violation);
    const b = $derived(businessToDos(domains.items, processes.items));
    const open = $derived(undecided(scopes.items, areas.items, sites.items));
    const toApprove = $derived(drafts(policies.items));
    // D-31: what is due and what the server says is to do come from one answer of /api/due, the due first
    const dueNow = $derived(due(dueRows.items));
    const serverToDos = $derived(toDos(dueRows.items));
    // D-21, D-23: a space or technical system nothing needs has no protection need
    const unneeded = $derived(
        protectionNeeds({
            spaces: spaces.items,
            spaceNeeds: spaceNeeds.items,
            spaceTypeNeeds: spaceTypeNeeds.items,
            processes: processes.items,
            systems: systems.items,
            systemNeeds: systemNeeds.items,
            hosts: hosts.items,
            applications: applications.items,
            dataStores: dataStores.items,
            spaceTypeProtection: spaceTypeProtection.items,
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
    const stranded = $derived(onRetiredHosts(hosts.items, applications.items, dataStores.items));
    const strandedPage = { application: 'applications', store: 'data-stores' } as const;
    // D-75: a host in use that depends on power or network equipment without both of a redundant pair
    const spof = $derived(singleHomed(hostDependencies.items, equipment.items));
    // D-100: a flow crossing zones that no firewall rule lets through, and an allowing rule no flow needs
    const network = $derived(
        coverage(
            networkPlan({
                interfaces: interfaces.items,
                applications: applications.items,
                dataStores: dataStores.items,
                devices: segmentDevices.items,
                hosts: segmentHosts.items,
                segments: segments.items,
                zones: zones.items,
            }),
            rules.items,
            segments.items,
        ),
    );
    const zoneName = (id: string): string =>
        id === outside ? t('netplan.outside') : (zones.items.find((z) => z.id === id)?.name ?? id);
    const equipmentName = (id: string): string => equipment.items.find((e) => e.id === id)?.name ?? id;
    const spofs = $derived(
        singlePoints({
            wanLinks: wanLinks.items,
            segments: routing.items,
            equipment: equipment.items,
            sites: sites.items,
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

    <Incomplete {lists} />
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
                            <a href="#/network-plan?part=flows">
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
