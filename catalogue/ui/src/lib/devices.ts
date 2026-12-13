// Network devices (D-38) and their HA groups (D-39): the rows of the Network devices and HA groups lists, computed over the
// snapshot like the other lists (landscape.ts says why). A device shows its operating system with its major's end of
// support (as a host's, D-23), its HA group and role, what ends on it (site connections, client networks) and how many
// required openings pass it (D-28). An HA group shows its members and whether they share one patch window or one site: a
// column, never a finding (D-22). Pure functions, unit-tested in devices.test.ts.
import type { DeviceKind, HaGroupState, HaMode, HaRole, NetworkDeviceState } from './api';
import { support, type Snapshot, type Support } from './landscape';
import { openingRows, type OpeningRow } from './openings';

const byText = (a: string, b: string): number => a.localeCompare(b, 'en');
const sorted = (values: Iterable<string>): string[] => [...new Set(values)].sort(byText);

export interface DeviceRow {
    readonly id: string;
    readonly name: string;
    readonly kind: DeviceKind;
    readonly vendor: string;
    readonly product: string;
    /** The operating system's name and major (`FortiOS 7.4`); empty when none is recorded. */
    readonly os: string;
    readonly endOfSupport: string | null;
    readonly support: Support | null;
    readonly site: string;
    readonly siteId: string | null;
    readonly managementSegment: string;
    readonly patchWindow: string;
    readonly supportBy: string;
    readonly haGroup: string;
    readonly haGroupId: string | null;
    readonly haMode: HaMode | null;
    readonly haRole: HaRole | null;
    /** A firewall's separated segments, by name. */
    readonly separates: readonly string[];
    /** The site connections and client networks that end on it, by name. */
    readonly endsHere: readonly string[];
    /** The required openings that pass it (alone or as a member of its HA group). */
    readonly openings: number;
    /** The owner team (D-43): its name, empty when none is recorded, and its id. */
    readonly owner: string;
    readonly ownerId: string | null;
    readonly state: NetworkDeviceState;
}

export interface HaGroupRow {
    readonly id: string;
    readonly name: string;
    readonly mode: HaMode;
    /** Its active members and their roles, by name. */
    readonly members: readonly { readonly name: string; readonly role: HaRole | null }[];
    readonly sites: readonly string[];
    readonly patchWindows: readonly string[];
    /** Two or more active members, all patched in the same window: they may go down together. */
    readonly sharesWindow: boolean;
    /** Two or more active members, all at one site. */
    readonly sharesSite: boolean;
    /** The owner team (D-43): its name, empty when none is recorded, and its id. */
    readonly owner: string;
    readonly ownerId: string | null;
    readonly state: HaGroupState;
}

/** The openings that pass each device, by the device's id. */
export function openingsByDevice(rows: readonly OpeningRow[]): Map<string, number> {
    const out = new Map<string, number>();
    for (const r of rows) for (const p of r.through) for (const d of p.devices) out.set(d, (out.get(d) ?? 0) + 1);
    return out;
}

/** Every network device, with its operating system's support on `today`, its group and what ends on and passes it. */
export function deviceRows(s: Snapshot, today: string): DeviceRow[] {
    const frameworks = new Map(s.frameworks.map((f) => [f.id, f]));
    const segments = new Map(s.segments.map((x) => [x.id, x.name]));
    const groups = new Map(s.haGroups.map((g) => [g.id, g]));
    const passes = openingsByDevice(openingRows(s));
    return s.networkDevices.map((d) => {
        const os = d.operatingSystem ? frameworks.get(d.operatingSystem) : undefined;
        const major = os?.majors.find((m) => m.version === d.osVersion);
        const endOfSupport = major?.endOfSupport ?? null;
        const g = d.haGroup ? groups.get(d.haGroup) : undefined;
        return {
            id: d.id,
            name: d.name,
            kind: d.kind,
            vendor: d.vendorName ?? '',
            product: d.product ?? '',
            os: `${os?.name ?? d.operatingSystemName ?? ''} ${d.osVersion ?? ''}`.trim(),
            endOfSupport,
            support: d.operatingSystem ? support(endOfSupport, today) : null,
            site: d.siteName ?? '',
            siteId: d.site,
            managementSegment: d.managementSegmentName ?? '',
            patchWindow: d.patchWindowName ?? '',
            supportBy: d.supportName ?? '',
            haGroup: g?.name ?? d.haGroupName ?? '',
            haGroupId: d.haGroup,
            haMode: g?.mode ?? null,
            haRole: d.haRole,
            separates: sorted(d.separates.map((x) => segments.get(x) ?? x)),
            endsHere: sorted([
                ...s.siteConnections
                    .filter((c) => c.state === 'Active' && (c.siteDevice === d.id || c.peerDevice === d.id))
                    .map((c) => c.name),
                ...s.clientNetworks.filter((n) => n.state === 'Active' && n.gatewayDevice === d.id).map((n) => n.name),
            ]),
            openings: passes.get(d.id) ?? 0,
            owner: d.teamName ?? '',
            ownerId: d.team,
            state: d.state,
        };
    });
}

/** Every HA group, with its active members and whether they share a patch window or a site. */
export function haGroupRows(s: Snapshot): HaGroupRow[] {
    return s.haGroups.map((g) => {
        const members = s.networkDevices.filter((d) => d.haGroup === g.id && d.state === 'Active');
        const windows = members.map((d) => d.patchWindowName ?? '');
        const sites = members.map((d) => d.siteName ?? '');
        const all = (values: readonly string[]): boolean =>
            values.length >= 2 && values.every((v) => v !== '' && v === values[0]);
        return {
            id: g.id,
            name: g.name,
            mode: g.mode,
            members: members.map((d) => ({ name: d.name, role: d.haRole })).sort((a, b) => byText(a.name, b.name)),
            sites: sorted(sites.filter((x) => x !== '')),
            patchWindows: sorted(windows.filter((x) => x !== '')),
            sharesWindow: all(windows),
            sharesSite: all(sites),
            owner: g.teamName ?? '',
            ownerId: g.team,
            state: g.state,
        };
    });
}
