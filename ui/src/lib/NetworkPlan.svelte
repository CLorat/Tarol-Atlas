<!--
  @component
  Network plan (D-99): derived from the interfaces, the hosts their applications and data stores run on, and the segments and
  zones those hosts and devices are in. A zone-to-zone matrix of the required flows, the flows themselves (those crossing
  zones first, into higher trust before the rest), and what can't be placed. Worked out on this page: the server can't follow a
  list of hosts and their lists of segments (upstream suggestion 75). D-100: the firewall rule that lets each zone crossing
  through, and the rules no flow needs; the overview works out the same to-dos.
-->
<script lang="ts">
    import { getMessages } from '@clorat/tarol-design';
    import { all } from '@clorat/tarol-svelte';
    import {
        requests,
        type ApplicationsRow,
        type DataStoresRow,
        type InterfacesRow,
        type EquipmentListRow,
        type NetworkZonesRow,
        type RuleCoverageRow,
        type SegmentDevicesRow,
        type SegmentHostsRow,
        type SegmentsRow,
    } from './api';
    import Incomplete from './Incomplete.svelte';
    import PageTabs from './PageTabs.svelte';
    import { cell, coverage, crossingKey, networkPlan, outside, type FlowEnd, type PlanZone } from './netplan';

    const t = getMessages();
    const interfaces = all<InterfacesRow>(() => requests.interfaces());
    const applications = all<ApplicationsRow>(() => requests.applications());
    const dataStores = all<DataStoresRow>(() => requests.dataStores());
    const devices = all<SegmentDevicesRow>(() => requests.segmentDevices());
    const hosts = all<SegmentHostsRow>(() => requests.segmentHosts());
    const segments = all<SegmentsRow>(() => requests.segments());
    const zones = all<NetworkZonesRow>(() => requests.networkZones());
    // D-100: the firewall rules compared with the flows, and the firewalls' names
    const rules = all<RuleCoverageRow>(() => requests.ruleCoverage());
    const equipment = all<EquipmentListRow>(() => requests.equipmentList());
    const lists = [interfaces, applications, dataStores, devices, hosts, segments, zones, rules, equipment];
    const failed = $derived(lists.find((l) => l.violation)?.violation);
    const ready = $derived(lists.every((l) => l.ready));
    const plan = $derived(
        networkPlan({
            interfaces: interfaces.items,
            applications: applications.items,
            dataStores: dataStores.items,
            devices: devices.items,
            hosts: hosts.items,
            segments: segments.items,
            zones: zones.items,
        }),
    );
    const zoneName = (id: string): string =>
        id === outside ? t('netplan.outside') : (plan.zones.find((z) => z.id === id)?.name ?? id);
    const covered = $derived(coverage(plan, rules.items, segments.items));
    const firewallName = (id: string): string => equipment.items.find((e) => e.id === id)?.name ?? id;
    const zoneHref = (z: PlanZone): string | null => (z.id === outside ? null : `#/network-zones/${z.id}`);
</script>

<article class="netplan">
    <h1>{t('netplan.title')}</h1>
    <p>{t('netplan.lead')}</p>
    <p class="muted">{t('netplan.computed')}</p>
    <Incomplete {lists} />
    {#if failed}
        <p role="alert">{t(failed.kind === 'invalid' ? 'error.generic' : failed.code)}</p>
    {:else if !ready}
        <p aria-busy="true">{t('netplan.loading')}</p>
    {:else}
        <PageTabs
            label={t('netplan.title')}
            tabs={[
                { id: 'zones', title: t('netplan.matrix') },
                { id: 'flows', title: t('netplan.flows'), count: plan.flows.length },
                { id: 'unneeded', title: t('netplan.unneeded'), count: covered.unneeded.length },
                { id: 'unplaced', title: t('netplan.unplaced'), count: plan.unplaced.length },
            ]}
        >
            {#snippet children(tab: string)}
                {#if tab === 'zones'}
                    {#if plan.zones.length === 0}
                        <p>{t('netplan.empty')}</p>
                    {:else}
                        <table aria-label={t('netplan.matrix')} class="matrix">
                            <thead>
                                <tr>
                                    <th scope="col">{t('netplan.fromTo')}</th>
                                    {#each plan.zones as to (to.id)}
                                        <th scope="col">{zoneName(to.id)}</th>
                                    {/each}
                                </tr>
                            </thead>
                            <tbody>
                                {#each plan.zones as from (from.id)}
                                    <tr>
                                        <th scope="row">
                                            {#if zoneHref(from)}<a href={zoneHref(from)}>
                                                    {from.name}
                                                </a>{:else}{zoneName(from.id)}{/if}
                                        </th>
                                        {#each plan.zones as to (to.id)}
                                            {@const count = plan.matrix.get(cell(from.id, to.id)) ?? 0}
                                            <td
                                                class:crossing={count > 0 && from.id !== to.id}
                                                class:inward={count > 0 && to.rank > from.rank}
                                            >
                                                {count > 0 ? count : ''}
                                            </td>
                                        {/each}
                                    </tr>
                                {/each}
                            </tbody>
                        </table>
                        <p class="muted">{t('netplan.matrixNote')}</p>
                    {/if}
                {:else if tab === 'flows'}
                    {#if plan.flows.length === 0}
                        <p>{t('netplan.noFlows')}</p>
                    {:else}
                        <table aria-label={t('netplan.flows')}>
                            <thead>
                                <tr>
                                    <th scope="col">{t('netplan.interface')}</th>
                                    <th scope="col">{t('netplan.from')}</th>
                                    <th scope="col">{t('netplan.to')}</th>
                                    <th scope="col">{t('netplan.protocol')}</th>
                                    <th scope="col">{t('netplan.reach')}</th>
                                    <th scope="col">{t('netplan.rule')}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {#each plan.flows as f (f.id)}
                                    <tr>
                                        <td><a href="#/interfaces/{f.id}">{f.name}</a></td>
                                        <td>{@render end(f.from)}</td>
                                        <td>{@render end(f.to)}</td>
                                        <td>{[f.protocol, f.ports].filter((x) => x !== null).join(', ') || '—'}</td>
                                        <td>
                                            {#if f.reach === 'crosses'}
                                                {f.crossings
                                                    .map(([a, b]) => `${zoneName(a)} → ${zoneName(b)}`)
                                                    .join(', ')}
                                                {#if f.intoHigherTrust}<strong class="inward-text">
                                                        {t('netplan.intoHigherTrust')}
                                                    </strong>{/if}
                                            {:else}
                                                <span class="muted">{t(`netplan.reach.${f.reach}`)}</span>
                                            {/if}
                                        </td>
                                        <td>
                                            {#each f.crossings as [a, b] (cell(a, b))}
                                                {@const letting = covered.rules.get(crossingKey(f.id, a, b)) ?? []}
                                                <div>
                                                    {#if letting.length === 0}
                                                        <strong>{t('netplan.noRule')}</strong>
                                                    {:else}
                                                        {#each letting as r, n (r.id)}{n > 0 ? ', ' : ''}<a
                                                                href="#/firewall-rules/{r.id}"
                                                            >
                                                                {r.name}
                                                            </a>{/each}
                                                    {/if}
                                                </div>
                                            {/each}
                                        </td>
                                    </tr>
                                {/each}
                            </tbody>
                        </table>
                    {/if}
                {:else if tab === 'unneeded'}
                    <p class="muted">{t('netplan.unneededLead')}</p>
                    {#if covered.unneeded.length === 0}
                        <p>{t('netplan.unneededNone')}</p>
                    {:else}
                        <ul>
                            {#each covered.unneeded as r (r.id)}
                                <li><a href="#/firewall-rules/{r.id}">{r.name}</a> ({firewallName(r.firewall)})</li>
                            {/each}
                        </ul>
                    {/if}
                {:else if tab === 'unplaced'}
                    {#if plan.unplaced.length === 0}
                        <p>{t('netplan.unplacedNone')}</p>
                    {:else}
                        <ul>
                            {#each plan.unplaced as u (`${u.id} ${u.end}`)}
                                <li>
                                    <a href="#/interfaces/{u.id}">{u.name}</a>: {t(`netplan.why.${u.reason}`, {
                                        end: u.end,
                                    })}
                                </li>
                            {/each}
                        </ul>
                    {/if}
                    {#if plan.manual > 0}
                        <p class="muted">{t('netplan.manual', { count: String(plan.manual) })}</p>
                    {/if}
                {/if}
            {/snippet}
        </PageTabs>
    {/if}
</article>

{#snippet end(e: FlowEnd)}
    {#if e.href}<a href={e.href}>{e.name}</a>{:else}{e.name}{/if}
    <div class="muted">{e.zones.map(zoneName).join(', ')}</div>
{/snippet}

<style>
    .netplan {
        max-width: 72rem;
    }
    table {
        border-collapse: collapse;
        width: 100%;
        margin-bottom: var(--t-space-2);
    }
    th,
    td {
        text-align: left;
        vertical-align: top;
        padding: var(--t-space-1) var(--t-space-2);
        border-bottom: 1px solid var(--t-color-border);
    }
    .matrix {
        width: auto;
    }
    .matrix td {
        text-align: center;
        min-width: 5rem;
    }
    .crossing {
        font-weight: 600;
    }
    .inward {
        outline: 2px solid var(--t-color-border-strong, currentColor);
        outline-offset: -2px;
    }
    .inward-text {
        margin-left: var(--t-space-1);
    }
    .muted {
        color: var(--t-color-fg-muted);
    }
</style>
