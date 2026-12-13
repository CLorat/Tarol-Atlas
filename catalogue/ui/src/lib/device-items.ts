// Devices (D-62): the rows of the Devices list, computed over the snapshot like the other lists (landscape.ts says why). A
// device is a single device or a group of identical ones; it shows its firmware with the major's end of support (as a host's
// operating system, D-23), where it is (site, floor or room, segment), what it offers and what reaches it over the links
// (D-63), and the protection needs and recovery objectives it inherits along them (D-11, D-30) as a component does. Pure
// functions, unit-tested in device-items.test.ts. The network devices (firewalls, switches, D-38) are devices.ts.
import type { DeviceArea, DeviceState, DeviceType, TrustLevel } from './api';
import {
    activeEnds,
    heldData,
    protections,
    recoveries,
    support,
    type HeldData,
    type Protection,
    type Recovery,
    type Snapshot,
    type Support,
} from './landscape';

const byText = (a: string, b: string): number => a.localeCompare(b, 'en');
const sorted = (values: Iterable<string>): string[] => [...new Set(values)].sort(byText);

/** One end of a link to or from a device: what is at the other end, how, and the segment it sits in. */
export interface DeviceNeighbour {
    /** `System/component`, or a device's name. */
    readonly label: string;
    readonly kind: string;
    /** The segment the other end sits in; empty where it isn't known. */
    readonly segment: string;
}

export interface DeviceItemRow {
    readonly id: string;
    readonly name: string;
    readonly kind: DeviceType;
    readonly area: DeviceArea;
    /** 1: a single device; more: a group of identical ones. */
    readonly quantity: number;
    readonly grouped: boolean;
    readonly vendor: string;
    readonly model: string;
    /** The firmware's name and major (`Messwerk LX 1`); empty when none is recorded. */
    readonly firmware: string;
    readonly endOfSupport: string | null;
    /** The support of the firmware's major on `today`; `null` without firmware. */
    readonly support: Support | null;
    /** The system it belongs to: its name, empty when none, and its id. */
    readonly system: string;
    readonly systemId: string | null;
    /** The subsystem it is in (D-68): its name, empty for its system's core or no system, and its id. */
    readonly subsystem: string;
    readonly subsystemId: string | null;
    readonly site: string;
    readonly siteId: string | null;
    /** The floor or room at its site. */
    readonly location: string;
    readonly segment: string;
    readonly segmentId: string | null;
    readonly trust: TrustLevel | null;
    readonly patchWindow: string;
    readonly patchWindowId: string | null;
    readonly owner: string;
    readonly ownerId: string | null;
    /** Its active interfaces: `modbus · Modbus/TCP 502/TCP`, sorted. */
    readonly interfaces: readonly string[];
    /** Active links from it to active ends. */
    readonly needs: readonly DeviceNeighbour[];
    /** Active links to it from active ends: what reaches it, and from which segment. */
    readonly neededBy: readonly DeviceNeighbour[];
    /** Its protection needs: its system's, raised by what uses it along the links (no own assessment). */
    readonly protection: Protection;
    /** Its recovery objectives: the strictest of the systems it serves (D-30). */
    readonly recovery: Recovery;
    /** The data categories it holds: its system's and those that reach it along the links (D-35). */
    readonly data: readonly HeldData[];
    readonly state: DeviceState;
}

const emptyNeed = { need: 'Normal', local: false, inherited: 'Normal' } as const;

/** Every device and device group, with its firmware's support on `today` and its links. */
export function deviceItemRows(s: Snapshot, today: string): DeviceItemRow[] {
    const frameworks = new Map(s.frameworks.map((f) => [f.id, f]));
    const systems = new Map(s.systems.map((x) => [x.id, x]));
    const segments = new Map(s.segments.map((x) => [x.id, x]));
    const hosts = new Map(s.hosts.map((h) => [h.id, h]));
    const components = new Map(s.components.map((c) => [c.id, c]));
    const devices = new Map(s.devices.map((d) => [d.id, d]));
    const subsystems = new Map(s.subsystems.map((x) => [x.id, x.name]));
    const live = activeEnds(s);
    const active = s.links.filter((l) => l.state === 'Active' && live.has(l.source) && live.has(l.target));
    const protection = protections(s, systems, active);
    const recovery = recoveries(s, systems, active);
    const held = heldData(s, systems, active);
    const label = (id: string): string => {
        const c = components.get(id);
        if (c) return `${systems.get(c.system)?.name ?? c.system}/${c.name}`;
        return devices.get(id)?.name ?? id;
    };
    // the segment an end sits in: a component's host's, a device's own
    const segmentOf = (id: string): string => {
        const c = components.get(id);
        const at = c ? (c.host ? hosts.get(c.host)?.segment : null) : devices.get(id)?.segment;
        return at ? (segments.get(at)?.name ?? '') : '';
    };
    const neighbour = (id: string, kind: string): DeviceNeighbour => ({
        label: label(id),
        kind,
        segment: segmentOf(id),
    });
    const byLabel = (a: DeviceNeighbour, b: DeviceNeighbour): number => byText(a.label, b.label);
    return s.devices.map((d) => {
        const fw = d.firmware ? frameworks.get(d.firmware) : undefined;
        const major = fw?.majors.find((m) => m.version === d.firmwareVersion);
        const endOfSupport = major?.endOfSupport ?? null;
        const segment = d.segment ? segments.get(d.segment) : undefined;
        return {
            id: d.id,
            name: d.name,
            kind: d.kind,
            area: d.area,
            quantity: d.quantity,
            grouped: d.quantity > 1,
            vendor: d.vendorName ?? '',
            model: d.model ?? '',
            firmware: `${fw?.name ?? d.firmwareName ?? ''} ${d.firmwareVersion ?? ''}`.trim(),
            endOfSupport,
            support: d.firmware ? support(endOfSupport, today) : null,
            system: d.system ? (systems.get(d.system)?.name ?? d.systemName ?? '') : '',
            systemId: d.system,
            subsystem: d.subsystem ? (subsystems.get(d.subsystem) ?? d.subsystemName ?? '') : '',
            subsystemId: d.subsystem,
            site: d.siteName ?? '',
            siteId: d.site,
            location: d.location ?? '',
            segment: segment?.name ?? d.segmentName ?? '',
            segmentId: d.segment,
            trust: segment?.trust ?? null,
            patchWindow: d.patchWindowName ?? '',
            patchWindowId: d.patchWindow,
            owner: d.teamName ?? '',
            ownerId: d.team,
            interfaces: sorted(
                s.interfaces
                    .filter((i) => i.device === d.id && i.state === 'Active')
                    .map(
                        (i) =>
                            `${i.name} · ${i.protocol}${i.port === null ? '' : ` ${String(i.port)}${i.transport ? `/${i.transport.toUpperCase()}` : ''}`}`,
                    ),
            ),
            needs: active
                .filter((l) => l.source === d.id)
                .map((l) => neighbour(l.target, l.kind))
                .sort(byLabel),
            neededBy: active
                .filter((l) => l.target === d.id)
                .map((l) => neighbour(l.source, l.kind))
                .sort(byLabel),
            protection: protection.get(d.id) ?? {
                confidentiality: emptyNeed,
                integrity: emptyNeed,
                availability: emptyNeed,
                servedSystems: [],
                reason: null,
            },
            recovery: recovery.get(d.id) ?? { rto: null, rpo: null },
            data: held.get(d.id) ?? [],
            state: d.state,
        };
    });
}
