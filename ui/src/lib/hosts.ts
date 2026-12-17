// D-28: hosts and what runs on them. Retiring a host can't ask whether applications or data stores still run on it (a
// command asks one list, Tarol-Language 40), and a finding can't ask it either: an application names its hosts in a list (a
// reverse question by a list of references, N-23). So an application or data store in use on a host no longer used is a
// to-do computed here: move it, or the host was retired too early. A host on a retired host is the server's to-do
// (host-on-retired-host, D-31).
import type { ApplicationsRow, DataStoresRow, EquipmentListRow, HostDependenciesRow, HostsRow } from './api';

/** An application or data store in use on a host that is no longer used, with that host's name. */
export interface OnRetiredHost {
    readonly kind: 'application' | 'store';
    readonly id: string;
    readonly name: string;
    readonly host: string;
}

export function onRetiredHosts(
    hosts: readonly HostsRow[],
    applications: readonly ApplicationsRow[],
    dataStores: readonly DataStoresRow[],
): readonly OnRetiredHost[] {
    const retired = new Map(hosts.filter((h) => h.state === 'Retired').map((h) => [h.id, h.name]));
    const on = (kind: OnRetiredHost['kind'], id: string, name: string, under: readonly string[]) =>
        under.filter((h) => retired.has(h)).map((h) => ({ kind, id, name, host: retired.get(h) ?? '' }));
    return [
        ...applications.filter((a) => a.state === 'InUse').flatMap((a) => on('application', a.id, a.name, a.hosts)),
        ...dataStores.filter((s) => s.state === 'InUse').flatMap((s) => on('store', s.id, s.name, s.hosts)),
    ].sort((a, b) => a.name.localeCompare(b.name) || a.host.localeCompare(b.host));
}

// D-75: a host in use is single-homed for power or for the network when it depends on equipment that supplies it but not
// on both of a redundant pair (a PDU and its partner, a switch and its partner): one failure there stops it. Said here, as a
// finding can't ask through a host's list of equipment (upstream suggestion 75).
/** A host in use that depends on power or network equipment without both of a redundant pair. */
export interface SingleHomed {
    readonly id: string;
    readonly name: string;
    readonly supply: 'Power' | 'Network';
    /** The equipment of that supply it depends on, by name. */
    readonly via: readonly string[];
}

export function singleHomed(
    hosts: readonly HostDependenciesRow[],
    equipment: readonly EquipmentListRow[],
): readonly SingleHomed[] {
    const inUse = new Map(equipment.filter((e) => e.state === 'InUse').map((e) => [e.id, e]));
    const paired = (a: EquipmentListRow, b: EquipmentListRow) => a.redundantWith === b.id || b.redundantWith === a.id;
    const found: SingleHomed[] = [];
    for (const h of hosts.filter((x) => x.state === 'InUse'))
        for (const supply of ['Power', 'Network'] as const) {
            const on = h.dependsOn
                .map((id) => inUse.get(id))
                .filter((e) => e?.supplies === supply) as EquipmentListRow[];
            if (on.length === 0 || on.some((a) => on.some((b) => a !== b && paired(a, b)))) continue;
            found.push({
                id: h.id,
                name: h.name,
                supply,
                via: on.map((e) => e.name).sort((x, y) => x.localeCompare(y)),
            });
        }
    return found.sort((a, b) => a.name.localeCompare(b.name) || a.supply.localeCompare(b.supply));
}
