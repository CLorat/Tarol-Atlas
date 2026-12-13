// Wireless networks (D-41, ADR-006 E-32): the rows of the Wireless list, computed over the snapshot like the other lists
// (landscape.ts says why). An SSID drops its clients into a segment and, like a client network (D-26), may reach the segments
// and systems it names; its row lists that reach, the highest protection need in it and the very-high components, so "what can
// the guest Wi-Fi reach?" and "which wireless networks reach very-high protection needs?" are columns. A shared password
// (WPA2/WPA3-Personal) and an open network are columns too, never findings (D-22). No access points, no RF planning. Pure,
// unit-tested in wireless.test.ts.
import type { ProtectionNeed, TrustLevel, WirelessNetworkState, WirelessPurpose, WirelessSecurity } from './api';
import type { Snapshot } from './landscape';
import { reachedNeeds, wirelessReach } from './network';

const byText = (a: string, b: string): number => a.localeCompare(b, 'en');
const sorted = (values: Iterable<string>): string[] => [...new Set(values)].sort(byText);

/** How its clients sign in: through an identity provider, with one shared password, or on an open network. */
export type WirelessAccess = 'enterprise' | 'shared' | 'open';

export const accessOf = (security: WirelessSecurity): WirelessAccess =>
    security === 'Wpa3Personal' || security === 'Wpa2Personal'
        ? 'shared'
        : security === 'OpenCaptivePortal'
          ? 'open'
          : 'enterprise';

export interface WirelessRow {
    readonly id: string;
    readonly ssid: string;
    readonly purpose: WirelessPurpose;
    readonly security: WirelessSecurity;
    readonly access: WirelessAccess;
    readonly identityProvider: string;
    readonly identityProviderId: string | null;
    readonly segment: string;
    readonly segmentId: string;
    readonly trust: TrustLevel;
    /** The sites it is broadcast at, sorted. */
    readonly sites: readonly string[];
    /** Its controller: a wireless controller's name or a cloud vendor's; empty when not recorded. */
    readonly controller: string;
    /** The owner team (D-43): its name, empty when none is recorded, and its id. */
    readonly owner: string;
    readonly ownerId: string | null;
    readonly state: WirelessNetworkState;
    readonly reachesSegments: readonly string[];
    readonly reachesSystems: readonly string[];
    /** The systems of what it may reach, sorted, and their ids (for "Show on map"). */
    readonly systems: readonly string[];
    readonly systemIds: readonly string[];
    /** The highest protection need among what it may reach; `null` when it reaches nothing. */
    readonly highest: ProtectionNeed | null;
    readonly veryHigh: readonly string[];
}

/** Every wireless network, with what it may reach. */
export function wirelessRows(s: Snapshot): WirelessRow[] {
    const systemNames = new Map(s.systems.map((x) => [x.id, x.name]));
    const segmentNames = new Map(s.segments.map((x) => [x.id, x.name]));
    const siteNames = new Map(s.sites.map((x) => [x.id, x.name]));
    const providerNames = new Map(s.identityProviders.map((x) => [x.id, x.name]));
    const deviceNames = new Map(s.networkDevices.map((x) => [x.id, x.name]));
    const vendorNames = new Map(s.vendors.map((x) => [x.id, x.name]));
    const reach = wirelessReach(s);
    const reached = reachedNeeds(s);
    return s.wirelessNetworks.map((n) => ({
        id: n.id,
        ssid: n.ssid,
        purpose: n.purpose,
        security: n.security,
        access: accessOf(n.security),
        identityProvider: n.identityProvider
            ? (providerNames.get(n.identityProvider) ?? n.identityProviderName ?? '')
            : '',
        identityProviderId: n.identityProvider,
        segment: segmentNames.get(n.segment) ?? n.segmentName ?? '',
        segmentId: n.segment,
        trust: n.trust,
        sites: sorted(n.sites.map((x) => siteNames.get(x) ?? x)),
        controller: n.controller
            ? (deviceNames.get(n.controller) ?? n.controllerName ?? '')
            : n.cloudController
              ? (vendorNames.get(n.cloudController) ?? n.cloudControllerName ?? '')
              : '',
        owner: n.teamName ?? '',
        ownerId: n.team,
        state: n.state,
        reachesSegments: sorted(n.reachesSegments.map((x) => segmentNames.get(x) ?? x)),
        reachesSystems: sorted(n.reachesSystems.map((x) => systemNames.get(x) ?? x)),
        ...reached(reach.get(n.id)),
    }));
}
