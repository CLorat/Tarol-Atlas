using System.Security.Cryptography;
using System.Text;
using System.Text.Json.Nodes;
using Tarol.Changes;
using Tarol.Options;
using Tarol.StronglyTypedId;

namespace Atlas.Hosting.Glpi;

/// <summary>
/// One Atlas item as GLPI should hold it (D-47): its key on the <see cref="GlpiLink"/>, the GLPI type and route, the fields
/// Atlas writes and the fields that name other Atlas items (resolved to their GLPI ids during the run). Atlas writes only
/// these fields; whatever else GLPI holds on the item stays GLPI's. A Location or a Group of the same name under the same
/// parent is taken for the item's twin (a to-do, D-48, D-49), and the first runs keyed a Location by its code (D-48).
/// </summary>
public sealed record GlpiItem(
    string Key, string Name, Option<Id<Site>> Site, Option<Id<Space>> Space, string Type, string Route, JsonObject Fields,
    IReadOnlyList<GlpiReference> References, IReadOnlyList<GlpiTerm>? Terms = null, GlpiInstall? Install = null,
    IReadOnlyDictionary<string, string>? OlderNames = null, string? SupplierKey = null, IReadOnlyList<string>? OlderUpdates = null,
    string? InfocomSupplierKey = null, IReadOnlyList<string>? Appliances = null, IReadOnlyList<string>? Covers = null,
    string? Criticality = null, Guid? HoldersOf = null, IReadOnlyList<string>? Impacts = null, IReadOnlyList<string>? ImpactedBy = null,
    bool? Planned = null, string? ClusterKey = null, bool OlderOnly = false, GlpiNetwork? Network = null, int? PortSpeed = null,
    IReadOnlyList<GlpiPortVlan>? PortVlans = null, GlpiConnection? Connection = null)
{
    // OlderOnly: a type the newer API has no route for (a VLAN, an IP network, a network port, D-97): read, added and changed
    // through the older API only.
    // Network: an IP network's address and gateway (D-97), set by a change after it is added: GLPI 12.0.3's older API drops
    // the network on an add.
    // PortSpeed: a network port's speed in Mbit/s, on its Ethernet part (NetworkPortEthernet). PortVlans: the VLANs on the port,
    // tagged on a trunk; exactly these (the port is Atlas's). Connection: the port at the link's other end it is connected to
    // (NetworkPort_NetworkPort), or disconnected from once the link is removed (D-97).
    // ClusterKey: the virtualization cluster whose GLPI Cluster holds this server's Computer as an item (Item_Cluster, through
    // the older API: the newer one has no route for a Cluster's items), D-70.
    // Planned: true for a planned host, device, application or system, which gets a Change in GLPI for IT to put it into use;
    // false for one of those kinds no longer planned; none for the other kinds (D-69).
    // Impacts: the items this one affects when it fails, ImpactedBy: those that affect it; GLPI's impact analysis
    // (ImpactRelation, through the older API: the newer one has no route for it), docs/glpi-processes.md.
    // HoldersOf: the role whose holders the sync counts in this Group, read back through the older API (D-58 R-4, R-5).
    // Criticality: the business criticality in its financial information (Infocom), by name (D-57).
    // Appliances: the systems whose Appliance holds the item (Appliance_Item, through the older API, D-45, D-56).
    // Covers: the Atlas items a contract covers, each linked to it through the newer API (D-56).
    // InfocomSupplierKey: the vendor whose Supplier is the item's supplier in its financial information (Infocom, D-55).
    // OlderUpdates: fields the newer API can't change on this type, changed through the older one (a Software's
    // group_tech, D-54); they go away once GLPI's newer API can.
    // OlderNames: a plain field under another name in the older API (a contract's date_begin is begin_date there).
    // SupplierKey: the vendor whose Supplier the item (a contract) is linked to, through the older API (D-45).

    /// <summary>The fields that name an entry of a GLPI list (a type, a maker, a model, a status) by its name.</summary>
    public IReadOnlyList<GlpiTerm> Vocabulary => Terms ?? [];

    /// <summary>The Atlas key of the item it sits under, if it names one.</summary>
    public string? ParentKey => References.FirstOrDefault(r => r.Field == "parent")?.Key;

    /// <summary>A Location: keyed by its code before D-48.</summary>
    public bool IsLocation => Type == GlpiMappings.Location;

    /// <summary>
    /// Shown by name in GLPI's dropdowns, so one of the same name under the same parent is a twin: GLPI refuses a second
    /// Location (with a 500), and a second Group would be two of a name to choose from.
    /// </summary>
    public bool IsNamedInDropdowns => Type is GlpiMappings.Location or GlpiMappings.Group;

    /// <summary>
    /// Without a trash in GLPI, so the clean-up gives a stale one of the same name (and parent) the current Atlas id instead (D-94):
    /// a Location, a Group, and a VLAN or IP network (D-97; GLPI refuses a second IP network of the same address).
    /// </summary>
    public bool IsRekeyedByName => IsNamedInDropdowns || Type is GlpiMappings.Vlan or GlpiMappings.IpNetwork;
}

/// <summary>
/// A field of a GLPI item that names another Atlas item: in the newer API <c>{"id": …}</c> under <paramref name="Field"/>,
/// in the older API the plain id under <paramref name="OlderField"/>; <paramref name="What"/> names it in a to-do.
/// </summary>
/// <remarks>
/// <paramref name="Many"/>: a list of plain ids (<c>group_tech</c>). <paramref name="TypeField"/>: a plain id whose item type
/// goes into that field (a database instance's <c>itemtype</c> and <c>items_id</c>).
/// </remarks>
public sealed record GlpiReference(string Field, string OlderField, string Key, string What, bool Many = false, string? TypeField = null);

/// <summary>
/// A software's version in GLPI and its installation on the Computers of the hosts it runs on (D-51); installed once, never
/// uninstalled by the sync.
/// </summary>
public sealed record GlpiInstall(string Version, IReadOnlyList<string> HostKeys);

/// <summary>
/// A field of a GLPI item that names an entry of one of GLPI's lists (<paramref name="Route"/>, e.g. a computer type) by
/// its name; the sync finds the entry by name and adds it when GLPI lacks it, unless it is one <c>provision.php</c> sets up
/// (<paramref name="Adds"/> false: the statuses Planned, Operational and Decommissioned, visible on the right item types only when set up there).
/// </summary>
public sealed record GlpiTerm(string Field, string OlderField, string Route, string Name, string What, bool Adds = true);

/// <summary>The Change in GLPI a planned item waits for (D-69): its id, its status by GLPI's name, and whether it is done.</summary>
public sealed record GlpiChange(long Id, string Status, bool Done);

/// <summary>An IP network's address in CIDR notation and its gateway (D-97).</summary>
public sealed record GlpiNetwork(string Cidr, string? Gateway);

/// <summary>A VLAN on a network port (D-97), by its segment's key; tagged on a trunk.</summary>
public sealed record GlpiPortVlan(string VlanKey, bool Tagged);

/// <summary>The port a network port is connected to (D-97), by its key; <paramref name="Connected"/> false once the link is removed.</summary>
public sealed record GlpiConnection(string PortKey, bool Connected);

/// <summary>What a run found: items now in GLPI (written or already the same), differing, refused.</summary>
public sealed record GlpiSyncCounts(int InSync, int Differs, int Refused);

/// <summary>
/// How Atlas's items become GLPI's (docs/glpi-mapping.md, D-46 … D-48). Each item carries its key as
/// <c>atlas:&lt;kind&gt;:&lt;id&gt;</c> in the Fields plugin's field Atlas id, where the sync finds it again; an ended item gets
/// "Ended in Atlas." in its comment, since a GLPI Location has no status (G-4).
/// </summary>
public static class GlpiMappings
{
    /// <summary>GLPI's item type for sites and spaces.</summary>
    public const string Location = "Location";

    /// <summary>GLPI's item type for teams (D-49).</summary>
    public const string Group = "Group";

    /// <summary>GLPI's item types for hosts and devices (D-50).</summary>
    public const string Computer = "Computer", Cluster = "Cluster", Peripheral = "Peripheral";

    /// <summary>
    /// GLPI's item types for equipment (D-74): its network devices and PDUs, and the asset type Equipment that
    /// <c>provision.php</c> defines for what GLPI has no type for (UPS, SAN storage, other).
    /// </summary>
    public const string NetworkEquipment = "NetworkEquipment", Pdu = "PDU", EquipmentAsset = @"Glpi\CustomAsset\EquipmentAsset";

    /// <summary>GLPI's item type for a space whose type is a rack (D-76).</summary>
    public const string Rack = "Rack";

    /// <summary>GLPI's item type for technical systems (D-55, G-1: one Appliance per system, never its units).</summary>
    public const string Appliance = "Appliance";

    /// <summary>GLPI's item types for vendors and contracts (D-53).</summary>
    public const string Supplier = "Supplier", ContractItemtype = "Contract";

    /// <summary>GLPI's item types for applications and data stores (D-51).</summary>
    public const string Software = "Software", DatabaseInstance = "DatabaseInstance";

    /// <summary>
    /// GLPI's item type for processes: the custom asset type Process that <c>provision.php</c> defines (an asset definition,
    /// GLPI 12), in impact analysis like the systems (docs/glpi-processes.md).
    /// </summary>
    public const string Process = @"Glpi\CustomAsset\ProcessAsset";

    /// <summary>D-82: the asset type of an interface (provision.php step 5e).</summary>
    public const string InterfaceAsset = @"Glpi\CustomAsset\InterfaceAsset";

    /// <summary>D-81: the asset type of a service account (provision.php step 5d).</summary>
    public const string AccountAsset = @"Glpi\CustomAsset\AccountAsset";

    /// <summary>
    /// D-97: GLPI's item types for the network: a segment's VLAN and IP network, a link's Cable and the network port at each of
    /// its ends. The newer API has a route for a Cable only; the others go through the older API.
    /// </summary>
    public const string Vlan = "Vlan", IpNetwork = "IPNetwork", Cable = "Cable", NetworkPort = "NetworkPort";

    /// <summary>The version an application without a release is installed as.</summary>
    public const string UnknownRelease = "unknown";

    /// <summary>
    /// A system's business criticality (D-57): the highest of the confidentiality, integrity and availability Atlas derives
    /// from the needs on it and its parts (D-29, D-34), named as Atlas names the level; none where nothing is derived (a
    /// system the ISMS doesn't cover, or no needs), and GLPI's value then stays.
    /// </summary>
    public static string? Criticality(TechnicalSystemsRow system) =>
        new[] { system.Confidentiality, system.Integrity, system.Availability }.Max() switch
        {
            ProtectionNeed.VeryHigh => "Very high",
            ProtectionNeed.High => "High",
            ProtectionNeed.Normal => "Normal",
            _ => null,
        };

    /// <summary>The newer API's route to the item types a contract can cover (D-56), or none.</summary>
    public static string? ContractRoute(string itemtype) => itemtype switch
    {
        Appliance or Computer or Peripheral or Software => $"Assets/{itemtype}",
        Cluster or DatabaseInstance => $"Management/{itemtype}",
        _ => null,
    };

    /// <summary>
    /// The statuses an item gets where GLPI has one (G-4, D-68), named for its state in Atlas: planned, in use (*Operational*)
    /// or no longer used (*Decommissioned*, *Retired* before D-68); <c>provision.php</c> sets them up.
    /// </summary>
    public const string Planned = "Planned", Operational = "Operational", Decommissioned = "Decommissioned";

    /// <summary>The comment's last line on a planned item where GLPI has no status (a Software).</summary>
    public const string PlannedLine = "Planned in Atlas.";

    /// <summary>The comment's last line on an item Atlas has ended.</summary>
    public const string Ended = "Ended in Atlas.";

    private const string LocationRoute = "Dropdowns/Location";

    private const string GroupRoute = "Administration/Group";

    /// <summary>The key of an Atlas item on its link: <c>Site:&lt;id&gt;</c>.</summary>
    public static string Key(string kind, Guid id) => $"{kind}:{id}";

    /// <summary>
    /// The Atlas id that names an Atlas item in GLPI, in the Fields plugin's field <em>Atlas id</em> (D-46, D-48); until D-48
    /// a Location carried it in its <c>code</c>, where the sync still finds it once and moves it.
    /// </summary>
    public static string AtlasId(string key) => "atlas:" + key;

    /// <summary>A site: a Location at the top level, with the site's name, address and description.</summary>
    public static GlpiItem Site(GlpiSitesRow site)
    {
        var key = Key("Site", site.Id);
        return new GlpiItem(key, site.Name, Id<Site>.From(site.Id), Option.None, Location, LocationRoute, new JsonObject
        {
            ["name"] = site.Name,
            ["address"] = site.Address ?? "",
            ["comment"] = Comment(site.Description, site.State == SiteState.Closed),
        }, []);
    }

    /// <summary>
    /// A rack (D-76): a GLPI Rack in its parent space's Location, its status Operational or Decommissioned. Atlas places nothing in
    /// it: GLPI's <c>Item_Rack</c> needs a position in units, which Atlas doesn't record; the items in it name it in their comment.
    /// </summary>
    public static GlpiItem RackOf(GlpiSpacesRow space) =>
        new(Key("Space", space.Id), space.Name, Option.None, Id<Space>.From(space.Id), Rack, "Assets/Rack",
            new JsonObject { ["name"] = space.Name, ["comment"] = space.Description ?? "" },
            space.Parent is { } parent ? [new GlpiReference("location", "locations_id", Key("Space", parent), "location")] : [],
            [Status(space.State == SpaceState.Retired ? Decommissioned : Operational, "state")]);

    /// <summary>A space: a Location under its parent space's, or under its site's.</summary>
    public static GlpiItem Space(GlpiSpacesRow space)
    {
        var key = Key("Space", space.Id);
        var parent = space.Parent is { } parentSpace ? Key("Space", parentSpace) : Key("Site", space.Site);
        return new GlpiItem(key, space.Name, Option.None, Id<Space>.From(space.Id), Location, LocationRoute, new JsonObject
        {
            ["name"] = space.Name,
            ["comment"] = Comment(space.Description, space.State == SpaceState.Retired),
        }, [new GlpiReference("parent", "locations_id", parent, "parent")]);
    }

    /// <summary>
    /// A team: a Group, named in GLPI as the technical group of what the team owns (D-49), under the Group of the team it is
    /// part of (D-52; whom it reports to stays in Atlas). A Group has no status.
    /// </summary>
    public static GlpiItem Team(GlpiTeamsRow team)
    {
        var key = Key("Team", team.Id);
        return new GlpiItem(key, team.Name, Option.None, Option.None, Group, GroupRoute, new JsonObject
        {
            ["name"] = team.Name,
            ["comment"] = Comment(team.Description, team.State == TeamState.Disbanded),
        }, team.PartOf is { } parent ? [new GlpiReference("parent", "groups_id", Key("Team", parent), "parent")] : []);
    }

    /// <summary>The key of the Group <em>Roles</em> that every role's Group sits under (D-58 R-2).</summary>
    public const string RolesKey = "Roles";

    /// <summary>
    /// The Group <em>Roles</em>: GLPI's people put users into the role Groups under it, and Atlas reads how many hold each
    /// (D-58 R-2, R-4). It holds no items, so it is never offered as an item's technical group (D-49).
    /// </summary>
    public static GlpiItem Roles() => new(RolesKey, "Roles", Option.None, Option.None, Group, GroupRoute, new JsonObject
    {
        ["name"] = "Roles",
        ["comment"] = "The roles Atlas defines (D-58): a user put into a role's Group holds that role.",
        ["may_contain_items"] = false,
    }, [], OlderNames: ItemGroup);

    /// <summary>
    /// A role: a Group under <em>Roles</em> (D-58 R-2), never a Profile, which stays GLPI's rights to GLPI. It holds no items
    /// (<c>may_contain_items</c> off), only users. Its comment says its kind and responsibilities; a retired role is marked.
    /// </summary>
    public static GlpiItem Role(GlpiRolesRow role)
    {
        var kind = role.Kind == RoleKind.Operational ? "Operational role" : "Management role";
        return new GlpiItem(Key("Role", role.Id), role.Name, Option.None, Option.None, Group, GroupRoute, new JsonObject
        {
            ["name"] = role.Name,
            ["comment"] = Comment($"{kind}. {role.Responsibilities}", role.State == ManagementRoleState.Retired),
            ["may_contain_items"] = false,
        }, [new GlpiReference("parent", "groups_id", RolesKey, "Group Roles")], OlderNames: ItemGroup,
            HoldersOf: role.State == ManagementRoleState.Active ? role.Id : null);
    }

    // a Group's "may contain items" is is_itemgroup in the older API, which creates it
    private static readonly Dictionary<string, string> ItemGroup = new(StringComparer.Ordinal) { ["may_contain_items"] = "is_itemgroup" };

    /// <summary>
    /// A host: a Computer of the type its kind names, in its space's Location, with its team as technical group; a container
    /// platform or a virtualization cluster (D-70) a Cluster of that type (GLPI has no location on a Cluster). A cloud host's region goes into the comment; its provider and
    /// operating system, and a VM's hypervisor, follow with vendors and operating systems (D-50). Its status: Planned,
    /// Operational or Decommissioned (D-68).
    /// </summary>
    /// <remarks>D-72: a virtualization cluster's comment names the application that manages it (<paramref name="manager"/>).</remarks>
    public static GlpiItem Host(GlpiHostsRow host, string? manager = null, string? type = null)
    {
        var key = Key("Host", host.Id);
        var comment = host.Region is { Length: > 0 } region
            ? (string.IsNullOrEmpty(host.Description) ? $"Region: {region}" : $"{host.Description}\n\nRegion: {region}")
            : host.Description ?? "";
        if (manager is not null)
            comment = string.IsNullOrEmpty(comment) ? $"Managed by: {manager}" : $"{comment}\n\nManaged by: {manager}";
        var fields = new JsonObject { ["name"] = host.Name, ["comment"] = comment };
        List<GlpiReference> references = [new("group_tech", "groups_id_tech", Key("Team", host.Owner), "team", Many: true)];
        List<GlpiTerm> terms = [];
        var cluster = host.Kind is HostKind.Container or HostKind.Cluster;
        if (cluster)
            terms.Add(new("type", "clustertypes_id", "Dropdowns/ClusterType",
                type ?? (host.Kind == HostKind.Cluster ? "Virtualization cluster" : "Container platform"), "type"));
        else
        {
            if (host.Space is { } space)
                references.Insert(0, new("location", "locations_id", Key("Space", space), "location"));
            // D-83: its type's name when it has one, else its kind's
            terms.Add(new("type", "computertypes_id", "Dropdowns/ComputerType", type ?? host.Kind switch
            {
                HostKind.Physical => "Physical server",
                HostKind.Virtual => "Virtual machine",
                _ => "Cloud instance",
            }, "type"));
        }
        terms.Add(Status(host.State switch { HostState.Planned => Planned, HostState.Retired => Decommissioned, _ => Operational }));
        var planned = host.State switch { HostState.Planned => true, HostState.InUse => false, _ => (bool?)null };
        return cluster
            ? new GlpiItem(key, host.Name, Option.None, Option.None, Cluster, "Management/Cluster", fields, references, terms, Planned: planned)
            : new GlpiItem(key, host.Name, Option.None, Option.None, Computer, "Assets/Computer", fields, references, terms, Planned: planned);
    }

    /// <summary>
    /// A device: a Peripheral of the type its kind names, with its maker and model as GLPI's lists hold them, in its space's
    /// Location, with its team as technical group (D-50). Into its system's Appliance with the systems. Its status: Planned,
    /// Operational or Decommissioned (D-68).
    /// </summary>
    /// <summary>
    /// A piece of equipment (D-74): a network device of its kind's type (switch, firewall, router, load balancer, SAN switch),
    /// a PDU, or an item of the asset type Equipment typed UPS, SAN storage or other; in its space's Location, with its team as
    /// technical group, its maker, its model in the comment, and its status. What depends on it is affected by it in impact
    /// analysis (the dependents' <see cref="GlpiItem.ImpactedBy"/>).
    /// </summary>
    /// <remarks>
    /// D-75: its redundant partner (<paramref name="partner"/>, by name) is the comment's last line, <em>Redundant with: …</em>, on
    /// both of the pair: GLPI's impact analysis can't say that one of two is enough, as it can't for a cluster (D-70).
    /// </remarks>
    public static GlpiItem Equipment(GlpiEquipmentRow equipment, string? partner = null, string? type = null, string? maker = null)
    {
        var key = Key("Equipment", equipment.Id);
        var kind = equipment.Kind switch
        {
            EquipmentKind.Ups => "UPS",
            EquipmentKind.Pdu => "PDU",
            EquipmentKind.Switch => "Network switch",
            EquipmentKind.Firewall => "Firewall",
            EquipmentKind.Router => "Router",
            EquipmentKind.LoadBalancer => "Load balancer",
            EquipmentKind.SanStorage => "SAN storage",
            EquipmentKind.SanSwitch => "SAN switch",
            _ => "Other",
        };
        var (glpiType, route, typeRoute, statusField) = equipment.Kind switch
        {
            EquipmentKind.Pdu => (Pdu, "Assets/PDU", null, "state"),
            EquipmentKind.Switch or EquipmentKind.Firewall or EquipmentKind.Router or EquipmentKind.LoadBalancer or EquipmentKind.SanSwitch
                => (NetworkEquipment, "Assets/NetworkEquipment", "Dropdowns/NetworkEquipmentType", "status"),
            _ => (EquipmentAsset, "Assets/Custom/Equipment", "Assets/Custom/EquipmentType", "status"),
        };
        var description = equipment.Model is { Length: > 0 } model
            ? (string.IsNullOrEmpty(equipment.Description) ? $"Model: {model}" : $"{equipment.Description}\n\nModel: {model}")
            : equipment.Description;
        if (partner is not null)
            description = string.IsNullOrEmpty(description) ? $"Redundant with: {partner}" : $"{description}\n\nRedundant with: {partner}";
        List<GlpiReference> references = [new("group_tech", "groups_id_tech", Key("Team", equipment.Owner), "team", Many: true)];
        if (equipment.Space is { } space)
            references.Insert(0, new("location", "locations_id", Key("Space", space), "location"));
        List<GlpiTerm> terms = [];
        if (typeRoute is not null)
            terms.Add(new("type", glpiType == EquipmentAsset ? "assets_assettypes_id" : "networkequipmenttypes_id", typeRoute, type ?? kind, "type"));
        if ((maker ?? equipment.Vendor) is { Length: > 0 } vendor)
            terms.Add(new("manufacturer", "manufacturers_id", "Dropdowns/Manufacturer", vendor, "manufacturer"));
        terms.Add(Status(equipment.State switch { EquipmentState.Planned => Planned, EquipmentState.Retired => Decommissioned, _ => Operational }, statusField));
        return new GlpiItem(key, equipment.Name, Option.None, Option.None, glpiType, route,
            new JsonObject { ["name"] = equipment.Name, ["comment"] = description ?? "" }, references, terms);
    }

    public static GlpiItem Device(GlpiDevicesRow device, string? maker = null)
    {
        var key = Key("Device", device.Id);
        List<GlpiReference> references = [new("group_tech", "groups_id_tech", Key("Team", device.Owner), "team", Many: true)];
        if (device.Space is { } space)
            references.Insert(0, new("location", "locations_id", Key("Space", space), "location"));
        List<GlpiTerm> terms =
        [
            new("type", "peripheraltypes_id", "Dropdowns/PeripheralType", device.Kind switch
            {
                DeviceKind.Sensor => "Sensor",
                DeviceKind.Printer => "Printer",
                DeviceKind.Scale => "Scale",
                DeviceKind.Scanner => "Scanner",
                DeviceKind.Controller => "Controller",
                DeviceKind.Terminal => "Terminal",
                _ => "Other",
            }, "type"),
        ];
        if ((maker ?? device.Vendor) is { Length: > 0 } vendor)
            terms.Add(new("manufacturer", "manufacturers_id", "Dropdowns/Manufacturer", vendor, "manufacturer"));
        if (device.Model is { Length: > 0 } model)
            terms.Add(new("model", "peripheralmodels_id", "Dropdowns/PeripheralModel", model, "model"));
        terms.Add(Status(device.State switch { DeviceState.Planned => Planned, DeviceState.Retired => Decommissioned, _ => Operational }));
        return new GlpiItem(key, device.Name, Option.None, Option.None, Peripheral, "Assets/Peripheral",
            new JsonObject { ["name"] = device.Name, ["comment"] = device.Description ?? "" }, references, terms,
            Planned: device.State switch { DeviceState.Planned => true, DeviceState.InUse => false, _ => null });
    }

    /// <summary>
    /// An application: a Software with its maker, its release a version installed on the Computers of its hosts (D-51). A
    /// Software has no status (an ended one says so in its comment) and GLPI 12.0.3's newer API cannot set its technical
    /// group: the older API sets it (D-54). Into its system's Appliance with the systems.
    /// </summary>
    /// <remarks>
    /// D-73: the frameworks it is built on (<paramref name="frameworks"/>, by name) end its comment as <em>Built on: …</em>;
    /// GLPI has no field for them, and a Software per framework would stand beside what GLPI's inventory finds installed.
    /// </remarks>
    public static GlpiItem Application(GlpiApplicationsRow application, IReadOnlyList<string>? frameworks = null, string? maker = null)
    {
        var description = frameworks is { Count: > 0 }
            ? (string.IsNullOrEmpty(application.Description) ? "" : application.Description + "\n\n") + "Built on: " + string.Join(", ", frameworks)
            : application.Description;
        List<GlpiTerm> terms = [];
        if ((maker ?? application.Vendor) is { Length: > 0 } vendor)
            terms.Add(new("manufacturer", "manufacturers_id", "Dropdowns/Manufacturer", vendor, "manufacturer"));
        return new GlpiItem(Key("Application", application.Id), application.Name, Option.None, Option.None, Software, "Assets/Software",
            new JsonObject
            {
                ["name"] = application.Name,
                ["comment"] = application.State == ApplicationState.Planned
                    ? (string.IsNullOrEmpty(description) ? PlannedLine : description + "\n\n" + PlannedLine)
                    : Comment(description, application.State == ApplicationState.Retired),
            },
            [new("group_tech", "groups_id_tech", Key("Team", application.Owner), "team", Many: true)], terms,
            new GlpiInstall(application.Release is { Length: > 0 } release ? release : UnknownRelease,
                [.. application.Hosts.Select(host => Key("Host", host))]),
            OlderUpdates: ["group_tech"],
            Planned: application.State switch { ApplicationState.Planned => true, ApplicationState.InUse => false, _ => null });
    }

    /// <summary>
    /// A data store that is a database: a GLPI database instance on each host it runs on (a Computer, or a Cluster for a
    /// container platform), keyed by the data store and the host; on none, none (GLPI's instances run on an item, D-51). Its technology
    /// is the instance's version text, its database engine's name once one is chosen (D-92). File shares and object storage have no GLPI item and stay in Atlas. Its status:
    /// Planned, Operational or Decommissioned (D-68).
    /// </summary>
    public static IEnumerable<GlpiItem> DataStore(GlpiDataStoresRow store, string? engine = null)
    {
        if (store.Kind != StoreKind.Database)
            yield break;
        List<GlpiTerm> terms =
            [Status(store.State switch { DataStoreState.Planned => Planned, DataStoreState.Retired => Decommissioned, _ => Operational }, "state")];
        var fields = new JsonObject
        {
            ["name"] = store.Name,
            // D-92: the database engine chosen from the frameworks, the technology text until one is chosen
            ["version"] = engine ?? store.Technology ?? "",
            ["comment"] = store.Description ?? "",
        };
        var key = Key("DataStore", store.Id);
        foreach (var host in store.Hosts)
            yield return new GlpiItem($"{key}/{Key("Host", host)}", store.Name, Option.None, Option.None, DatabaseInstance,
                "Management/DatabaseInstance", fields.DeepClone().AsObject(),
                [new("items_id", "items_id", Key("Host", host), "host", TypeField: "itemtype")], terms);
    }

    /// <summary>
    /// A vendor: a Supplier of the type its kind names (D-53). Managing team, areas served, personal data and criticality stay
    /// in Atlas: API 3.0's Supplier has a name, a type and a comment. A Supplier has no status: an ended vendor says so in
    /// its comment.
    /// </summary>
    public static GlpiItem Vendor(GlpiVendorsRow vendor, string kind) =>
        new(Key("Vendor", vendor.Id), vendor.Name, Option.None, Option.None, Supplier, "Management/Supplier",
            new JsonObject
            {
                ["name"] = vendor.Name,
                ["comment"] = Comment(vendor.Description, vendor.State == VendorState.Ended),
            },
            [], [new("type", "suppliertypes_id", "Dropdowns/SupplierType", kind, "type")]);

    /// <summary>
    /// A contract: a Contract named by its subject, from its start for its term in whole months, its notice in whole months
    /// rounded up, renewed tacitly or never, linked to its vendor's Supplier (D-53). GLPI counts months: a term that is not
    /// whole months, and the notice in days, go into the comment with the DPA. Ended: the status Decommissioned (D-68). What it covers
    /// follows with the systems.
    /// </summary>
    public static GlpiItem Contract(GlpiContractsRow contract)
    {
        var duration = contract.Ends is { } ends ? Months(contract.Starts, ends) : 0;
        var lines = new List<string>();
        if (!string.IsNullOrEmpty(contract.Description))
            lines.Add(contract.Description);
        if (contract.Ends is { } end && contract.Starts.AddMonths(duration).AddDays(-1) != end)
            lines.Add($"Ends on {end:yyyy-MM-dd}.");
        if (contract.NoticeDays is { } days && days % 30 != 0)
            lines.Add($"Notice: {days} days.");
        lines.Add(contract.Dpa ? "Data processing agreement: yes." : "Data processing agreement: no.");
        List<GlpiTerm> terms = contract.State == ContractState.Ended ? [Status(Decommissioned)] : [];
        return new GlpiItem(Key("Contract", contract.Id), contract.Subject, Option.None, Option.None, ContractItemtype, "Management/Contract",
            new JsonObject
            {
                ["name"] = contract.Subject,
                ["date_begin"] = contract.Starts.ToString("yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture),
                // longs: the comparison reads numbers as long, which a JsonValue made of an int doesn't give
                ["duration"] = (long)duration,
                ["notice_period"] = contract.NoticeDays is { } notice ? (long)((notice + 29) / 30) : 0L,
                ["renewal_type"] = contract.AutoRenews ? 1L : 0L,
                ["comment"] = string.Join("\n\n", lines),
            },
            [], terms,
            OlderNames: new Dictionary<string, string>(StringComparer.Ordinal)
            {
                ["date_begin"] = "begin_date",
                ["notice_period"] = "notice",
                ["renewal_type"] = "renewal",
            },
            SupplierKey: Key("Vendor", contract.Vendor));
    }

    /// <summary>
    /// A technical system: one Appliance (G-1: the kind, never its units), of the type its system type names, in its space's
    /// Location, with its team's Group as technical group and its vendor's Supplier in its financial information (D-55). D-93:
    /// no vendor noted as text in the comment any more. ISO relevance, protection and units stay in Atlas for now; its parts,
    /// its place in a parent system and what contracts cover it follow (D-56). Its status: Planned, Operational or Decommissioned (D-68).
    /// </summary>
    public static GlpiItem TechnicalSystem(GlpiSystemsRow system, string type)
    {
        List<GlpiReference> references = [new("group_tech", "groups_id_tech", Key("Team", system.Owner), "team", Many: true)];
        if (system.Location is { } space)
            references.Insert(0, new("location", "locations_id", Key("Space", space), "location"));
        List<GlpiTerm> terms = [new("type", "appliancetypes_id", "Dropdowns/ApplianceType", type, "type")];
        terms.Add(Status(system.State switch
        {
            TechnicalSystemState.Planned => Planned,
            TechnicalSystemState.Retired => Decommissioned,
            _ => Operational,
        }));
        var comment = system.Description ?? "";
        return new GlpiItem(Key("TechnicalSystem", system.Id), system.Name, Option.None, Option.None, Appliance, "Assets/Appliance",
            new JsonObject { ["name"] = system.Name, ["comment"] = comment }, references, terms,
            InfocomSupplierKey: system.Vendor is { } vendor ? Key("Vendor", vendor) : null,
            Planned: system.State switch { TechnicalSystemState.Planned => true, TechnicalSystemState.InUse => false, _ => null });
    }

    /// <summary>
    /// A process: an item of the asset type Process, of the type its business area names, with its team as technical group
    /// and its description as comment (docs/glpi-processes.md). The systems it needs affect it in GLPI's impact analysis,
    /// so a host's page shows the processes behind it. A Process has no status (provision.php sets the statuses up for the
    /// built-in types only): a retired process says so in its comment and affects nothing.
    /// </summary>
    public static GlpiItem BusinessProcess(GlpiProcessesRow process, string area, IReadOnlyList<string> needs) =>
        new(Key("BusinessProcess", process.Id), process.Name, Option.None, Option.None, Process, "Assets/Custom/Process",
            new JsonObject
            {
                ["name"] = process.Name,
                ["comment"] = Comment(process.Description, process.State == BusinessProcessState.Retired),
            },
            [new("group_tech", "groups_id_tech", Key("Team", process.Owner), "team", Many: true)],
            [new("type", "assets_assettypes_id", "Assets/Custom/ProcessType", area, "type")],
            ImpactedBy: process.State == BusinessProcessState.Retired ? null : needs);

    /// <summary>
    /// D-81: a service account as an item of the asset type <em>Account</em>: its kind as the type, its owner team as technical
    /// group, where it lives and how it is rotated as the comment's last lines; it affects the applications that run as it (if
    /// it is locked or its secret runs out, they stop). Retired: <em>Decommissioned</em>, and it affects nothing.
    /// </summary>
    public static GlpiItem Account(GlpiAccountsRow account, string? type = null)
    {
        var kind = account.Kind switch
        {
            AccountKind.Gmsa => "gMSA",
            AccountKind.AdService => "AD service account",
            AccountKind.EntraIdentity => "Entra managed identity or service principal",
            AccountKind.LocalService => "Local service account",
            AccountKind.ApiUser => "Technical API user",
            _ => "Other",
        };
        var livesIn = account.Directory switch
        {
            AccountDirectory.ActiveDirectory => "Active Directory",
            AccountDirectory.EntraId => "Microsoft Entra ID",
            _ => account.System ?? "a system of its own",
        };
        var rotation = account.RotatesItself ? "automatic"
            : account.RotationDays is { } days
                ? (account.RotatedOn is { } on ? $"every {days} days, last on {on:yyyy-MM-dd}" : $"every {days} days, never recorded")
                : "not said";
        var lines = $"Lives in: {livesIn}\nRotation: {rotation}";
        var comment = string.IsNullOrEmpty(account.Description) ? lines : $"{account.Description}\n\n{lines}";
        List<GlpiReference> references = account.Owner is { } owner ? [new("group_tech", "groups_id_tech", Key("Team", owner), "team", Many: true)] : [];
        var retired = account.State == AccountState.Retired;
        return new GlpiItem(Key("Account", account.Id), account.Name, Option.None, Option.None, AccountAsset, "Assets/Custom/Account",
            new JsonObject { ["name"] = account.Name, ["comment"] = comment }, references,
            [new("type", "assets_assettypes_id", "Assets/Custom/AccountType", type ?? kind, "type"), Status(retired ? Decommissioned : Operational)],
            Impacts: retired ? null : account.UsedByApplications.Select(a => Key("Application", a)).Order(StringComparer.Ordinal).ToList() is { Count: > 0 } apps ? apps : null);
    }

    /// <summary>
    /// D-82: an interface as an item of the asset type <em>Interface</em>: how it moves its data as the type, its owner team as
    /// technical group, and a comment that names its ends, protocol and ports, the data it carries and, for a manual one, who
    /// carries it out and how often. The sync adds the impact relations from its source end and to its target end
    /// (<see cref="Items"/>): an outage of the sending side reaches the receiving one through it. An end outside Atlas has no
    /// GLPI item: the comment names it.
    /// </summary>
    /// <param name="row">The interface.</param>
    /// <param name="from">Its source end's name, (external) for a system outside Atlas.</param>
    /// <param name="to">Its target end's name.</param>
    /// <param name="data">The names of the data categories it carries.</param>
    /// <param name="performedBy">Who carries out a manual one (a team, a role, or both), or none.</param>
    public static GlpiItem Interface(GlpiInterfacesRow row, string from, string to, IReadOnlyList<string> data, string? performedBy)
    {
        var kind = row.Kind switch
        {
            TransferKind.Automatic => "Automatic",
            TransferKind.FileTransfer => "Manual file transfer",
            TransferKind.ManualEntry => "Manual entry",
            TransferKind.Email => "E-mail",
            _ => "Paper",
        };
        List<string> lines = [$"From: {from}", $"To: {to}"];
        if (row.Protocol is { Length: > 0 } protocol)
            lines.Add(row.Ports is { Length: > 0 } ports ? $"Protocol: {protocol}, ports {ports}" : $"Protocol: {protocol}");
        if (data.Count > 0)
            lines.Add($"Carries: {string.Join(", ", data)}");
        if (row.Kind != TransferKind.Automatic)
        {
            var often = row.Frequency switch
            {
                TransferFrequency.Daily => "daily",
                TransferFrequency.Weekly => "weekly",
                TransferFrequency.Monthly => "monthly",
                TransferFrequency.Quarterly => "quarterly",
                TransferFrequency.Yearly => "yearly",
                TransferFrequency.OnDemand => "on demand",
                _ => null,
            };
            lines.Add($"Performed by: {performedBy ?? "not said"}{(often is null ? "" : ", " + often)}");
        }
        var retired = row.State == InterfaceState.Retired;
        return new GlpiItem(Key("Interface", row.Id), row.Name, Option.None, Option.None, InterfaceAsset, "Assets/Custom/Interface",
            new JsonObject { ["name"] = row.Name, ["comment"] = $"{row.Purpose}\n\n{string.Join("\n", lines)}" },
            [new("group_tech", "groups_id_tech", Key("Team", row.Owner), "team", Many: true)],
            [new("type", "assets_assettypes_id", "Assets/Custom/InterfaceType", kind, "type"), Status(retired ? Decommissioned : Operational)]);
    }

    // the whole months from a start to an end, rounded up: GLPI's term ends the day before its start plus the months
    /// <summary>
    /// A segment (D-97): a GLPI VLAN (its tag) when it has a VLAN id, and an IP network (its subnet and gateway) when it has a
    /// subnet; a cloud subnet has no VLAN. The comment names the zone and the site; GLPI knows neither for a VLAN. Neither has a
    /// status in GLPI: a retired segment's comment says so.
    /// </summary>
    public static IEnumerable<GlpiItem> Segment(GlpiSegmentsRow segment, string zone, string? site)
    {
        var ended = segment.State == SegmentState.Retired;
        var about = string.Join("\n", new[] { segment.Description, $"Zone: {zone}", site is null ? null : $"Site: {site}" }.OfType<string>());
        if (segment.Vlan is { } tag)
            yield return new(Key("Segment", segment.Id), segment.Name, Option.None, Option.None, Vlan, Vlan, new JsonObject
            {
                ["name"] = segment.Name,
                ["tag"] = (long)tag,
                ["comment"] = Comment(about, ended),
            }, [], OlderOnly: true);
        if (segment.Subnet is { } subnet)
            yield return new($"{Key("Segment", segment.Id)}/{IpNetwork}", segment.Name, Option.None, Option.None, IpNetwork, IpNetwork, new JsonObject
            {
                ["name"] = segment.Name,
                ["comment"] = Comment(about, ended),
            }, [], OlderOnly: true, Network: new GlpiNetwork(subnet, segment.Gateway));
    }

    /// <summary>
    /// A network in CIDR notation as one text to compare (D-97): from <c>10.10.20.0/24</c>, or from GLPI's address and netmask
    /// (<c>10.10.20.0</c>, <c>255.255.255.0</c>); none when it isn't one.
    /// </summary>
    public static string? Cidr(string? address, string? netmask)
    {
        if (address is null || netmask is null || !System.Net.IPAddress.TryParse(address, out var a) || !System.Net.IPAddress.TryParse(netmask, out var m))
            return null;
        var prefix = m.GetAddressBytes().Sum(b => System.Numerics.BitOperations.PopCount(b));
        return Cidr($"{a}/{prefix}");
    }

    /// <summary>A network in CIDR notation, written the one way (<c>2001:DB8::/64</c> as <c>2001:db8::/64</c>); none when it isn't one.</summary>
    public static string? Cidr(string cidr) =>
        System.Net.IPNetwork.TryParse(cidr, out var network) ? network.ToString() : null;

    /// <summary>A zone as a VLAN's comment names it (D-97): <c>Server (trust high)</c>.</summary>
    public static string ZoneName(NetworkZonesRow zone) => zone.Trust switch
    {
        TrustLevel.Untrusted => $"{zone.Name} (untrusted)",
        TrustLevel.VeryHigh => $"{zone.Name} (trust very high)",
        _ => $"{zone.Name} (trust {zone.Trust.ToString().ToLowerInvariant()})",
    };

    /// <summary>A link's speed in Mbit/s, as GLPI's Ethernet port takes it.</summary>
    public static int Mbits(LinkSpeed speed) => speed switch
    {
        LinkSpeed.Mbit100 => 100,
        LinkSpeed.Gbit1 => 1_000,
        LinkSpeed.Gbit10 => 10_000,
        LinkSpeed.Gbit25 => 25_000,
        LinkSpeed.Gbit40 => 40_000,
        _ => 100_000,
    };

    private static string SpeedText(LinkSpeed speed) => speed switch
    {
        LinkSpeed.Mbit100 => "100 Mbit/s",
        LinkSpeed.Gbit1 => "1 Gbit/s",
        LinkSpeed.Gbit10 => "10 Gbit/s",
        LinkSpeed.Gbit25 => "25 Gbit/s",
        LinkSpeed.Gbit40 => "40 Gbit/s",
        _ => "100 Gbit/s",
    };

    /// <summary>The Atlas key of a link's other end: a piece of equipment, a host or a device.</summary>
    public static string OtherEnd(GlpiNetworkLinksRow link) =>
        link.ToEquipment is { } e ? Key("Equipment", e) : link.ToHost is { } h ? Key("Host", h) : Key("Device", link.ToDevice ?? Guid.Empty);

    /// <summary>
    /// A network link (D-97): a GLPI Cable between the two ends' items (the newer API), its comment naming both ports, the speed,
    /// the mode with the VLANs carried, the purpose and the redundant partner; and a network port at each end (the older API),
    /// named as Atlas names the port (the link's name without one), with its speed and VLANs (tagged on a trunk), the port at
    /// the other end connected to the first while the link is connected. <paramref name="vlans"/>: the VLANs carried by name
    /// (with their id), <paramref name="vlanKeys"/>: the keys of those that are GLPI VLANs.
    /// </summary>
    public static IEnumerable<GlpiItem> Link(
        GlpiNetworkLinksRow link, string from, string to, string? partner, IReadOnlyList<string> vlans, IReadOnlyList<string> vlanKeys)
    {
        var active = link.State == NetworkLinkState.Active;
        var mode = link.Mode switch { PortMode.Access => "access", PortMode.Trunk => "trunk", _ => "routed" };
        var purpose = link.Purpose switch { LinkPurpose.Edge => "edge", LinkPurpose.Uplink => "uplink", _ => "between partners" };
        var carries = (link.Speed is { } speed ? SpeedText(speed) + ", " : "") + mode + (vlans.Count > 0 ? ": " + string.Join(", ", vlans) : "");
        var lines = new[]
        {
            link.Description, $"From: {from}" + (link.FromPort is { } fp ? $" {fp}" : ""), $"To: {to}" + (link.ToPort is { } tp ? $" {tp}" : ""),
            carries, $"Purpose: {purpose}", partner is null ? null : $"Redundant with: {partner}",
        };
        var key = Key("NetworkLink", link.Id);
        var otherEnd = OtherEnd(link);
        yield return new(key, link.Name, Option.None, Option.None, Cable, "Assets/Cable", new JsonObject
        {
            ["name"] = link.Name,
            ["comment"] = Comment(string.Join("\n", lines.OfType<string>()), !active),
        },
        [
            new("items_id_endpoint_a", "items_id_endpoint_a", Key("Equipment", link.FromEquipment), "equipment it starts at", TypeField: "itemtype_endpoint_a"),
            new("items_id_endpoint_b", "items_id_endpoint_b", otherEnd, "other end", TypeField: "itemtype_endpoint_b"),
        ]);
        IReadOnlyList<GlpiPortVlan> portVlans = [.. vlanKeys.Select(v => new GlpiPortVlan(v, link.Mode == PortMode.Trunk))];
        GlpiItem Port(string end, string name, string at, string comment, GlpiConnection? connection) =>
            new($"{key}/{end}", name, Option.None, Option.None, NetworkPort, NetworkPort, new JsonObject
            {
                ["name"] = name,
                ["comment"] = Comment(comment, !active),
                ["instantiation_type"] = "NetworkPortEthernet",
            }, [new("items_id", "items_id", at, end == "from" ? "equipment it starts at" : "other end", TypeField: "itemtype")],
            OlderOnly: true, PortSpeed: link.Speed is { } s ? Mbits(s) : null, PortVlans: portVlans, Connection: connection);
        yield return Port("from", link.FromPort ?? link.Name, Key("Equipment", link.FromEquipment),
            $"{link.Name}: to {to}" + (link.ToPort is { } toPort ? $" {toPort}" : ""), null);
        yield return Port("to", link.ToPort ?? link.Name, otherEnd,
            $"{link.Name}: from {from}" + (link.FromPort is { } fromPort ? $" {fromPort}" : ""), new GlpiConnection($"{key}/from", active));
    }

    private static int Months(DateOnly starts, DateOnly ends)
    {
        var months = Math.Max(0, ((ends.Year - starts.Year) * 12) + ends.Month - starts.Month - 1);
        while (starts.AddMonths(months).AddDays(-1) < ends)
            months++;
        return months;
    }

    // what an item depends on (its ImpactedBy among the pending) before it
    private static List<GlpiItem> DependenciesFirst(List<GlpiItem> pending)
    {
        var items = new List<GlpiItem>();
        var placed = new HashSet<string>(StringComparer.Ordinal);
        while (pending.Count > 0)
        {
            var ready = pending.Where(i => (i.ImpactedBy ?? []).All(d => placed.Contains(d) || !pending.Any(p => p.Key == d))).ToList();
            if (ready.Count == 0)
                ready = [.. pending];
            foreach (var item in ready)
            {
                items.Add(item);
                placed.Add(item.Key);
                pending.Remove(item);
            }
        }
        return items;
    }

    // every parent before its children, so a parent is in GLPI when a child needs it
    private static List<GlpiItem> ParentsFirst(List<GlpiItem> pending) => ParentsFirst(pending, item => item.ParentKey);

    private static List<GlpiItem> ParentsFirst(List<GlpiItem> pending, Func<GlpiItem, string?> parentOf)
    {
        var items = new List<GlpiItem>();
        var placed = new HashSet<string>(StringComparer.Ordinal);
        while (pending.Count > 0)
        {
            var ready = pending.Where(s => parentOf(s) is not { } parent || placed.Contains(parent) || !pending.Any(p => p.Key == parent)).ToList();
            if (ready.Count == 0)
                ready = [.. pending]; // a loop of parents cannot be placed in order; each then reports its missing parent
            foreach (var item in ready)
            {
                items.Add(item);
                placed.Add(item.Key);
                pending.Remove(item);
            }
        }
        return items;
    }

    // one of the statuses provision.php sets up (D-68), never added by the sync: GLPI shows a status only on the item types it
    // is made visible for there
    private static GlpiTerm Status(string name, string field = "status") =>
        new(field, "states_id", "Dropdowns/State", name, "status", Adds: false);

    /// <summary>
    /// What the items name comes before them (D-56): sites, then spaces with every parent before its children; teams (the
    /// technical group of what follows); the Group Roles and the roles under it (D-58); vendors (suppliers); technical systems, a parent before its parts (an Appliance holds
    /// its parts); hosts, devices, applications and databases, each into its system's Appliance; contracts last, with what
    /// they cover.
    /// </summary>
    public static IReadOnlyList<GlpiItem> Items(
        IEnumerable<GlpiSitesRow> sites, IEnumerable<GlpiSpacesRow> spaces, IEnumerable<GlpiTeamsRow> teams,
        IEnumerable<GlpiHostsRow>? hosts = null, IEnumerable<GlpiDevicesRow>? devices = null,
        IEnumerable<GlpiApplicationsRow>? applications = null, IEnumerable<GlpiDataStoresRow>? dataStores = null,
        IEnumerable<GlpiVendorsRow>? vendors = null, IReadOnlyDictionary<Guid, string>? vendorKinds = null,
        IEnumerable<GlpiContractsRow>? contracts = null,
        IEnumerable<GlpiSystemsRow>? systems = null, IReadOnlyDictionary<Guid, string>? systemTypes = null,
        IReadOnlyDictionary<Guid, string>? criticality = null, IEnumerable<GlpiRolesRow>? roles = null,
        IEnumerable<GlpiProcessesRow>? processes = null, IReadOnlyDictionary<Guid, string>? areas = null,
        IEnumerable<SystemNeedsRow>? systemNeeds = null, IReadOnlyDictionary<Guid, string>? frameworkNames = null,
        IEnumerable<GlpiEquipmentRow>? equipment = null, IEnumerable<GlpiAccountsRow>? accounts = null,
        IEnumerable<GlpiInterfacesRow>? interfaces = null, IReadOnlyDictionary<Guid, string>? dataCategoryNames = null,
        IReadOnlyDictionary<Guid, string>? typeNames = null, IReadOnlyDictionary<Guid, string>? makerNames = null,
        IEnumerable<GlpiSegmentsRow>? segments = null, IReadOnlyDictionary<Guid, string>? zoneNames = null,
        IEnumerable<GlpiNetworkLinksRow>? networkLinks = null)
    {
        // D-83: an asset's type, by name, is GLPI's type (the class stays the kind's)
        string? TypeName(Guid? type) => type is { } t ? typeNames?.GetValueOrDefault(t) : null;
        // D-91: the maker chosen from the list of manufacturers, by its name; the text noted before until one is chosen
        string? MakerName(Guid? maker) => maker is { } m ? makerNames?.GetValueOrDefault(m) : null;
        List<GlpiApplicationsRow> apps = [.. applications ?? []];
        List<GlpiDataStoresRow> stores = [.. dataStores ?? []];
        // D-76: a rack is a GLPI Rack, after the Locations it stands in; what stands in it is at its room's Location
        List<GlpiSpacesRow> spaceRows = [.. spaces];
        List<GlpiSitesRow> siteRows = [.. sites];
        var racks = spaceRows.Where(s => s.TypeRack == true).ToDictionary(s => Key("Space", s.Id));
        var items = ParentsFirst([.. siteRows.Select(Site), .. spaceRows.Where(s => s.TypeRack != true).Select(Space)]);
        items.AddRange(racks.Values.Select(RackOf));
        items.AddRange(ParentsFirst([.. teams.Select(Team)]));
        List<GlpiRolesRow> roleRows = [.. roles ?? []];
        if (roleRows.Count > 0)
            items.AddRange([Roles(), .. roleRows.Select(Role)]);
        items.AddRange((vendors ?? []).Select(v => Vendor(v, vendorKinds?.GetValueOrDefault(v.Kind) ?? "Other")));
        // a part system's Appliance sits in its parent's, so the parent comes first
        items.AddRange(ParentsFirst(
            [.. (systems ?? []).Select(s => TechnicalSystem(s, systemTypes?.GetValueOrDefault(s.Type) ?? "Other")
                with
                {
                    Appliances = s.Parent is { } parent ? [Key("TechnicalSystem", parent)] : null,
                    // a part system's outage reaches its whole: the processes that need the whole
                    Impacts = s.Parent is { } whole ? [Key("TechnicalSystem", whole)] : null,
                    Criticality = criticality?.GetValueOrDefault(s.Id),
                })],
            item => item.Appliances?.FirstOrDefault()));
        // a host is in the Appliance of each system whose applications or databases run on it
        var hostSystems = apps.SelectMany(a => a.Hosts.Select(h => (Host: h, a.System)))
            .Concat(stores.Where(d => d.Kind == StoreKind.Database).SelectMany(d => d.Hosts.Select(h => (Host: h, d.System))))
            .GroupBy(p => p.Host, p => Key("TechnicalSystem", p.System))
            .ToDictionary(g => g.Key, g => (IReadOnlyList<string>)[.. g.Distinct(StringComparer.Ordinal).Order(StringComparer.Ordinal)]);
        // what is in a system's Appliance affects the system: its being an item there is no impact in GLPI. D-70: the
        // virtualization clusters come first; a member server is an item of its cluster's Cluster and affects it, and the
        // cluster affects each virtual machine on it (GLPI's impact graph knows no HA or vMotion: every member affects all)
        // D-74: equipment before the hosts that depend on it, what a piece depends on before it; each affected by what it
        // depends on (a loop of dependencies is placed in any order, each then reports what is missing)
        List<GlpiEquipmentRow> equipmentRows = [.. equipment ?? []];
        var equipmentKeys = equipmentRows.Select(e => e.Id).ToHashSet();
        IReadOnlyList<string>? DependsOn(Guid[] on) =>
            on.Where(equipmentKeys.Contains).Select(e => Key("Equipment", e)).Order(StringComparer.Ordinal).ToList() is { Count: > 0 } keys ? keys : null;
        // D-75: a pair is recorded on one of the two; both name the other
        var equipmentNames = equipmentRows.ToDictionary(e => e.Id, e => e.Name);
        string? Partner(GlpiEquipmentRow e) =>
            e.RedundantWith is { } p && equipmentNames.TryGetValue(p, out var name) ? name
            : equipmentRows.FirstOrDefault(o => o.RedundantWith == e.Id)?.Name;
        items.AddRange(DependenciesFirst([.. equipmentRows.Select(e => Equipment(e, Partner(e), TypeName(e.Type), MakerName(e.Maker)) with { ImpactedBy = DependsOn(e.DependsOn) })]));
        List<GlpiHostsRow> hostRows = [.. hosts ?? []];
        var clusters = hostRows.Where(h => h.Kind == HostKind.Cluster).Select(h => h.Id).ToHashSet();
        items.AddRange(hostRows.OrderBy(h => h.Kind == HostKind.Cluster ? 0 : 1).Select(h =>
        {
            var systemsOn = hostSystems.GetValueOrDefault(h.Id);
            var memberOf = h.Kind == HostKind.Physical && h.MemberOf is { } c && clusters.Contains(c) ? Key("Host", c) : null;
            var manager = h.Kind == HostKind.Cluster && h.ManagedBy is { } m ? apps.FirstOrDefault(a => a.Id == m)?.Name : null;
            return Host(h, manager, TypeName(h.Type)) with
            {
                Appliances = systemsOn,
                Impacts = memberOf is null ? systemsOn : [memberOf, .. systemsOn ?? []],
                ImpactedBy = (h.Kind == HostKind.Virtual && h.RunsOn is { } on && clusters.Contains(on) ? [Key("Host", on)] : (IReadOnlyList<string>)[])
                    .Concat(DependsOn(h.DependsOn) ?? []).ToList() is { Count: > 0 } sources ? sources : null,
                ClusterKey = memberOf,
            };
        }));
        items.AddRange((devices ?? []).Select(d => Device(d, MakerName(d.Maker)) with { Appliances = [Key("TechnicalSystem", d.System)], Impacts = [Key("TechnicalSystem", d.System)] }));
        // D-97: the segments' VLANs and IP networks, then each link's Cable and ports, after the equipment, hosts and devices
        // at their ends
        List<GlpiSegmentsRow> segmentRows = [.. segments ?? []];
        var siteNames = siteRows.ToDictionary(s => s.Id, s => s.Name);
        items.AddRange(segmentRows.SelectMany(s => Segment(s, zoneNames?.GetValueOrDefault(s.Zone) ?? "?", s.Site is { } at ? siteNames.GetValueOrDefault(at) : null)));
        var segmentById = segmentRows.ToDictionary(s => s.Id);
        List<GlpiNetworkLinksRow> linkRows = [.. networkLinks ?? []];
        var linkNames = linkRows.ToDictionary(l => l.Id, l => l.Name);
        var endNamesByKey = equipmentRows.Select(e => (Key("Equipment", e.Id), e.Name))
            .Concat(hostRows.Select(h => (Key("Host", h.Id), h.Name)))
            .Concat((devices ?? []).Select(d => (Key("Device", d.Id), d.Name)))
            .ToDictionary(p => p.Item1, p => p.Name, StringComparer.Ordinal);
        foreach (var l in linkRows)
        {
            var partner = l.RedundantWith is { } p && linkNames.TryGetValue(p, out var pn) ? pn
                : linkRows.FirstOrDefault(o => o.RedundantWith == l.Id)?.Name;
            var carried = l.Segments.Select(segmentById.GetValueOrDefault).OfType<GlpiSegmentsRow>().OrderBy(s => s.Vlan ?? int.MaxValue).ThenBy(s => s.Name, StringComparer.Ordinal).ToList();
            items.AddRange(Link(l, endNamesByKey.GetValueOrDefault(Key("Equipment", l.FromEquipment), "?"), endNamesByKey.GetValueOrDefault(OtherEnd(l), "?"), partner,
                [.. carried.Select(s => s.Vlan is { } v ? $"{s.Name} ({v})" : s.Name)],
                [.. carried.Where(s => s.Vlan is not null).Select(s => Key("Segment", s.Id))]));
        }
        // D-72: a vCenter affects the clusters it manages (they run on without it, but can't be managed); hosts come before
        var manages = hostRows.Where(h => h.Kind == HostKind.Cluster && h.ManagedBy is not null)
            .GroupBy(h => h.ManagedBy!.Value, h => Key("Host", h.Id))
            .ToDictionary(g => g.Key, g => g.Order(StringComparer.Ordinal).ToList());
        items.AddRange(apps.Select(a => Application(a, [.. a.Frameworks.Select(f => frameworkNames?.GetValueOrDefault(f)).OfType<string>().Order(StringComparer.Ordinal)], MakerName(a.Maker)) with
        {
            Appliances = [Key("TechnicalSystem", a.System)],
            Impacts = [Key("TechnicalSystem", a.System), .. manages.GetValueOrDefault(a.Id) ?? []],
        }));
        items.AddRange(stores.SelectMany(d => DataStore(d, d.Engine is { } e ? frameworkNames?.GetValueOrDefault(e) : null).Select(i => i with { Appliances = [Key("TechnicalSystem", d.System)], Impacts = [Key("TechnicalSystem", d.System)] })));
        // D-82: interfaces after the devices, applications and data stores at their ends: source end → interface → target end,
        // only between items the sync writes (a data store's are its database instances, one per host; a file share has none)
        var deviceRows = (devices ?? []).ToList();
        var endItems = new Dictionary<string, IReadOnlyList<string>>(StringComparer.Ordinal);
        var endNames = new Dictionary<Guid, string>();
        foreach (var d in deviceRows) { endItems[Key("Device", d.Id)] = [Key("Device", d.Id)]; endNames[d.Id] = d.Name; }
        foreach (var a in apps) { endItems[Key("Application", a.Id)] = [Key("Application", a.Id)]; endNames[a.Id] = a.Name; }
        foreach (var d in stores)
        {
            endItems[Key("DataStore", d.Id)] = d.Kind == StoreKind.Database ? [.. d.Hosts.Select(h => $"{Key("DataStore", d.Id)}/{Key("Host", h)}")] : [];
            endNames[d.Id] = d.Name;
        }
        var teamNames = items.Where(i => i.Type == Group).ToDictionary(i => i.Key, i => i.Name, StringComparer.Ordinal);
        var roleNames = roleRows.ToDictionary(r => r.Id, r => r.Name);
        foreach (var i in interfaces ?? [])
        {
            (string Name, IReadOnlyList<string> Items) End(Guid? device, Guid? application, Guid? store, string? external) =>
                device is { } dv ? (endNames.GetValueOrDefault(dv, "?"), endItems.GetValueOrDefault(Key("Device", dv)) ?? [])
                : application is { } ap ? (endNames.GetValueOrDefault(ap, "?"), endItems.GetValueOrDefault(Key("Application", ap)) ?? [])
                : store is { } st ? (endNames.GetValueOrDefault(st, "?"), endItems.GetValueOrDefault(Key("DataStore", st)) ?? [])
                : ($"{external} (external)", []);
            var from = End(i.FromDevice, i.FromApplication, i.FromDataStore, i.FromExternal);
            var to = End(i.ToDevice, i.ToApplication, i.ToDataStore, i.ToExternal);
            List<string> by = [];
            if (i.PerformedBy is { } team && teamNames.TryGetValue(Key("Team", team), out var teamName))
                by.Add(teamName);
            if (i.PerformedByRole is { } role && roleNames.TryGetValue(role, out var roleName))
                by.Add(roleName);
            var data = i.Data.Select(c => dataCategoryNames?.GetValueOrDefault(c)).OfType<string>().Order(StringComparer.Ordinal).ToList();
            var active = i.State == InterfaceState.Active;
            items.Add(Interface(i, from.Name, to.Name, data, by.Count > 0 ? string.Join(", ", by) : null) with
            {
                ImpactedBy = active && from.Items.Count > 0 ? from.Items : null,
                Impacts = active && to.Items.Count > 0 ? to.Items : null,
            });
        }
        // D-81: service accounts after the applications they affect; only applications the sync writes
        var appKeys = apps.Select(a => Key("Application", a.Id)).ToHashSet(StringComparer.Ordinal);
        items.AddRange((accounts ?? []).Select(a => Account(a, TypeName(a.Type))).Select(a => a with
        {
            Impacts = a.Impacts?.Where(appKeys.Contains).ToList() is { Count: > 0 } affected ? affected : null,
        }));
        // a contract covers the GLPI items of what it names: a data store's instances on each host; spaces have none
        var instances = stores.ToDictionary(d => d.Id, d => d.Hosts.Select(h => $"{Key("DataStore", d.Id)}/{Key("Host", h)}"));
        items.AddRange((contracts ?? []).Select(c => Contract(c) with
        {
            Covers = [.. c.Systems.Select(x => Key("TechnicalSystem", x)), .. c.Applications.Select(x => Key("Application", x)),
                .. c.Devices.Select(x => Key("Device", x)), .. c.Hosts.Select(x => Key("Host", x)),
                .. c.DataStores.SelectMany(x => instances.GetValueOrDefault(x) ?? [])],
        }));
        // processes last: the systems they need are in GLPI before them
        // D-77 (P-3): only what a process can't do without; a helpful system's outage doesn't stop it
        var needed = (systemNeeds ?? []).Where(n => n.State == SystemNeedState.Active && n.Importance == NeedImportance.Needed)
            .GroupBy(n => n.Process)
            .ToDictionary(g => g.Key, g => (IReadOnlyList<string>)[.. g.Select(n => Key("TechnicalSystem", n.TechnicalSystem)).Distinct(StringComparer.Ordinal).Order(StringComparer.Ordinal)]);
        items.AddRange((processes ?? []).Select(p => BusinessProcess(p, areas?.GetValueOrDefault(p.Area) ?? "Other", needed.GetValueOrDefault(p.Id) ?? [])));
        return racks.Count == 0 ? items : [.. items.Select(i => InRack(i, racks))];
    }

    // an item whose location is a rack: at the rack's room instead, the rack named in its comment for GLPI's people to place it
    private static GlpiItem InRack(GlpiItem item, Dictionary<string, GlpiSpacesRow> racks)
    {
        if (item.Type == Rack || item.References.FirstOrDefault(r => r.Field == "location") is not { } location
            || !racks.TryGetValue(location.Key, out var rack))
            return item;
        var fields = (JsonObject)item.Fields.DeepClone();
        var comment = (string?)fields["comment"];
        fields["comment"] = string.IsNullOrEmpty(comment) ? $"Rack: {rack.Name}" : $"{comment}\n\nRack: {rack.Name}";
        List<GlpiReference> references = [.. item.References.Where(r => r != location)];
        if (rack.Parent is { } room)
            references.Insert(0, location with { Key = Key("Space", room) });
        return item with { Fields = fields, References = references };
    }

    private static string Comment(string? description, bool ended) =>
        ended ? (string.IsNullOrEmpty(description) ? Ended : description + "\n\n" + Ended) : description ?? "";
}

/// <summary>
/// Compares each item with GLPI and, unless it is a dry run, writes what differs (D-47); records the outcome per item on
/// its <see cref="GlpiLink"/> through the given recorder. Never deletes. An item GLPI refuses (a 4xx) is recorded as refused
/// and the run goes on; a refused sign-in, a failing GLPI or none at all ends the run with the exception.
/// </summary>
public sealed class GlpiSync(GlpiClient glpi, TimeProvider time)
{
    private readonly Dictionary<(string Route, string Name), long> terms = [];

    // the GLPI type each written item has, for a reference that names its item's type (a database instance's host)
    private readonly Dictionary<string, string> glpiTypes = new(StringComparer.Ordinal);

    public async Task<GlpiSyncCounts> Run(
        IReadOnlyList<GlpiItem> items, bool dryRun, Func<IChange<GlpiLink>, CancellationToken, ValueTask> record,
        CancellationToken cancellationToken, Func<Guid, int, CancellationToken, ValueTask>? holders = null,
        Func<string, int, CancellationToken, ValueTask>? tickets = null,
        Func<string, GlpiChange?, CancellationToken, ValueTask>? changes = null,
        IReadOnlyDictionary<string, IReadOnlyList<string>>? impactsWritten = null,
        Func<string, IReadOnlyList<string>, CancellationToken, ValueTask>? recordImpacts = null)
    {
        writtenImpacts = impactsWritten ?? new Dictionary<string, IReadOnlyList<string>>();
        var glpiIds = new Dictionary<string, long>(StringComparer.Ordinal);
        int inSync = 0, differs = 0, refused = 0;
        foreach (var item in items)
        {
            var now = time.GetUtcNow();
            try
            {
                var (glpiId, found, impactRefs) = await One(item, dryRun, glpiIds, cancellationToken);
                (long? GlpiId, string? Difference) outcome = (glpiId, found);
                // a planned item's Change (D-69): opened and linked once, read on every run
                GlpiChange? change = null;
                if (outcome.GlpiId is { } written && item.Planned == true && outcome.Difference is null)
                {
                    (change, var unopened) = await Change(item, written, dryRun, cancellationToken);
                    if (unopened is not null)
                        outcome = (outcome.GlpiId, unopened);
                }
                if (outcome.GlpiId is { } id)
                {
                    glpiIds[item.Key] = id;
                    glpiTypes[item.Key] = item.Type;
                    if (item.HoldersOf is { } role && holders is not null)
                        await holders(role, await Holders(id, cancellationToken), cancellationToken);
                }
                if (outcome.Difference is { } difference)
                {
                    differs++;
                    await record(new RecordGlpiDifference(
                        AtlasItem.Create(item.Key).GetValueOrThrow(), AtlasItemName.Create(item.Name).GetValueOrThrow(), item.Site, item.Space, GlpiItemType.Create(item.Type).GetValueOrThrow(),
                        outcome.GlpiId is { } known ? GlpiId.Create((int)known).GetValueOrThrow() : Option.None, Note(difference), now),
                        cancellationToken);
                }
                else
                {
                    inSync++;
                    await record(new RecordGlpiWrite(
                        AtlasItem.Create(item.Key).GetValueOrThrow(), AtlasItemName.Create(item.Name).GetValueOrThrow(), item.Site, item.Space, GlpiItemType.Create(item.Type).GetValueOrThrow(),
                        GlpiId.Create((int)outcome.GlpiId!.Value).GetValueOrThrow(), GlpiFingerprint.Create(Fingerprint(item, outcome.GlpiId.Value)).GetValueOrThrow(), now),
                        cancellationToken);
                }
                // after its link is recorded: the impact relations the sync wrote and still has a reason for (D-77)
                if (outcome.GlpiId is not null && recordImpacts is not null && impactRefs is { } refs
                    && !refs.SequenceEqual(writtenImpacts.GetValueOrDefault(item.Key) ?? [], StringComparer.Ordinal))
                    await recordImpacts(item.Key, refs, cancellationToken);
                // after its link is recorded: the Change a planned item waits for, or none once it is in use (D-69)
                if (outcome.GlpiId is not null && item.Planned is { } planned && changes is not null && outcome.Difference is null)
                    await changes(item.Key, planned ? change : null, cancellationToken);
                // after its link is recorded: the count goes on the link; a count GLPI refuses leaves the last one standing
                if (outcome.GlpiId is { } location && item.IsLocation && tickets is not null
                    && await OpenTickets(location, cancellationToken) is { } open)
                    await tickets(item.Key, open, cancellationToken);
            }
            // GLPI refused this item (a 4xx); a refused sign-in (401), GLPI's own failure (5xx) or no answer ends the run
            catch (GlpiException refusal) when (refusal.Status is { } status && (int)status is >= 400 and < 500
                && status != System.Net.HttpStatusCode.Unauthorized)
            {
                refused++;
                await record(new RecordGlpiRefusal(
                    AtlasItem.Create(item.Key).GetValueOrThrow(), AtlasItemName.Create(item.Name).GetValueOrThrow(), item.Site, item.Space, GlpiItemType.Create(item.Type).GetValueOrThrow(),
                    Note(refusal.Message), now), cancellationToken);
            }
        }
        return new GlpiSyncCounts(inSync, differs, refused);
    }

    /// <summary>
    /// The Change in GLPI a planned item waits for (D-69): found among the Changes the item is linked to by the Atlas id in
    /// its description, or opened (the newer API) and the item linked to it (<c>Change_Item</c>, the older API: the newer one
    /// has no route for a Change's items). Read on every run; a dry run opens nothing and reports it. Solved (5) and closed
    /// (6) are done.
    /// </summary>
    private async Task<(GlpiChange? Change, string? Unopened)> Change(GlpiItem item, long id, bool dryRun, CancellationToken cancellationToken)
    {
        var marker = $"[{GlpiMappings.AtlasId(item.Key)}]";
        JsonObject? found = null;
        foreach (var link in await glpi.ListItems($"{item.Type}/{id}/Change_Item", cancellationToken))
        {
            if ((long?)link?["changes_id"] is not { } changeId)
                continue;
            var candidate = await glpi.Get($"Assistance/Change/{changeId}", cancellationToken);
            if (((string?)candidate["content"])?.Contains(marker, StringComparison.Ordinal) == true && candidate["is_deleted"]?.GetValue<bool>() != true)
            {
                found = candidate;
                break;
            }
        }
        if (found is null)
        {
            if (dryRun)
                return (null, "Its change in GLPI is not opened yet.");
            var opened = await glpi.Create("Assistance/Change", new JsonObject
            {
                ["name"] = $"Put into use: {item.Name}",
                ["content"] = $"{item.Name} is planned in Tarol Atlas. Put it into use, then solve or close this change; "
                    + $"Atlas then asks for it to be put into use there. {marker}",
            }, cancellationToken);
            await glpi.AddItem("Change_Item", new JsonObject { ["changes_id"] = opened, ["itemtype"] = item.Type, ["items_id"] = id }, cancellationToken);
            found = await glpi.Get($"Assistance/Change/{opened}", cancellationToken);
        }
        var status = (long?)found["status"]?["id"] ?? 0;
        return (new GlpiChange((long)found["id"]!, (string?)found["status"]?["name"] ?? status.ToString(System.Globalization.CultureInfo.InvariantCulture),
            status is ChangeSolved or ChangeClosed), null);
    }

    private const long ChangeSolved = 5, ChangeClosed = 6;

    /// <summary>
    /// How many users are in a role's Group: read through the older API (D-58 R-5), as the newer API 3.0 has no route for a
    /// Group's members; read only, and only counted, as Atlas keeps no people (D-5, D-24). GLPI pages a list at 50 rows
    /// unless asked for a range.
    /// </summary>
    private async Task<int> Holders(long group, CancellationToken cancellationToken) =>
        (await glpi.ListItems($"Group/{group}/Group_User?range=0-{MaxHolders - 1}", cancellationToken))
            .Select(member => (long?)member?["users_id"]).OfType<long>().Distinct().Count();

    private const int MaxHolders = 100_000;

    /// <summary>
    /// The tickets at a Location that are not solved or closed (D-65): GLPI's statuses new, in progress, planned and pending are
    /// 1 … 4, solved and closed 5 and 6. Read through the newer API as a count only.
    /// </summary>
    private async Task<int?> OpenTickets(long location, CancellationToken cancellationToken)
    {
        try
        {
            return await glpi.Count("Assistance/Ticket", $"location.id=={location};status.id=lt=5", cancellationToken);
        }
        catch (GlpiException refused) when (refused.Status is { } status && (int)status is >= 400 and < 500
            && status != System.Net.HttpStatusCode.Unauthorized)
        {
            return null;
        }
    }

    /// <summary>The fingerprint of what Atlas wrote: the fields and the GLPI id, so a new GLPI item is a change too.</summary>
    public static string Fingerprint(GlpiItem item, long glpiId) =>
        Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(
            $"{item.Type}/{glpiId}/{string.Join(",", item.References.Select(r => r.Key))}/{item.Fields.ToJsonString()}"
            + string.Concat(item.Vocabulary.Select(t => $"/{t.Field}={t.Name}"))
            + (item.Install is { } install ? $"/install={install.Version}:{string.Join(",", install.HostKeys)}" : "")
            + (item.SupplierKey is { } supplier ? $"/supplier={supplier}" : "")
            + (item.InfocomSupplierKey is { } vendor ? $"/infocom={vendor}" : "")
            + (item.Appliances is { Count: > 0 } systems ? $"/in={string.Join(",", systems)}" : "")
            + (item.Covers is { Count: > 0 } covers ? $"/covers={string.Join(",", covers)}" : "")
            + (item.Criticality is { } criticality ? $"/criticality={criticality}" : "")
            + (item.Impacts is { Count: > 0 } impacts ? $"/impacts={string.Join(",", impacts)}" : "")
            + (item.ImpactedBy is { Count: > 0 } sources ? $"/impactedby={string.Join(",", sources)}" : "")
            + (item.ClusterKey is { } cluster ? $"/cluster={cluster}" : "")
            + (item.Network is { } network ? $"/network={network.Cidr},{network.Gateway}" : "")
            + (item.PortSpeed is { } speed ? $"/speed={speed}" : "")
            + (item.PortVlans is { Count: > 0 } vlans ? $"/vlans={string.Join(",", vlans.Select(v => $"{v.VlanKey}:{v.Tagged}"))}" : "")
            + (item.Connection is { } connection ? $"/connection={connection.PortKey}:{connection.Connected}" : ""))))[..32];

    private async Task<(long? GlpiId, string? Difference, IReadOnlyList<string>? Impacts)> One(
        GlpiItem item, bool dryRun, Dictionary<string, long> glpiIds, CancellationToken cancellationToken)
    {
        var (id, difference) = await Item(item, dryRun, glpiIds, cancellationToken);
        if (id is null)
            return (id, difference, null);
        var missing = new List<string>();
        if (item.Install is { } install)
            missing.AddRange(await Installed(install, id.Value, dryRun, glpiIds, cancellationToken));
        if (item.SupplierKey is { } supplier && await Supplied(item.Type, id.Value, supplier, dryRun, glpiIds, cancellationToken) is { } unlinked)
            missing.Add(unlinked);
        if ((item.InfocomSupplierKey is not null || item.Criticality is not null)
            && await Financed(item, id.Value, dryRun, glpiIds, cancellationToken) is { } unfinanced)
            missing.Add(unfinanced);
        foreach (var system in item.Appliances ?? [])
            if (await InAppliance(item.Type, id.Value, system, dryRun, glpiIds, cancellationToken) is { } outside)
                missing.Add(outside);
        if (item.ClusterKey is { } cluster && await InCluster(item.Type, id.Value, cluster, dryRun, glpiIds, cancellationToken) is { } outsideCluster)
            missing.Add(outsideCluster);
        if (item.Network is { } network && await Addressed(id.Value, network, dryRun, cancellationToken) is { } unaddressed)
            missing.Add(unaddressed);
        if (item.PortSpeed is { } speed && await Speed(id.Value, speed, dryRun, cancellationToken) is { } slow)
            missing.Add(slow);
        if (item.PortVlans is { } vlans)
            missing.AddRange(await Vlans(id.Value, vlans, dryRun, glpiIds, cancellationToken));
        if (item.Connection is { } connection && await Connected(id.Value, connection, dryRun, glpiIds, cancellationToken) is { } unconnected)
            missing.Add(unconnected);
        foreach (var covered in item.Covers ?? [])
            if (await Covered(id.Value, covered, dryRun, glpiIds, cancellationToken) is { } uncovered)
                missing.Add(uncovered);
        var created = new List<string>();
        foreach (var impacted in item.Impacts ?? [])
        {
            var (unaffected, made) = await Impact((item.Type, id.Value), impacted, true, dryRun, glpiIds, cancellationToken);
            if (unaffected is not null)
                missing.Add(unaffected);
            if (made is not null)
                created.Add(made);
        }
        foreach (var source in item.ImpactedBy ?? [])
        {
            var (unaffecting, made) = await Impact((item.Type, id.Value), source, false, dryRun, glpiIds, cancellationToken);
            if (unaffecting is not null)
                missing.Add(unaffecting);
            if (made is not null)
                created.Add(made);
        }
        var (kept, stale) = await Withdrawn(item, dryRun, cancellationToken);
        if (stale is not null)
            missing.Add(stale);
        IReadOnlyList<string> impactRefs = [.. kept.Concat(created).Distinct(StringComparer.Ordinal).Order(StringComparer.Ordinal)];
        return (id, missing.Count == 0 ? difference : string.Join(" ", new[] { difference }.Concat(missing).OfType<string>()), impactRefs);
    }

    // the impact relations the sync wrote for each item on an earlier run, by item key (D-77)
    private IReadOnlyDictionary<string, IReadOnlyList<string>> writtenImpacts = new Dictionary<string, IReadOnlyList<string>>();

    /// <summary>
    /// D-77: the impact relations the sync wrote for the item on an earlier run whose reason Atlas no longer has (the other item
    /// is no longer among its <see cref="GlpiItem.Impacts"/> or <see cref="GlpiItem.ImpactedBy"/>) are removed from GLPI; one
    /// removed in GLPI already is forgotten. A relation the sync didn't write (made by hand, or written before D-77) is never
    /// on the record, so never removed. A dry run removes nothing and reports it.
    /// </summary>
    private async Task<(List<string> Kept, string? Stale)> Withdrawn(GlpiItem item, bool dryRun, CancellationToken cancellationToken)
    {
        var kept = new List<string>();
        if (writtenImpacts.GetValueOrDefault(item.Key) is not { Count: > 0 } before)
            return (kept, null);
        await LoadImpacts(cancellationToken);
        var reasons = (item.Impacts ?? []).Select(k => $"out|{k}").Concat((item.ImpactedBy ?? []).Select(k => $"in|{k}")).ToHashSet(StringComparer.Ordinal);
        string? stale = null;
        foreach (var reference in before)
        {
            var cut = reference.LastIndexOf('|');
            if (cut < 0 || !long.TryParse(reference[(cut + 1)..], System.Globalization.CultureInfo.InvariantCulture, out var relation)
                || !relationIds!.ContainsKey(relation))
                continue; // no longer in GLPI: removed there
            if (reasons.Contains(reference[..cut]))
            {
                kept.Add(reference);
                continue;
            }
            if (dryRun)
            {
                stale = "An impact relation it no longer has a reason for is still in GLPI.";
                kept.Add(reference);
                continue;
            }
            await glpi.DeleteItem("ImpactRelation", relation, cancellationToken);
            impacts!.Remove(relationIds[relation]);
            relationIds.Remove(relation);
        }
        return (kept, stale);
    }

    // GLPI's impact relations, read once per run through the older API (the newer one has no route for them), by their ends
    // and by their GLPI id
    private Dictionary<(string, long, string, long), long>? impacts;
    private Dictionary<long, (string, long, string, long)>? relationIds;

    private async Task LoadImpacts(CancellationToken cancellationToken)
    {
        if (impacts is not null)
            return;
        impacts = [];
        relationIds = [];
        foreach (var relation in await glpi.ListItems($"ImpactRelation?range=0-{MaxRelations - 1}", cancellationToken))
            if ((long?)relation?["id"] is { } rid && (string?)relation?["itemtype_source"] is { } st && (long?)relation?["items_id_source"] is { } si
                && (string?)relation?["itemtype_impacted"] is { } it && (long?)relation?["items_id_impacted"] is { } ii)
            {
                impacts[(st, si, it, ii)] = rid;
                relationIds[rid] = (st, si, it, ii);
            }
    }

    // an impact between the item and another Atlas item (an ImpactRelation, through the older API). One the sync adds is
    // recorded on the item's link (`out|<other>|<id>` or `in|…`, D-77), so it can remove it once Atlas no longer has its
    // reason; one already there (made by hand, or written before D-77) is used, never recorded, never removed
    private async Task<(string? Missing, string? Written)> Impact(
        (string Type, long Id) item, string other, bool itemIsSource, bool dryRun, Dictionary<string, long> glpiIds, CancellationToken cancellationToken)
    {
        if (!glpiIds.TryGetValue(other, out var otherId))
            return (itemIsSource ? "What it affects is not in GLPI yet."
                : other.StartsWith("Host:", StringComparison.Ordinal) ? "Its cluster is not in GLPI yet."
                : other.StartsWith("Equipment:", StringComparison.Ordinal) ? "Equipment it depends on is not in GLPI yet." : "A system it needs is not in GLPI yet.", null);
        (string Type, long Id) that = (glpiTypes[other], otherId);
        var (source, impacted) = itemIsSource ? (item, that) : (that, item);
        await LoadImpacts(cancellationToken);
        if (impacts!.ContainsKey((source.Type, source.Id, impacted.Type, impacted.Id)))
            return (null, null);
        if (dryRun)
            return (itemIsSource ? "It does not affect what it is part of in GLPI's impact analysis yet."
                : other.StartsWith("Host:", StringComparison.Ordinal) ? "Its cluster does not affect it in GLPI's impact analysis yet."
                : other.StartsWith("Equipment:", StringComparison.Ordinal) ? "Equipment it depends on does not affect it in GLPI's impact analysis yet."
                : "A system it needs does not affect it in GLPI's impact analysis yet.", null);
        var relation = await glpi.AddItem("ImpactRelation", new JsonObject
        {
            ["itemtype_source"] = source.Type,
            ["items_id_source"] = source.Id,
            ["itemtype_impacted"] = impacted.Type,
            ["items_id_impacted"] = impacted.Id,
        }, cancellationToken);
        impacts[(source.Type, source.Id, impacted.Type, impacted.Id)] = relation;
        relationIds![relation] = (source.Type, source.Id, impacted.Type, impacted.Id);
        return (null, $"{(itemIsSource ? "out" : "in")}|{other}|{relation.ToString(System.Globalization.CultureInfo.InvariantCulture)}");
    }

    private const int MaxRelations = 1_000_000;

    // a server in its cluster's Cluster (Item_Cluster, D-70): the older API, as the newer one has no route for a Cluster's
    // items; added once, never removed (a server that left its cluster stays an item there until GLPI's people remove it)
    private async Task<string?> InCluster(
        string itemtype, long id, string cluster, bool dryRun, Dictionary<string, long> glpiIds, CancellationToken cancellationToken)
    {
        if (!glpiIds.TryGetValue(cluster, out var clusterId))
            return "Its cluster is not in GLPI yet.";
        var items = await glpi.ListItems($"{GlpiMappings.Cluster}/{clusterId}/Item_Cluster", cancellationToken);
        if (items.Any(i => (string?)i?["itemtype"] == itemtype && (long?)i?["items_id"] == id))
            return null;
        if (dryRun)
            return "It is not an item of its cluster in GLPI yet.";
        await glpi.AddItem("Item_Cluster", new JsonObject { ["clusters_id"] = clusterId, ["itemtype"] = itemtype, ["items_id"] = id },
            cancellationToken);
        return null;
    }

    // the item in its system's Appliance (Appliance_Item): the older API, as the newer one has no route for it (D-45); added
    // once, never removed
    private async Task<string?> InAppliance(
        string itemtype, long id, string system, bool dryRun, Dictionary<string, long> glpiIds, CancellationToken cancellationToken)
    {
        if (!glpiIds.TryGetValue(system, out var appliance))
            return "Its system is not in GLPI yet.";
        var items = await glpi.ListItems($"{GlpiMappings.Appliance}/{appliance}/Appliance_Item", cancellationToken);
        if (items.Any(i => (string?)i?["itemtype"] == itemtype && (long?)i?["items_id"] == id))
            return null;
        if (dryRun)
            return "It is not in its system's Appliance yet.";
        await glpi.AddItem("Appliance_Item", new JsonObject { ["appliances_id"] = appliance, ["itemtype"] = itemtype, ["items_id"] = id },
            cancellationToken);
        return null;
    }

    // an item a contract covers, linked to it (the newer API's /{item}/{id}/Contract); added once, never removed. An item the
    // sync doesn't write (a space, a file share) has no GLPI item to link.
    private async Task<string?> Covered(long contract, string covered, bool dryRun, Dictionary<string, long> glpiIds, CancellationToken cancellationToken)
    {
        if (!glpiIds.TryGetValue(covered, out var id) || GlpiMappings.ContractRoute(glpiTypes[covered]) is not { } route)
            return null;
        var links = $"{route}/{id}/Contract";
        if ((await glpi.List(links, cancellationToken)).Any(link => (long?)link?["contract"]?["id"] == contract))
            return null;
        if (dryRun)
            return "An item it covers is not linked to it yet.";
        await glpi.Create(links, new JsonObject { ["contract"] = new JsonObject { ["id"] = contract } }, cancellationToken);
        return null;
    }

    // the item's supplier in its financial information (Infocom, one per item; GLPI answers 404 while there is none)
    private async Task<string?> Financed(GlpiItem item, long id, bool dryRun, Dictionary<string, long> glpiIds, CancellationToken cancellationToken)
    {
        long? supplier = null;
        if (item.InfocomSupplierKey is { } vendor)
        {
            if (!glpiIds.TryGetValue(vendor, out var found))
                return "Its vendor is not in GLPI yet.";
            supplier = found;
        }
        long? criticality = null;
        if (item.Criticality is { } level)
        {
            criticality = await Term(new GlpiTerm("business_criticity", "businesscriticities_id", "Dropdowns/BusinessCriticity", level, "business criticality"), dryRun, cancellationToken);
            if (criticality is null)
                return $"Its business criticality '{level}' is not in GLPI yet.";
        }
        var infocom = $"{item.Route}/{id}/Infocom";
        JsonObject? current;
        try
        {
            current = await glpi.Get(infocom, cancellationToken);
        }
        catch (GlpiException none) when (none.Status == System.Net.HttpStatusCode.NotFound)
        {
            current = null;
        }
        var body = new JsonObject();
        if (supplier is { } s && (long?)current?["supplier"]?["id"] != s)
            body["supplier"] = new JsonObject { ["id"] = s };
        if (criticality is { } c && (long?)current?["business_criticity"]?["id"] != c)
            body["business_criticity"] = new JsonObject { ["id"] = c };
        if (body.Count == 0)
            return null;
        if (dryRun)
            return body.ContainsKey("supplier") ? "Its vendor is not its supplier in GLPI yet." : "Its business criticality differs in GLPI.";
        if (current is null)
            await glpi.Create(infocom, body, cancellationToken);
        else
            await glpi.Update(infocom, body, cancellationToken);
        return null;
    }

    // the item's link to its vendor's Supplier (Contract_Supplier), added once through the older API: the newer one has no
    // route for it (D-45); a link to another supplier stays, the sync never removes one
    private async Task<string?> Supplied(
        string itemtype, long id, string vendor, bool dryRun, Dictionary<string, long> glpiIds, CancellationToken cancellationToken)
    {
        if (!glpiIds.TryGetValue(vendor, out var supplier))
            return "Its vendor is not in GLPI yet.";
        var links = await glpi.ListItems($"{itemtype}/{id}/{itemtype}_Supplier", cancellationToken);
        if (links.Any(link => (long?)link?["suppliers_id"] == supplier))
            return null;
        if (dryRun)
            return "Its vendor is not its supplier in GLPI yet.";
        await glpi.AddItem($"{itemtype}_Supplier", new JsonObject
        {
            [$"{itemtype.ToLowerInvariant()}s_id"] = id,
            ["suppliers_id"] = supplier,
        }, cancellationToken);
        return null;
    }

    // the software's version and its installation on each host's Computer; what is missing, for a dry run
    private async Task<List<string>> Installed(
        GlpiInstall install, long software, bool dryRun, Dictionary<string, long> glpiIds, CancellationToken cancellationToken)
    {
        var missing = new List<string>();
        var route = $"Assets/Software/{software}/Version";
        var version = (await glpi.List(route, cancellationToken))
            .FirstOrDefault(v => string.Equals((string?)v?["name"], install.Version, StringComparison.OrdinalIgnoreCase));
        long versionId;
        if (version is not null)
            versionId = (long)version["id"]!;
        else if (dryRun)
            return [$"Its version '{install.Version}' is not in GLPI yet."];
        else
            versionId = await glpi.Create(route, new JsonObject { ["name"] = install.Version }, cancellationToken);
        foreach (var host in install.HostKeys)
        {
            // GLPI installs software on a Computer; a container platform is a Cluster, which has no installations
            if (!glpiIds.TryGetValue(host, out var computer) || glpiTypes[host] != GlpiMappings.Computer)
            {
                if (!glpiIds.ContainsKey(host))
                    missing.Add("A host it runs on is not in GLPI yet.");
                continue;
            }
            var installations = $"Assets/Computer/{computer}/SoftwareInstallation";
            if ((await glpi.List(installations, cancellationToken)).Any(i => (long?)i?["softwareversion"]?["id"] == versionId))
                continue;
            if (dryRun)
                missing.Add($"It is not installed on computer {computer} yet.");
            else
                await glpi.Create(installations, new JsonObject { ["softwareversion"] = new JsonObject { ["id"] = versionId } }, cancellationToken);
        }
        return missing;
    }

    // D-97: an IP network's address and gateway, set by a change: GLPI 12.0.3's older API drops the network on an add, and
    // reads it back as an address and a netmask
    private async Task<string?> Addressed(long id, GlpiNetwork network, bool dryRun, CancellationToken cancellationToken)
    {
        var current = await glpi.GetItem(GlpiMappings.IpNetwork, id, cancellationToken);
        var held = GlpiMappings.Cidr((string?)current["address"], (string?)current["netmask"]);
        var gateway = (string?)current["gateway"] ?? "";
        if (string.Equals(held, GlpiMappings.Cidr(network.Cidr), StringComparison.OrdinalIgnoreCase)
            && string.Equals(gateway, network.Gateway ?? "", StringComparison.OrdinalIgnoreCase))
            return null;
        if (dryRun)
            return $"GLPI holds the network '{held ?? "none"}', gateway '{gateway}' instead of '{network.Cidr}', gateway '{network.Gateway ?? ""}'.";
        await glpi.UpdateItem(GlpiMappings.IpNetwork, id, new JsonObject { ["network"] = network.Cidr, ["gateway"] = network.Gateway ?? "" }, cancellationToken);
        return null;
    }

    // D-97: a network port's speed, on its Ethernet part; the older API, as the newer one has no route for a port
    private async Task<string?> Speed(long port, int speed, bool dryRun, CancellationToken cancellationToken)
    {
        var ethernet = (await glpi.ListItems($"{GlpiMappings.NetworkPort}/{port}/NetworkPortEthernet", cancellationToken)).FirstOrDefault();
        var held = (long?)ethernet?["speed"];
        if (held == speed)
            return null;
        if (dryRun)
            return $"GLPI holds the port's speed {held?.ToString(System.Globalization.CultureInfo.InvariantCulture) ?? "unset"} instead of {speed} Mbit/s.";
        if (ethernet is null)
            await glpi.AddItem("NetworkPortEthernet", new JsonObject { ["networkports_id"] = port, ["speed"] = speed }, cancellationToken);
        else
            await glpi.UpdateItem("NetworkPortEthernet", (long)ethernet["id"]!, new JsonObject { ["speed"] = speed }, cancellationToken);
        return null;
    }

    // D-97: exactly the VLANs the link carries on its port, tagged on a trunk: the port is Atlas's, so another VLAN on it goes
    private async Task<List<string>> Vlans(
        long port, IReadOnlyList<GlpiPortVlan> vlans, bool dryRun, Dictionary<string, long> glpiIds, CancellationToken cancellationToken)
    {
        var missing = new List<string>();
        var wanted = new Dictionary<long, bool>();
        foreach (var vlan in vlans)
            if (glpiIds.TryGetValue(vlan.VlanKey, out var vlanId))
                wanted[vlanId] = vlan.Tagged;
            else
                missing.Add("A VLAN it carries is not in GLPI yet.");
        var held = (await glpi.ListItems($"NetworkPort_Vlan?searchText[networkports_id]=^{port}$&range=0-999", cancellationToken))
            .OfType<JsonObject>().Where(v => (long?)v["networkports_id"] == port).ToList();
        var changes = new List<Func<Task>>();
        foreach (var (vlanId, tagged) in wanted)
        {
            var on = held.FirstOrDefault(v => (long?)v["vlans_id"] == vlanId);
            if (on is null)
                changes.Add(() => glpi.AddItem("NetworkPort_Vlan", new JsonObject { ["networkports_id"] = port, ["vlans_id"] = vlanId, ["tagged"] = tagged ? 1 : 0 }, cancellationToken));
            else if (((long?)on["tagged"] == 1) != tagged)
                changes.Add(() => glpi.UpdateItem("NetworkPort_Vlan", (long)on["id"]!, new JsonObject { ["tagged"] = tagged ? 1 : 0 }, cancellationToken));
        }
        foreach (var extra in held.Where(v => !wanted.ContainsKey((long?)v["vlans_id"] ?? 0)))
            changes.Add(() => glpi.DeleteItem("NetworkPort_Vlan", (long)extra["id"]!, cancellationToken));
        if (changes.Count > 0 && dryRun)
            missing.Add("GLPI holds other VLANs on the port.");
        else
            foreach (var change in changes)
                await change();
        return missing;
    }

    // D-97: the port connected to the port at the link's start (NetworkPort_NetworkPort, the older API); a port connected to
    // another is a difference, never changed; once the link is removed, its connection goes (the sync wrote it)
    private async Task<string?> Connected(
        long port, GlpiConnection connection, bool dryRun, Dictionary<string, long> glpiIds, CancellationToken cancellationToken)
    {
        if (!glpiIds.TryGetValue(connection.PortKey, out var other))
            return connection.Connected ? "The port at the link's start is not in GLPI yet." : null;
        var held = (await glpi.ListItems($"NetworkPort_NetworkPort?searchText[networkports_id_1]=^{port}$", cancellationToken))
            .Concat(await glpi.ListItems($"NetworkPort_NetworkPort?searchText[networkports_id_2]=^{port}$", cancellationToken))
            .OfType<JsonObject>().Where(c => (long?)c["networkports_id_1"] == port || (long?)c["networkports_id_2"] == port).ToList();
        var ours = held.FirstOrDefault(c => (long?)c["networkports_id_1"] == other || (long?)c["networkports_id_2"] == other);
        if (!connection.Connected)
        {
            if (ours is null)
                return null;
            if (dryRun)
                return "The removed link's ports are still connected in GLPI.";
            await glpi.DeleteItem("NetworkPort_NetworkPort", (long)ours["id"]!, cancellationToken);
            return null;
        }
        if (ours is not null)
            return null;
        if (held.Count > 0)
            return "In GLPI the port is connected to another port.";
        if (dryRun)
            return "The ports are not connected in GLPI yet.";
        await glpi.AddItem("NetworkPort_NetworkPort", new JsonObject { ["networkports_id_1"] = other, ["networkports_id_2"] = port }, cancellationToken);
        return null;
    }

    private async Task<(long? GlpiId, string? Difference)> Item(
        GlpiItem item, bool dryRun, Dictionary<string, long> glpiIds, CancellationToken cancellationToken)
    {
        var wanted = item.Fields.DeepClone().AsObject();
        foreach (var reference in item.References)
        {
            if (!glpiIds.TryGetValue(reference.Key, out var referenced))
                return (null, $"Its {reference.What} is not in GLPI yet.");
            // GLPI 12.0.3's newer API writes a list of groups as plain ids only, and ignores the objects it reads back
            if (reference.TypeField is { } typeField)
            {
                wanted[reference.Field] = referenced;
                wanted[typeField] = glpiTypes[reference.Key];
            }
            else
                wanted[reference.Field] = reference.Many ? new JsonArray(referenced) : new JsonObject { ["id"] = referenced };
        }
        foreach (var term in item.Vocabulary)
        {
            if (await Term(term, dryRun, cancellationToken) is not { } entry)
                return (null, term.Adds ? $"Its {term.What} '{term.Name}' is not in GLPI yet."
                    : $"GLPI has no {term.What} '{term.Name}' (provision.php sets it up).");
            wanted[term.Field] = new JsonObject { ["id"] = entry };
        }
        var atlasId = GlpiMappings.AtlasId(item.Key);
        var ids = await glpi.FindByAtlasId(item.Type, atlasId, cancellationToken);
        if (ids.Count > 1)
            return (null, $"GLPI holds {ids.Count} items with the Atlas id {atlasId}; remove all but one.");
        JsonObject? current = null;
        var adopted = false;
        if (ids.Count == 1)
            current = item.OlderOnly ? await glpi.GetItem(item.Type, ids[0], cancellationToken) : await glpi.Get($"{item.Route}/{ids[0]}", cancellationToken);
        else if (item.IsLocation)
        {
            // before D-48 the Atlas id was the Location's code: the item is taken over, its id moved into the field
            var byCode = await glpi.Search(item.Route, $"code=={atlasId}", cancellationToken);
            if (byCode.Count > 1)
                return (null, $"GLPI holds {byCode.Count} items with the code {atlasId}; remove all but one.");
            if (byCode.Count == 1)
            {
                current = byCode[0]!.AsObject();
                adopted = true;
            }
        }
        if (current is null && item.IsNamedInDropdowns)
        {
            // one made by hand (or by another Atlas) of the same name under the same parent is a to-do, not a failed run or a
            // second of the name; Atlas takes it over once it carries the Atlas id
            var parentId = (long?)wanted["parent"]?["id"];
            var sameName = (await glpi.Search(item.Route, NameFilter(item.Name), cancellationToken))
                .FirstOrDefault(other => (long?)other?["parent"]?["id"] == parentId
                    && string.Equals((string?)other?["name"], item.Name, StringComparison.OrdinalIgnoreCase));
            if (sameName is not null)
                return (null, $"GLPI already holds '{item.Name}' here (id {(long)sameName["id"]!}) without this item's Atlas id; "
                    + $"enter {atlasId} as its Atlas id (tab Atlas) so Atlas takes it over, or rename it in GLPI.");
        }
        if (current is null)
        {
            if (dryRun)
                return (null, "Not in GLPI yet.");
            // one call with the Atlas id, so no Location is ever in GLPI without it (the older API, D-45: the newer one has
            // no route for a Fields field)
            var input = Older(item, wanted);
            input[GlpiClient.AtlasIdField] = atlasId;
            // D-97: GLPI refuses an IP network added without its network, then drops it; Addressed sets it afterwards
            if (item.Network is { } network)
                input["network"] = network.Cidr;
            return (await glpi.AddItem(item.Type, input, cancellationToken), null);
        }
        var id = (long)current["id"]!;
        // an Atlas id left in the code (before D-48) goes; a code someone else gave the item stays theirs
        if (((string?)current["code"])?.StartsWith("atlas:", StringComparison.Ordinal) == true)
            wanted["code"] = "";
        // D-97: a type only the older API reaches is compared and changed in the older API's terms (a reference a plain id)
        var compared = item.OlderOnly ? Older(item, wanted) : wanted;
        var changed = Differences(compared, current);
        if (adopted)
            changed.Insert(0, "Atlas's id in the code instead of the field Atlas id");
        if (changed.Count == 0)
            return (id, null);
        if (dryRun)
            return (id, "GLPI holds " + string.Join("; ", changed) + ".");
        // the Atlas id first: a run that stops after it finds the item by its id next time
        if (adopted)
            await glpi.UpdateItem(item.Type, id, new JsonObject { [GlpiClient.AtlasIdField] = atlasId }, cancellationToken);
        if (item.OlderUpdates is { Count: > 0 } olderFields)
        {
            // GLPI 12.0.3's newer API leaves these unchanged on this type: the older API sets them (D-54)
            var older = Older(item, new JsonObject(olderFields.Where(wanted.ContainsKey)
                .Select(field => KeyValuePair.Create(field, wanted[field]?.DeepClone()))));
            foreach (var field in olderFields)
                wanted.Remove(field);
            await glpi.UpdateItem(item.Type, id, older, cancellationToken);
        }
        if (item.OlderOnly)
            await glpi.UpdateItem(item.Type, id, compared, cancellationToken);
        else
            await glpi.Update($"{item.Route}/{id}", wanted, cancellationToken);
        return (id, null);
    }

    // the newer API's fields under the older API's names: a reference is a plain id there, e.g. a parent `locations_id`
    private static JsonObject Older(GlpiItem item, JsonObject wanted)
    {
        var input = new JsonObject();
        foreach (var (field, value) in wanted)
        {
            if (item.References.FirstOrDefault(r => r.Field == field) is { } reference)
                input[reference.OlderField] = reference.Many || reference.TypeField is not null ? value?.DeepClone() : (long?)value?["id"] ?? 0;
            else if (item.Vocabulary.FirstOrDefault(t => t.Field == field) is { } term)
                input[term.OlderField] = (long?)value?["id"] ?? 0;
            else
                input[item.OlderNames?.GetValueOrDefault(field) ?? field] = value?.DeepClone();
        }
        return input;
    }

    /// <summary>The fields Atlas writes that GLPI holds otherwise, as "name 'X' instead of 'Y'".</summary>
    private static List<string> Differences(JsonObject wanted, JsonObject current)
    {
        var differences = new List<string>();
        foreach (var (field, value) in wanted)
        {
            if (value is JsonObject one)
            {
                var want = (long?)one["id"];
                var have = (long?)current[field]?["id"];
                if (want != have)
                    differences.Add($"another {field} ({Ids(have is null ? [] : [have.Value])} instead of {want})");
                continue;
            }
            if (value is JsonValue flag && flag.TryGetValue(out bool wantFlag))
            {
                var haveFlag = current[field] is JsonValue heldFlag && heldFlag.TryGetValue(out bool held) ? held : (bool?)null;
                if (wantFlag != haveFlag)
                    differences.Add($"{field} {(haveFlag is { } h ? (h ? "on" : "off") : "unset")} instead of {(wantFlag ? "on" : "off")}");
                continue;
            }
            if (value is JsonValue number && number.TryGetValue(out long wantId))
            {
                var haveId = current[field] is JsonValue held && held.TryGetValue(out long id) ? id : (long?)null;
                if (wantId != haveId)
                    differences.Add($"another {field} ({Ids(haveId is null ? [] : [haveId.Value])} instead of {wantId})");
                continue;
            }
            if (value is JsonArray many)
            {
                var want = many.Select(id => (long)id!).Order().ToList();
                var have = (current[field] as JsonArray ?? []).Select(entry => (long?)entry?["id"] ?? 0).Order().ToList();
                if (!want.SequenceEqual(have))
                    differences.Add($"another {field} ({Ids(have)} instead of {Ids(want)})");
                continue;
            }
            var wantText = (string?)value ?? "";
            var haveText = current[field] is JsonValue v && v.TryGetValue(out string? text) ? text ?? "" : "";
            if (!string.Equals(Normalize(wantText), Normalize(haveText), StringComparison.Ordinal))
                differences.Add($"{field} '{Shorten(haveText, 60)}' instead of '{Shorten(wantText, 60)}'");
        }
        return differences;
    }

    private static string Ids(IEnumerable<long> ids) =>
        ids.Any() ? string.Join(", ", ids.Select(id => id.ToString(System.Globalization.CultureInfo.InvariantCulture))) : "none";

    // an entry of one of GLPI's lists by its name, added when it is missing (not in a dry run); one lookup per run
    private async Task<long?> Term(GlpiTerm term, bool dryRun, CancellationToken cancellationToken)
    {
        if (terms.TryGetValue((term.Route, term.Name), out var known))
            return known;
        var found = (await glpi.Search(term.Route, NameFilter(term.Name), cancellationToken))
            .FirstOrDefault(entry => string.Equals((string?)entry?["name"], term.Name, StringComparison.OrdinalIgnoreCase));
        long? id = found is not null ? (long)found["id"]! : null;
        if (id is null && term.Adds && !dryRun)
            id = await glpi.Create(term.Route, new JsonObject { ["name"] = term.Name }, cancellationToken);
        if (id is { } entry)
            terms[(term.Route, term.Name)] = entry;
        return id;
    }

    // GLPI's RSQL knows no escapes: a value goes in the quotes it does not hold; one with both kinds is searched by its
    // start, and the caller compares the names
    private static string NameFilter(string name) =>
        !name.Contains('"', StringComparison.Ordinal) ? $"name==\"{name}\""
        : !name.Contains('\'', StringComparison.Ordinal) ? $"name=='{name}'"
        : $"name=like=\"{name[..name.IndexOfAny(['"', '\''])]}*\"";

    // GLPI stores text with \r\n where a form sent it; Atlas's line breaks are \n
    private static string Normalize(string text) => text.Replace("\r\n", "\n", StringComparison.Ordinal).Trim();

    /// <summary>
    /// A note from text that is partly GLPI's: its answer to a refused call, or a value held there. It is cut to the note's
    /// length, and U+0000, which GLPI can hold and the event store refuses (400 <c>Text.Nul</c>, Tarol 0.8.0-beta.4), is shown as
    /// U+FFFD: otherwise the note is refused, so the item's outcome or the end of the run is never recorded.
    /// </summary>
    /// <param name="text">The text; never empty.</param>
    /// <returns>The note.</returns>
    public static GlpiNote Note(string text) => GlpiNote.Create(Shorten(text.Replace('\0', '\uFFFD'))).GetValueOrThrow();

    private static string Shorten(string text, int length = 2000) => text.Length <= length ? text : text[..(length - 1)] + "…";
}
