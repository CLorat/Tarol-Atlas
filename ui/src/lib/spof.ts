// D-102: the network's single points of failure, worked out from the lists: they compare rows across sites and devices, which
// a finding can't (upstream suggestion 75). A site with one WAN link in use; a site whose WAN links all end at one device that
// has no redundant partner (D-75); a device that routes segments in use and has no partner. A site without WAN links is left
// alone (not every site reaches the outside on its own).
import type { EquipmentListRow, SegmentRoutingRow, SitesRow, WanLinksRow } from './api';

type Wan = Pick<WanLinksRow, 'id' | 'name' | 'site' | 'router' | 'state'>;
type Routed = Pick<SegmentRoutingRow, 'id' | 'name' | 'routedBy' | 'state'>;
type Device = Pick<EquipmentListRow, 'id' | 'name' | 'redundantWith' | 'state'>;
type Place = Pick<SitesRow, 'id' | 'name'>;

export type Spof =
    | { readonly kind: 'single-wan'; readonly site: Place; readonly link: string }
    | { readonly kind: 'wan-one-device'; readonly site: Place; readonly device: Place }
    | { readonly kind: 'routes-alone'; readonly device: Place; readonly segments: readonly string[] };

export interface SpofInput {
    readonly wanLinks: readonly Wan[];
    readonly segments: readonly Routed[];
    readonly equipment: readonly Device[];
    readonly sites: readonly Place[];
}

export function singlePoints(input: SpofInput): readonly Spof[] {
    const devices = new Map(input.equipment.filter((e) => e.state !== 'Retired').map((e) => [e.id, e]));
    const paired = (id: string) =>
        devices.get(id)?.redundantWith != null ||
        input.equipment.some((e) => e.state !== 'Retired' && e.redundantWith === id);
    const name = (id: string): Place => ({ id, name: devices.get(id)?.name ?? id });
    const found: Spof[] = [];
    const bySite = new Map<string, Wan[]>();
    for (const w of input.wanLinks.filter((x) => x.state === 'Active'))
        bySite.set(w.site, [...(bySite.get(w.site) ?? []), w]);
    for (const site of [...input.sites].sort((a, b) => a.name.localeCompare(b.name))) {
        const links = bySite.get(site.id) ?? [];
        if (links.length === 1 && links[0] !== undefined) found.push({ kind: 'single-wan', site, link: links[0].name });
        const ends = new Set(links.map((l) => l.router));
        const only = [...ends][0];
        if (links.length > 1 && ends.size === 1 && only != null && !paired(only))
            found.push({ kind: 'wan-one-device', site, device: name(only) });
    }
    const routes = new Map<string, string[]>();
    for (const s of input.segments.filter((x) => x.state === 'Active' && x.routedBy !== null))
        routes.set(s.routedBy ?? '', [...(routes.get(s.routedBy ?? '') ?? []), s.name]);
    for (const [device, segments] of [...routes].sort((a, b) => name(a[0]).name.localeCompare(name(b[0]).name)))
        if (devices.has(device) && !paired(device))
            found.push({
                kind: 'routes-alone',
                device: name(device),
                segments: segments.sort((a, b) => a.localeCompare(b)),
            });
    return found;
}
