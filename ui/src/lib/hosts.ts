// D-28: hosts and what runs on them. Retiring a host can't ask whether hosts, applications or data stores still run on it
// (a command asks one list, Tarol-Language 40; an application names its hosts in a list), and adding a host can't check that
// the host it runs on is in use (an optional reference's fields can't be read, Tarol-Language 42). So whatever is in use on
// a host no longer used is a to-do: move it, or the host was retired too early.
import type { ApplicationsRow, DataStoresRow, HostsRow } from './api';

/** Something in use on a host that is no longer used, with that host's name. */
export interface OnRetiredHost {
    readonly kind: 'host' | 'application' | 'store';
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
        ...hosts
            .filter((h) => h.state === 'InUse')
            .flatMap((h) => on('host', h.id, h.name, h.runsOn === null ? [] : [h.runsOn])),
        ...applications.filter((a) => a.state === 'InUse').flatMap((a) => on('application', a.id, a.name, a.hosts)),
        ...dataStores.filter((s) => s.state === 'InUse').flatMap((s) => on('store', s.id, s.name, s.hosts)),
    ].sort((a, b) => a.name.localeCompare(b.name) || a.host.localeCompare(b.host));
}
