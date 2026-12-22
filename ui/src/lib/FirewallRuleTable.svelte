<!--
  @component
  The firewall rules as a table to edit in place (D-125, `#/firewall-rules/table`), for editors: the lists its cells name,
  and the shared table (`table/EditTable.svelte`) over the firewall rules spec (`firewallruletable.ts`). A rule export
  pasted into the first cell of a new row comes in as rules.
-->
<script lang="ts">
    import type { Page } from '@clorat/tarol-client';
    import { getMessages } from '@clorat/tarol-design';
    import { query } from '@clorat/tarol-svelte';
    import {
        requests,
        type EquipmentListRow,
        type FirewallRulesRow,
        type InterfacesRow,
        type NetworkZonesRow,
        type SegmentsRow,
    } from './api';
    import { spec, valuesOfRow, type Names } from './firewallruletable';
    import EditTable from './table/EditTable.svelte';
    import TablePage from './table/TablePage.svelte';

    const t = getMessages();
    let removed = $state(false);
    const rules = query<Page<FirewallRulesRow>>(() => requests.firewallRules({ limit: 200 }));
    const equipment = query<Page<EquipmentListRow>>(() => requests.equipmentList({ limit: 200 }));
    const zones = query<Page<NetworkZonesRow>>(() => requests.networkZones({ limit: 200 }));
    const segments = query<Page<SegmentsRow>>(() => requests.segments({ limit: 200 }));
    const interfaces = query<Page<InterfacesRow>>(() => requests.interfaces({ limit: 200 }));
    const reads = [rules, equipment, zones, segments, interfaces];

    const named = (items: readonly { id: string; name: string }[] | undefined) =>
        (items ?? []).map((x) => ({ id: x.id, name: x.name }));
    const firewalls = $derived((equipment.value?.items ?? []).filter((e) => e.kind === 'Firewall'));
    const names: Names = $derived({
        firewalls: named(firewalls),
        activeFirewalls: named(firewalls.filter((e) => e.state !== 'Retired')),
        actions: (['Allow', 'Deny'] as const).map((a) => ({ id: a, name: t(`enum.RuleAction.${a}`) })),
        scopes: (['Any', 'Outside'] as const).map((s) => ({ id: s, name: t(`enum.RuleScope.${s}`) })),
        zones: named(zones.value?.items),
        segments: named(segments.value?.items),
        interfaces: named(interfaces.value?.items),
        activeInterfaces: named(interfaces.value?.items.filter((i) => i.state === 'Active')),
    });
    const rows = $derived(
        (rules.value?.items ?? [])
            .filter((r) => removed || r.state === 'Active')
            .map((r) => ({ key: r.id, values: valuesOfRow(r), editable: r.state === 'Active' })),
    );
</script>

<TablePage
    title={t('table.rules.title')}
    back="#/firewall-rules"
    {reads}
    bind:retired={removed}
    retiredLabel={t('table.rules.removed')}
>
    <EditTable {spec} {names} {rows} caption={t('table.rules.title')} />
</TablePage>
