// D-28: hosts and what runs on them. Retiring a host can't ask whether applications or data stores still run on it (a
// command asks one list, Tarol-Language 40), and a finding can't ask it either: an application names its hosts in a list (a
// reverse question by a list of references, N-23). So an application or data store in use on a host no longer used is a
// to-do computed here: move it, or the host was retired too early. A host on a retired host is the server's to-do
// (host-on-retired-host, D-31).
import type { ApplicationsRow, DataStoresRow, HostsRow } from './api';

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
