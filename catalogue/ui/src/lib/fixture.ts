// Builders for the unit tests' snapshots (test-only; nothing in the app imports it).
import type { Snapshot } from './landscape';
import type {
    AccountsRow,
    CertificatesRow,
    ClientNetworksRow,
    ComponentsRow,
    DevicesRow,
    FrameworksRow,
    FrameworkId,
    HostId,
    DeviceConnectionsRow,
    HaGroupsRow,
    HostsRow,
    NetworkDevicesRow,
    IdentityProvidersRow,
    MaintenanceWindowsRow,
    InterfacesRow,
    LinksRow,
    SegmentsRow,
    SignInsRow,
    SiteConnectionsRow,
    SitesRow,
    SoftwareSystemId,
    SubsystemsRow,
    SystemsRow,
    VendorId,
    VendorsRow,
    WirelessNetworksRow,
    TeamsRow,
} from './api';

const sys = (id: string) => id as SoftwareSystemId;
const fw = (id: string) => id as FrameworkId;
export const component = (
    id: string,
    system: string,
    kind: ComponentsRow['kind'],
    uses: [string, string][] = [],
    state: ComponentsRow['state'] = 'Active',
): ComponentsRow => ({
    id,
    system: sys(system),
    name: id,
    kind,
    frameworks: uses.map(([framework, major]) => ({ framework: fw(framework), major })),
    usesFrameworks: uses.map(([framework]) => framework),
    documentation: [],
    confidentiality: null,
    integrity: null,
    availability: null,
    assessmentReason: null,
    vendor: null,
    host: null,
    decommissionOn: null,
    subsystem: null,
    state,
    // the condition columns the rollups of the Systems, Vendors, Hosts and Subsystems lists count by (generated, Tarol-Language
    // D-50), and the ones RetireSystem's, DecommissionHost's and RetireSubsystem's guards count by (D-58)
    systemsComponentsWhere: state === 'Active',
    subsystemsComponentsWhere: state === 'Active',
    retireSubsystemNoActiveComponentsWhere: state === 'Active',
    vendorsMakesComponentsWhere: state === 'Active',
    hostsComponentsWhere: state === 'Active',
    retireSystemComponentsDecommissionedWhere: state === 'Active',
    decommissionHostNoActiveComponentsWhere: state === 'Active',
});
/** A link to the interface `<target>:<at>` (see {@link offered}). */
export const link = (
    source: string,
    target: string,
    kind: LinksRow['kind'],
    state: LinksRow['state'] = 'Active',
    at = 'api',
): LinksRow => ({
    id: `${source}>${target}`,
    source: source,
    target: target,
    sourceComponent: source,
    sourceDevice: null,
    targetComponent: target,
    targetDevice: null,
    interface: `${target}:${at}`,
    kind,
    purpose: null,
    authentication: null,
    account: null,
    state,
    interfaceName: at,
    protocol: 'HTTPS',
    port: 443,
    transport: 'Tcp',
});
/** The interface `<component>:<name>`. */
export const offered = (component: string, name = 'api', state: InterfacesRow['state'] = 'Active'): InterfacesRow => ({
    id: `${component}:${name}`,
    name,
    offeredBy: component,
    component,
    device: null,
    protocol: 'HTTPS',
    port: 443,
    transport: 'Tcp',
    exposure: null,
    state,
    devicesInterfacesWhere: state === 'Active',
    decommissionDeviceNoActiveInterfacesWhere: state === 'Active',
});
export const framework = (id: string, name: string, majors: [string, string | null][]): FrameworksRow => ({
    id,
    name,
    category: 'Runtime',
    majors: majors.map(([version, endOfSupport]) => ({ version, endOfSupport })),
});

export const system = (
    id: string,
    name: string,
    state: SystemsRow['state'] = 'Live',
    more: Partial<SystemsRow> = {},
): SystemsRow => ({
    id,
    name,
    team: null,
    documentation: [],
    drSite: null,
    standby: null,
    redundancy: null,
    monitoringTool: null,
    monitoringUrl: null,
    centralLogging: null,
    siem: null,
    alertTeam: null,
    supportHours: null,
    osPatchedBy: null,
    middlewarePatchedBy: null,
    applicationPatchedBy: null,
    goLiveOn: null,
    sunsetOn: null,
    retireOn: null,
    liveSince: null,
    sunsetSince: null,
    reviewCampaign: null,
    underReview: false,
    confirmedInReview: false,
    declinedInReview: false,
    reviewStatus: null,
    lastReviewedOn: null,
    lastReviewedBy: null,
    declineReason: null,
    environment: 'Production',
    dataClassification: null,
    dataCategories: [],
    regimes: [],
    confidentiality: 'Normal',
    integrity: 'Normal',
    availability: 'Normal',
    recoveryTime: null,
    recoveryPoint: null,
    vendor: null,
    supportBy: [],
    state,
    regimesSystemsWhere: state !== 'Retired',
    teamsSystemsWhere: state !== 'Retired',
    disbandTeamOwnsNoSystemsWhere: state !== 'Retired',
    vendorsMakesSystemsWhere: state !== 'Retired',
    vendorsSupportsWhere: state !== 'Retired',
    ...more,
});
/** A subsystem of a system (D-66); its team's name rides along as the list's copy. */
export const subsystem = (
    id: string,
    system: string,
    name: string,
    state: SubsystemsRow['state'] = 'Active',
    more: Partial<SubsystemsRow> = {},
): SubsystemsRow => ({
    id,
    name,
    system,
    team: null,
    description: null,
    state,
    systemsSubsystemsWhere: state === 'Active',
    ...more,
});
/** The component placed in a subsystem (D-67). */
export const inPart = (c: ComponentsRow, part: string): ComponentsRow => ({ ...c, subsystem: part });
export const account = (
    id: string,
    system: string | null,
    kind: AccountsRow['kind'] = 'Service',
    more: Partial<AccountsRow> = {},
): AccountsRow => ({
    id,
    name: id,
    kind,
    system,
    identityProvider: null,
    team: null,
    credential: 'Password',
    certificate: null,
    rotationDays: null,
    rotatedOn: null,
    state: 'Active',
    certificatesAccountsWhere: more.state !== 'Disabled',
    ...more,
});
export const certificate = (
    id: string,
    expires: string,
    installedOn: string[],
    more: Partial<CertificatesRow> = {},
): CertificatesRow => ({
    id,
    subject: id,
    kind: 'Server',
    issuer: null,
    expires,
    renewal: 'Manual',
    team: null,
    installedOn,
    state: 'Active',
    ...more,
});
export const vendor = (id: string, roles: VendorsRow['roles'], more: Partial<VendorsRow> = {}): VendorsRow => ({
    id,
    name: id,
    roles,
    team: null,
    contractEnds: null,
    notice: null,
    dpa: false,
    certifications: [],
    state: 'Active',
    ...more,
});
export const vendorId = (id: string): VendorId => id as VendorId;
/** A host; `os` is a framework's id and the major it runs. */
export const host = (
    id: string,
    os: [string, string] | null = null,
    state: HostsRow['state'] = 'Active',
    more: Partial<HostsRow> = {},
): HostsRow => ({
    id,
    name: id,
    kind: 'Virtual',
    operatingSystem: os ? os[0] : null,
    osVersion: os ? os[1] : null,
    team: null,
    site: null,
    segment: null,
    patchWindow: null,
    decommissionOn: null,
    connectedTo: null,
    state,
    // the condition columns the Sites and Segments lists' rollups and CloseSite's and RetireSegment's guards count by
    // (generated, D-50, D-58)
    sitesHostsWhere: state === 'Active',
    closeSiteNoActiveHostsWhere: state === 'Active',
    segmentsHostsWhere: state === 'Active',
    retireSegmentNoActiveHostsWhere: state === 'Active',
    maintenanceWindowsHostsWhere: state === 'Active',
    retireMaintenanceWindowNoActiveHostsWhere: state === 'Active',
    ...more,
});
export const hostId = (id: string): HostId => id as HostId;
/** A site (D-24). */
export const site = (id: string, kind: SitesRow['kind'] = 'DataCentre', more: Partial<SitesRow> = {}): SitesRow => ({
    id,
    name: id,
    kind,
    location: null,
    provider: null,
    team: null,
    state: 'Active',
    ...more,
});
/** A connection between the sites `site` and `peer` (D-24). */
export const siteConnection = (
    id: string,
    site: string,
    peer: string,
    more: Partial<SiteConnectionsRow> = {},
): SiteConnectionsRow => ({
    id,
    name: id,
    kind: 'SiteToSiteVpn',
    site,
    peer,
    provider: null,
    bandwidth: null,
    redundant: false,
    contractId: null,
    contractEnds: null,
    siteDevice: null,
    peerDevice: null,
    state: 'Active',
    ...more,
});
/** A segment (D-25) of a trust level. */
export const segment = (id: string, trust: SegmentsRow['trust'], more: Partial<SegmentsRow> = {}): SegmentsRow => ({
    id,
    name: id,
    trust,
    vlan: null,
    cidrs: [],
    site: null,
    team: null,
    state: 'Active',
    ...more,
});
/** A client network (D-26) arriving at `segment`, reaching the segments and systems named. */
export const clientNetwork = (
    id: string,
    trust: ClientNetworksRow['trust'],
    mfa: boolean,
    reaches: { segments?: string[]; systems?: string[] },
    more: Partial<ClientNetworksRow> = {},
): ClientNetworksRow => ({
    id,
    name: id,
    trust,
    pool: [],
    site: 'site',
    segment: 'gateway',
    mfa,
    identityProvider: null,
    reachesSegments: reaches.segments ?? [],
    reachesSystems: reaches.systems ?? [],
    provider: null,
    clients: null,
    team: null,
    gatewayDevice: null,
    state: 'Active',
    ...more,
});
/** An identity provider (D-29). */
export const identityProvider = (
    id: string,
    kind: IdentityProvidersRow['kind'] = 'ActiveDirectory',
    more: Partial<IdentityProvidersRow> = {},
): IdentityProvidersRow => ({
    id,
    name: id,
    kind,
    product: null,
    domain: null,
    site: null,
    cloud: false,
    mfa: false,
    syncedFrom: [],
    trusts: [],
    team: null,
    state: 'Active',
    ...more,
});
/** A way in to `system` through `provider` (D-31). */
export const signIn = (id: string, system: string, provider: string, more: Partial<SignInsRow> = {}): SignInsRow => ({
    id,
    system,
    identityProvider: provider,
    users: 'Staff',
    protocol: 'Oidc',
    sso: true,
    mfa: false,
    provisioning: null,
    local: false,
    state: 'Active',
    retireIdentityProviderNoActiveSignInsWhere: true,
    ...more,
});
/** A patch window (D-32): weekly by default. */
export const maintenanceWindow = (id: string, more: Partial<MaintenanceWindowsRow> = {}): MaintenanceWindowsRow => ({
    id,
    name: id,
    frequency: 'Weekly',
    weekday: 'Tuesday',
    week: null,
    offsetDays: null,
    start: '22:00',
    hours: 4,
    timeZone: 'Europe/Berlin',
    team: null,
    state: 'Active',
    ...more,
});
/** A snapshot with no rows; a test spreads it and sets the lists it needs. */
export const emptySnapshot: Snapshot = {
    systems: [],
    components: [],
    frameworks: [],
    interfaces: [],
    links: [],
    accounts: [],
    certificates: [],
    vendors: [],
    hosts: [],
    sites: [],
    siteConnections: [],
    segments: [],
    clientNetworks: [],
    identityProviders: [],
    signIns: [],
    maintenanceWindows: [],
    regimes: [],
    retentions: [],
    networkDevices: [],
    deviceConnections: [],
    wirelessNetworks: [],
    devices: [],
    haGroups: [],
    subsystems: [],
    teams: [],
    people: [],
    notes: [],
    backups: [],
    reviewCampaigns: [],
};

/** A network device (D-38) of a kind. */
export const device = (
    id: string,
    kind: NetworkDevicesRow['kind'] = 'Firewall',
    more: Partial<NetworkDevicesRow> = {},
): NetworkDevicesRow => ({
    id,
    name: id,
    kind,
    vendor: null,
    product: null,
    operatingSystem: null,
    osVersion: null,
    team: null,
    site: null,
    managementSegment: null,
    patchWindow: null,
    supportBy: null,
    haGroup: null,
    haRole: null,
    separates: [],
    state: 'Active',
    // the condition columns the HA groups list's rollup and DissolveHaGroup's guard count by (generated, D-50, D-58)
    haGroupsMembersWhere: (more.state ?? 'Active') === 'Active',
    dissolveHaGroupNoActiveMembersWhere: (more.state ?? 'Active') === 'Active',
    ...more,
});
/** An HA group (D-39). */
export const haGroup = (
    id: string,
    mode: HaGroupsRow['mode'] = 'ActivePassive',
    more: Partial<HaGroupsRow> = {},
): HaGroupsRow => ({
    id,
    name: id,
    mode,
    team: null,
    state: 'Active',
    ...more,
});
/** A connection from `device` to `peer` (D-40). */
export const deviceConnection = (
    device: string,
    peer: string,
    kind: DeviceConnectionsRow['kind'] = 'Uplink',
    more: Partial<DeviceConnectionsRow> = {},
): DeviceConnectionsRow => ({
    id: `${device}>${peer}`,
    device,
    peer,
    kind,
    speed: null,
    redundant: false,
    ports: null,
    state: 'Active',
    ...more,
});

/** A wireless network (D-41): its SSID is its id. */
export const wireless = (
    id: string,
    security: WirelessNetworksRow['security'],
    segment: string,
    reaches: { segments?: string[]; systems?: string[] } = {},
    more: Partial<WirelessNetworksRow> = {},
): WirelessNetworksRow => ({
    id,
    ssid: id,
    purpose: 'Corporate',
    security,
    identityProvider: null,
    segment,
    trust: 'Internal',
    sites: [],
    controller: null,
    cloudController: null,
    reachesSegments: reaches.segments ?? [],
    reachesSystems: reaches.systems ?? [],
    team: null,
    state: 'Active',
    ...more,
});

/** A team with no members (D-42). */
export const team = (id: string, name: string = id, more: Partial<TeamsRow> = {}): TeamsRow => ({
    id,
    name,
    mail: null,
    chat: null,
    phone: null,
    onCall: null,
    onCallSchedule: null,
    members: [],
    state: 'Active',
    ...more,
});
/** A device or device group (D-62): `quantity` 1 is a single device. */
export const thing = (
    id: string,
    kind: DevicesRow['kind'],
    quantity = 1,
    more: Partial<DevicesRow> = {},
): DevicesRow => ({
    id,
    name: id,
    kind,
    quantity,
    vendor: null,
    model: null,
    firmware: null,
    firmwareVersion: null,
    team: null,
    system: null,
    subsystem: null,
    site: null,
    location: null,
    segment: null,
    patchWindow: null,
    state: 'Active',
    area:
        kind === 'Printer'
            ? 'Printing'
            : kind === 'BadgeReader' || kind === 'Iot'
              ? 'Iot'
              : kind === 'Other'
                ? 'Other'
                : 'Ot',
    ...more,
});
/** A device's interface `<device>:<name>` (D-63). */
export const deviceOffered = (device: string, name = 'modbus', port = 502): InterfacesRow => ({
    ...offered(device, name),
    component: null,
    device,
    protocol: 'Modbus/TCP',
    port,
});
/** A link whose ends may be devices (D-63): `devices` names the ends that are. */
export const deviceLink = (
    source: string,
    target: string,
    kind: LinksRow['kind'],
    devices: readonly string[],
    at = 'modbus',
): LinksRow => ({
    ...link(source, target, kind, 'Active', at),
    sourceComponent: devices.includes(source) ? null : source,
    sourceDevice: devices.includes(source) ? source : null,
    targetComponent: devices.includes(target) ? null : target,
    targetDevice: devices.includes(target) ? target : null,
    protocol: 'Modbus/TCP',
    port: 502,
});
