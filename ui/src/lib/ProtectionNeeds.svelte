<!--
  @component
  Protection needs (D-21, D-23): every active space with the protection level it earns, and every technical system in use
  with the confidentiality, integrity and availability it earns, each with the needs it earns them from (a need of a kind of
  space names that kind; a space also earns from the spaces inside it), and every host in use with what it earns from the
  applications and data stores on it and the hosts on it (D-28), and every active vendor with what its contracts in force cover
  earns it, its criticality (D-43). A process sets them on its needs; this page only shows.
-->
<script lang="ts">
    import { getMessages } from '@clorat/tarol-design';
    import { all } from '@clorat/tarol-svelte';
    import {
        requests,
        type ApplicationsRow,
        type BusinessProcessesRow,
        type ApplicationContractsRow,
        type DataStoreContractsRow,
        type DeviceContractsRow,
        type HostContractsRow,
        type SpaceContractsRow,
        type SystemContractsRow,
        type DataStoresRow,
        type DevicesRow,
        type HostProtectionRow,
        type ClusterMembersRow,
        type EquipmentListRow,
        type EquipmentProtectionRow,
        type HostDependenciesRow,
        type HostsRow,
        type NeedsRow,
        type SpaceTypeNeedsRow,
        type SpaceTypeProtectionRow,
        type SpacesRow,
        type SystemNeedsRow,
        type TechnicalSystemsRow,
        type VendorProtectionRow,
        type VendorsRow,
    } from './api';
    import Incomplete from './Incomplete.svelte';
    import PageTabs from './PageTabs.svelte';
    import { protectionNeeds, type Source } from './protection';
    import { en as texts } from './tarol/messages';

    const t = getMessages();
    const spaces = all<SpacesRow>(() => requests.spaces());
    const spaceNeeds = all<NeedsRow>(() => requests.needs());
    const spaceTypeNeeds = all<SpaceTypeNeedsRow>(() => requests.spaceTypeNeeds());
    const processes = all<BusinessProcessesRow>(() => requests.businessProcesses());
    const systems = all<TechnicalSystemsRow>(() => requests.technicalSystems());
    const systemNeeds = all<SystemNeedsRow>(() => requests.systemNeeds());
    const hosts = all<HostsRow>(() => requests.hosts());
    const applications = all<ApplicationsRow>(() => requests.applications());
    const dataStores = all<DataStoresRow>(() => requests.dataStores());
    // D-41: what spaces earn through their type and hosts from what runs on them, kept by the server
    const spaceTypeProtection = all<SpaceTypeProtectionRow>(() => requests.spaceTypeProtection());
    const hostProtection = all<HostProtectionRow>(() => requests.hostProtection());
    // D-70: what a cluster member earns through its cluster, kept by the server
    const clusterMembers = all<ClusterMembersRow>(() => requests.clusterMembers());
    // D-74: the equipment, what it earns from the hosts that depend on it (the server's), and what each host depends on
    const equipment = all<EquipmentListRow>(() => requests.equipmentList());
    const equipmentProtection = all<EquipmentProtectionRow>(() => requests.equipmentProtection());
    const hostDependencies = all<HostDependenciesRow>(() => requests.hostDependencies());
    // D-43: the vendors, their contracts, what the server keeps of what they cover, and the devices a contract may cover
    const vendors = all<VendorsRow>(() => requests.vendors());
    const systemContracts = all<SystemContractsRow>(() => requests.systemContracts());
    const applicationContracts = all<ApplicationContractsRow>(() => requests.applicationContracts());
    const dataStoreContracts = all<DataStoreContractsRow>(() => requests.dataStoreContracts());
    const deviceContracts = all<DeviceContractsRow>(() => requests.deviceContracts());
    const hostContracts = all<HostContractsRow>(() => requests.hostContracts());
    const spaceContracts = all<SpaceContractsRow>(() => requests.spaceContracts());
    const vendorProtection = all<VendorProtectionRow>(() => requests.vendorProtection());
    const devices = all<DevicesRow>(() => requests.devices());
    const lists = [
        spaces,
        spaceNeeds,
        spaceTypeNeeds,
        processes,
        systems,
        systemNeeds,
        hosts,
        applications,
        dataStores,
        spaceTypeProtection,
        hostProtection,
        clusterMembers,
        equipment,
        equipmentProtection,
        hostDependencies,
        vendors,
        systemContracts,
        applicationContracts,
        dataStoreContracts,
        deviceContracts,
        hostContracts,
        spaceContracts,
        vendorProtection,
        devices,
    ];
    const failed = $derived(lists.find((l) => l.violation)?.violation);
    const ready = $derived(lists.every((l) => l.ready));
    const p = $derived(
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
            hostProtection: hostProtection.items,
            clusterMembers: clusterMembers.items,
            equipment: equipment.items,
            equipmentProtection: equipmentProtection.items,
            hostDependencies: hostDependencies.items,
            vendors: vendors.items,
            coverage: [
                ...systemContracts.items,
                ...applicationContracts.items,
                ...dataStoreContracts.items,
                ...deviceContracts.items,
                ...hostContracts.items,
                ...spaceContracts.items,
            ],
            vendorProtection: vendorProtection.items,
            devices: devices.items,
        }),
    );
    const label = (key: string): string => (texts as Record<string, string>)[key] ?? key;
    const level = (v: string | undefined): string => (v === undefined ? '—' : label(`enum.ProtectionLevel.${v}`));
    const need = (v: string | undefined): string => (v === undefined ? '—' : label(`enum.ProtectionNeed.${v}`));
    const source = (x: Source): string =>
        x.spaceType === undefined ? x.process : t('protection.asType', { process: x.process, type: x.spaceType });
</script>

{#snippet from(neededBy: readonly Source[], through: readonly string[], partOf?: string)}
    {#if neededBy.length === 0 && through.length === 0}
        <span class="muted">
            {partOf === undefined ? t('protection.nothing') : t('protection.partOf', { whole: partOf })}
        </span>
    {:else}
        {neededBy.map(source).join(', ')}{#if through.length > 0}
            <span class="muted">
                {neededBy.length > 0 ? '; ' : ''}{t('protection.through', { items: through.join(', ') })}
            </span>
        {/if}
    {/if}
{/snippet}

<article class="protection">
    <h1>{t('protection.title')}</h1>
    <p>{t('protection.lead')}</p>
    <Incomplete {lists} />
    {#if failed}
        <p role="alert">{t(failed.kind === 'invalid' ? 'error.generic' : failed.code)}</p>
    {:else if !ready}
        <p aria-busy="true">{t('protection.loading')}</p>
    {:else}
        <PageTabs
            label={t('protection.title')}
            tabs={[
                { id: 'spaces', title: t('protection.spaces'), count: p.spaces.length },
                { id: 'systems', title: t('protection.systems'), count: p.systems.length },
                { id: 'hosts', title: t('protection.hosts'), count: p.hosts.length },
                { id: 'equipment', title: t('protection.equipment'), count: p.equipment.length },
                { id: 'vendors', title: t('protection.vendors'), count: p.vendors.length },
            ]}
        >
            {#snippet children(tab: string)}
                {#if tab === 'spaces'}
                    {#if p.spaces.length === 0}
                        <p>{t('protection.empty')}</p>
                    {:else}
                        <table aria-label={t('protection.spaces')}>
                            <thead>
                                <tr>
                                    <th scope="col">{t('protection.name')}</th>
                                    <th scope="col">{t('protection.where.spaces')}</th>
                                    <th scope="col">{t('protection.level')}</th>
                                    <th scope="col">{t('protection.from')}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {#each p.spaces as r (r.id)}
                                    <tr>
                                        <td><a href="#/spaces/{r.id}">{r.name}</a></td>
                                        <td>{r.where}</td>
                                        <td>{level(r.protection)}</td>
                                        <td>{@render from(r.neededBy, r.through)}</td>
                                    </tr>
                                {/each}
                            </tbody>
                        </table>
                    {/if}
                {:else if tab === 'systems'}
                    {#if p.systems.length === 0}
                        <p>{t('protection.empty')}</p>
                    {:else}
                        <table aria-label={t('protection.systems')}>
                            <thead>
                                <tr>
                                    <th scope="col">{t('protection.name')}</th>
                                    <th scope="col">{t('protection.where.systems')}</th>
                                    <th scope="col">{t('protection.confidentiality')}</th>
                                    <th scope="col">{t('protection.integrity')}</th>
                                    <th scope="col">{t('protection.availability')}</th>
                                    <th scope="col">{t('protection.from')}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {#each p.systems as r (r.id)}
                                    <tr>
                                        <td><a href="#/technical-systems/{r.id}">{r.name}</a></td>
                                        <td>{r.where}</td>
                                        <td>{need(r.confidentiality)}</td>
                                        <td>{need(r.integrity)}</td>
                                        <td>{need(r.availability)}</td>
                                        <td>{@render from(r.neededBy, r.through, r.partOf)}</td>
                                    </tr>
                                {/each}
                            </tbody>
                        </table>
                    {/if}
                {:else if tab === 'hosts'}
                    {#if p.hosts.length === 0}
                        <p>{t('protection.empty')}</p>
                    {:else}
                        <table aria-label={t('protection.hosts')}>
                            <thead>
                                <tr>
                                    <th scope="col">{t('protection.name')}</th>
                                    <th scope="col">{t('protection.where.hosts')}</th>
                                    <th scope="col">{t('protection.confidentiality')}</th>
                                    <th scope="col">{t('protection.integrity')}</th>
                                    <th scope="col">{t('protection.availability')}</th>
                                    <th scope="col">{t('protection.from')}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {#each p.hosts as r (r.id)}
                                    <tr>
                                        <td><a href="#/hosts/{r.id}">{r.name}</a></td>
                                        <td>{label(`enum.HostKind.${r.kind}`)}</td>
                                        <td>{need(r.confidentiality)}</td>
                                        <td>{need(r.integrity)}</td>
                                        <td>{need(r.availability)}</td>
                                        <td>
                                            {@render from(
                                                r.runs.map((x) => ({
                                                    process: t('protection.runs', { item: x.name, system: x.system }),
                                                })),
                                                r.through,
                                            )}
                                        </td>
                                    </tr>
                                {/each}
                            </tbody>
                        </table>
                    {/if}
                {:else if tab === 'equipment'}
                    <p>{t('protection.equipment.lead')}</p>
                    {#if p.equipment.length === 0}
                        <p>{t('protection.empty')}</p>
                    {:else}
                        <table aria-label={t('protection.equipment')}>
                            <thead>
                                <tr>
                                    <th scope="col">{t('protection.name')}</th>
                                    <th scope="col">{t('protection.where.equipment')}</th>
                                    <th scope="col">{t('protection.confidentiality')}</th>
                                    <th scope="col">{t('protection.integrity')}</th>
                                    <th scope="col">{t('protection.availability')}</th>
                                    <th scope="col">{t('protection.from')}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {#each p.equipment as r (r.id)}
                                    <tr>
                                        <td><a href="#/equipment/{r.id}">{r.name}</a></td>
                                        <td>{label(`enum.EquipmentKind.${r.kind}`)}</td>
                                        <td>{need(r.confidentiality)}</td>
                                        <td>{need(r.integrity)}</td>
                                        <td>{need(r.availability)}</td>
                                        <td>{@render from([], r.through)}</td>
                                    </tr>
                                {/each}
                            </tbody>
                        </table>
                    {/if}
                {:else if tab === 'vendors'}
                    <p>{t('protection.vendors.lead')}</p>
                    {#if p.vendors.length === 0}
                        <p>{t('protection.empty')}</p>
                    {:else}
                        <table aria-label={t('protection.vendors')}>
                            <thead>
                                <tr>
                                    <th scope="col">{t('protection.name')}</th>
                                    <th scope="col">{t('protection.where.vendors')}</th>
                                    <th scope="col">{t('protection.confidentiality')}</th>
                                    <th scope="col">{t('protection.integrity')}</th>
                                    <th scope="col">{t('protection.availability')}</th>
                                    <th scope="col">{t('protection.level')}</th>
                                    <th scope="col">{t('protection.covers')}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {#each p.vendors as r (r.id)}
                                    <tr>
                                        <td><a href="#/vendors/{r.id}">{r.name}</a></td>
                                        <td>{r.kind}</td>
                                        <td>{need(r.confidentiality)}</td>
                                        <td>{need(r.integrity)}</td>
                                        <td>{need(r.availability)}</td>
                                        <td>{level(r.protection)}</td>
                                        <td>
                                            {#if r.through.length === 0}
                                                <span class="muted">{t('protection.coversNothing')}</span>
                                            {:else}
                                                {r.through.join(', ')}
                                            {/if}
                                        </td>
                                    </tr>
                                {/each}
                            </tbody>
                        </table>
                    {/if}
                {/if}
            {/snippet}
        </PageTabs>
    {/if}
</article>

<style>
    .protection {
        max-width: 72rem;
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
</style>
