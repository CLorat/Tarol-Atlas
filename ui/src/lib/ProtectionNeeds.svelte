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
    import { query } from '@clorat/tarol-svelte';
    import type { Page } from '@clorat/tarol-client';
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
    import { protectionNeeds, type Source } from './protection';
    import { en as texts } from './tarol/messages';

    const t = getMessages();
    const spaces = query<Page<SpacesRow>>(() => requests.spaces({ limit: 200 }));
    const spaceNeeds = query<Page<NeedsRow>>(() => requests.needs({ limit: 200 }));
    const spaceTypeNeeds = query<Page<SpaceTypeNeedsRow>>(() => requests.spaceTypeNeeds({ limit: 200 }));
    const processes = query<Page<BusinessProcessesRow>>(() => requests.businessProcesses({ limit: 200 }));
    const systems = query<Page<TechnicalSystemsRow>>(() => requests.technicalSystems({ limit: 200 }));
    const systemNeeds = query<Page<SystemNeedsRow>>(() => requests.systemNeeds({ limit: 200 }));
    const hosts = query<Page<HostsRow>>(() => requests.hosts({ limit: 200 }));
    const applications = query<Page<ApplicationsRow>>(() => requests.applications({ limit: 200 }));
    const dataStores = query<Page<DataStoresRow>>(() => requests.dataStores({ limit: 200 }));
    // D-41: what spaces earn through their type and hosts from what runs on them, kept by the server
    const spaceTypeProtection = query<Page<SpaceTypeProtectionRow>>(() => requests.spaceTypeProtection({ limit: 200 }));
    const hostProtection = query<Page<HostProtectionRow>>(() => requests.hostProtection({ limit: 200 }));
    // D-70: what a cluster member earns through its cluster, kept by the server
    const clusterMembers = query<Page<ClusterMembersRow>>(() => requests.clusterMembers({ limit: 200 }));
    // D-74: the equipment, what it earns from the hosts that depend on it (the server's), and what each host depends on
    const equipment = query<Page<EquipmentListRow>>(() => requests.equipmentList({ limit: 200 }));
    const equipmentProtection = query<Page<EquipmentProtectionRow>>(() => requests.equipmentProtection({ limit: 200 }));
    const hostDependencies = query<Page<HostDependenciesRow>>(() => requests.hostDependencies({ limit: 200 }));
    // D-43: the vendors, their contracts, what the server keeps of what they cover, and the devices a contract may cover
    const vendors = query<Page<VendorsRow>>(() => requests.vendors({ limit: 200 }));
    const systemContracts = query<Page<SystemContractsRow>>(() => requests.systemContracts({ limit: 200 }));
    const applicationContracts = query<Page<ApplicationContractsRow>>(() =>
        requests.applicationContracts({ limit: 200 }),
    );
    const dataStoreContracts = query<Page<DataStoreContractsRow>>(() => requests.dataStoreContracts({ limit: 200 }));
    const deviceContracts = query<Page<DeviceContractsRow>>(() => requests.deviceContracts({ limit: 200 }));
    const hostContracts = query<Page<HostContractsRow>>(() => requests.hostContracts({ limit: 200 }));
    const spaceContracts = query<Page<SpaceContractsRow>>(() => requests.spaceContracts({ limit: 200 }));
    const vendorProtection = query<Page<VendorProtectionRow>>(() => requests.vendorProtection({ limit: 200 }));
    const devices = query<Page<DevicesRow>>(() => requests.devices({ limit: 200 }));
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
    const ready = $derived(lists.every((l) => l.value !== undefined));
    const p = $derived(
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
            hostProtection: hostProtection.value?.items ?? [],
            clusterMembers: clusterMembers.value?.items ?? [],
            equipment: equipment.value?.items ?? [],
            equipmentProtection: equipmentProtection.value?.items ?? [],
            hostDependencies: hostDependencies.value?.items ?? [],
            vendors: vendors.value?.items ?? [],
            coverage: [
                ...(systemContracts.value?.items ?? []),
                ...(applicationContracts.value?.items ?? []),
                ...(dataStoreContracts.value?.items ?? []),
                ...(deviceContracts.value?.items ?? []),
                ...(hostContracts.value?.items ?? []),
                ...(spaceContracts.value?.items ?? []),
            ],
            vendorProtection: vendorProtection.value?.items ?? [],
            devices: devices.value?.items ?? [],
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
    {#if failed}
        <p role="alert">{t(failed.kind === 'invalid' ? 'error.generic' : failed.code)}</p>
    {:else if !ready}
        <p aria-busy="true">{t('protection.loading')}</p>
    {:else}
        <section aria-labelledby="protection-spaces">
            <h2 id="protection-spaces">{t('protection.spaces')}</h2>
            {#if p.spaces.length === 0}
                <p>{t('protection.empty')}</p>
            {:else}
                <table aria-labelledby="protection-spaces">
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
        </section>
        <section aria-labelledby="protection-systems">
            <h2 id="protection-systems">{t('protection.systems')}</h2>
            {#if p.systems.length === 0}
                <p>{t('protection.empty')}</p>
            {:else}
                <table aria-labelledby="protection-systems">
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
        </section>
        <section aria-labelledby="protection-hosts">
            <h2 id="protection-hosts">{t('protection.hosts')}</h2>
            {#if p.hosts.length === 0}
                <p>{t('protection.empty')}</p>
            {:else}
                <table aria-labelledby="protection-hosts">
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
        </section>
        <section aria-labelledby="protection-equipment">
            <h2 id="protection-equipment">{t('protection.equipment')}</h2>
            <p>{t('protection.equipment.lead')}</p>
            {#if p.equipment.length === 0}
                <p>{t('protection.empty')}</p>
            {:else}
                <table aria-labelledby="protection-equipment">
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
        </section>
        <section aria-labelledby="protection-vendors">
            <h2 id="protection-vendors">{t('protection.vendors')}</h2>
            <p>{t('protection.vendors.lead')}</p>
            {#if p.vendors.length === 0}
                <p>{t('protection.empty')}</p>
            {:else}
                <table aria-labelledby="protection-vendors">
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
        </section>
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
