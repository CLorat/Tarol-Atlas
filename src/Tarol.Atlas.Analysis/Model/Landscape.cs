using System.Text.Json.Nodes;
using System.Text.Json.Serialization;
using Tarol.Atlas.Language;

namespace Tarol.Atlas.Analysis.Model;

// The resolved model: flattened, indexed, inherited values filled in. Shapes and JSON names follow the prototype's
// types.ts, so the viewer reads the same structure (docs/port-notes.md lists the differences).

/// <summary>Where a declaration comes from.</summary>
public sealed class SourceRef
{
    public required string File { get; set; }

    public int Line { get; set; }

    public int Column { get; set; }

    internal static SourceRef Of(SourceSpan span) => new() { File = span.File, Line = span.Line, Column = span.Column };
}

/// <summary>A port or a port range; an empty list of ranges means any port.</summary>
public readonly record struct PortRange(int From, int To);

public sealed class Layout
{
    public List<string> After { get; set; } = [];

    public List<string> Before { get; set; } = [];

    /// <summary><c>first</c> or <c>last</c>.</summary>
    public string? Column { get; set; }

    public bool? Collapsed { get; set; }

    public bool? Hidden { get; set; }
}

public sealed class DiagramSpec
{
    public string? Direction { get; set; }

    public string? Spacing { get; set; }

    public string? Detail { get; set; }
}

public sealed class ZoneDisplay
{
    public required string Color { get; set; }

    public required string Subtitle { get; set; }

    public List<string> Systems { get; set; } = [];
}

public sealed class Zone
{
    internal Zone Copy() => (Zone)MemberwiseClone();

    public required string Id { get; set; }

    public required string Name { get; set; }

    public required string Trust { get; set; }

    public string? Icon { get; set; }

    public List<string> Cidrs { get; set; } = [];

    public int? Vlan { get; set; }

    public string? Parent { get; set; }

    public bool Microsegmented { get; set; }

    public Layout? Layout { get; set; }

    /// <summary>Set by derived views (system groups); overrides the trust styling.</summary>
    public ZoneDisplay? Display { get; set; }

    public string? Description { get; set; }

    public JsonObject Meta { get; set; } = [];

    public required SourceRef Source { get; set; }

    [JsonIgnore]
    internal SourceSpan Span { get; set; }
}

public sealed class ElementInterface
{
    public required string Id { get; set; }

    public required string Name { get; set; }

    public required string Protocol { get; set; }

    public List<PortRange> Ports { get; set; } = [];

    public string? App { get; set; }

    public required string Exposure { get; set; }

    public string? Endpoint { get; set; }

    public string? Description { get; set; }

    public JsonObject Meta { get; set; } = [];

    /// <summary>Set when the interface was added by an aspect.</summary>
    public string? Aspect { get; set; }

    internal ElementInterface With(string aspect) => new()
    {
        Id = Id,
        Name = Name,
        Protocol = Protocol,
        Ports = Ports,
        App = App,
        Exposure = Exposure,
        Endpoint = Endpoint,
        Description = Description,
        Meta = (JsonObject)Meta.DeepClone(),
        Aspect = aspect,
    };
}

/// <summary>Protection needs: <c>normal</c> &lt; <c>high</c> &lt; <c>very-high</c>.</summary>
public sealed class CiaSpec
{
    public string? C { get; set; }

    public string? I { get; set; }

    public string? A { get; set; }

    internal string? this[char d] => d switch { 'c' => C, 'i' => I, _ => A };
}

public sealed class CiaWhy
{
    public List<string> C { get; set; } = [];

    public List<string> I { get; set; } = [];

    public List<string> A { get; set; } = [];

    internal List<string> this[char d]
    {
        get => d switch { 'c' => C, 'i' => I, _ => A };
        set
        {
            switch (d)
            {
                case 'c':
                    C = value;
                    break;
                case 'i':
                    I = value;
                    break;
                default:
                    A = value;
                    break;
            }
        }
    }
}

/// <summary>Effective protection needs with an explanation per dimension.</summary>
public sealed class Cia
{
    public string C { get; set; } = "normal";

    public string I { get; set; } = "normal";

    public string A { get; set; } = "normal";

    public CiaWhy Why { get; set; } = new();

    internal string this[char d]
    {
        get => d switch { 'c' => C, 'i' => I, _ => A };
        set
        {
            switch (d)
            {
                case 'c':
                    C = value;
                    break;
                case 'i':
                    I = value;
                    break;
                default:
                    A = value;
                    break;
            }
        }
    }

    internal Cia Clone() => new() { C = C, I = I, A = A, Why = new CiaWhy { C = [.. Why.C], I = [.. Why.I], A = [.. Why.A] } };
}

public sealed class Element
{
    internal Element Copy() => (Element)MemberwiseClone();

    public required string Id { get; set; }

    public required string Name { get; set; }

    public required string Kind { get; set; }

    public string? Icon { get; set; }

    /// <summary>Explicit aspect opt-ins and opt-outs (<c>!id</c>).</summary>
    public List<string> AspectRefs { get; set; } = [];

    /// <summary>Systems, own or inherited from the parent.</summary>
    public List<string> Systems { get; set; } = [];

    public string? Zone { get; set; }

    /// <summary>
    /// Where the hardware stands (a <see cref="Location"/> id), as declared; elements nested in or running on another element
    /// inherit their place from it (the viewer follows the chain, the model does not copy it).
    /// </summary>
    public string? Location { get; set; }

    public string? Parent { get; set; }

    public string? Tech { get; set; }

    public string? Owner { get; set; }

    public string? Description { get; set; }

    /// <summary>Who makes or sells it (a <c>vendor</c> id).</summary>
    public string? Vendor { get; set; }

    /// <summary>Who supports or operates it under contract (<c>vendor</c> ids); <c>null</c> when nobody.</summary>
    public List<string>? SupportBy { get; set; }

    public List<string> Ips { get; set; } = [];

    public List<string> Tags { get; set; } = [];

    public List<ElementInterface> Interfaces { get; set; } = [];

    public Dictionary<string, string> Links { get; set; } = [];

    public JsonObject Meta { get; set; } = [];

    public required SourceRef Source { get; set; }

    public string? Redundancy { get; set; }

    public CiaSpec? CiaOverride { get; set; }

    public string? CiaReason { get; set; }

    /// <summary>Effective protection needs (from systems, things running on it, overrides).</summary>
    public Cia? Cia { get; set; }

    /// <summary>Set when the element represents a device profile (and its VPN pool).</summary>
    public string? Profile { get; set; }

    public string? Vpn { get; set; }

    public Layout? Layout { get; set; }

    public string? Hostname { get; set; }

    /// <summary>Asset names; <c>null</c> = not given, <see cref="NotTracked"/> = <c>false</c> in the source.</summary>
    [JsonIgnore]
    public List<string>? Inventory { get; set; }

    [JsonIgnore]
    public List<string>? Monitor { get; set; }

    /// <summary>Marks <c>inventory false</c> / <c>monitor false</c>.</summary>
    public static readonly List<string> NotTracked = ["false"];

    [JsonPropertyName("inventory")]
    public JsonNode? InventoryJson => TrackJson(Inventory);

    [JsonPropertyName("monitor")]
    public JsonNode? MonitorJson => TrackJson(Monitor);

    private static JsonNode? TrackJson(List<string>? v) =>
        v is null ? null : ReferenceEquals(v, NotTracked) ? JsonValue.Create(false) : new JsonArray([.. v.Select(x => (JsonNode?)x)]);

    [JsonIgnore]
    internal SourceSpan Span { get; set; }

    [JsonIgnore]
    internal SourceSpan ZoneSpan { get; set; }

    [JsonIgnore]
    internal SourceSpan LocationSpan { get; set; }
}

public sealed class Role
{
    public required string Id { get; set; }

    public required string Name { get; set; }

    public string? Description { get; set; }

    public string? Group { get; set; }

    public bool Privileged { get; set; }

    public List<string> Profiles { get; set; } = [];

    /// <summary><c>element:interface</c> (or element) targets.</summary>
    public List<string> Access { get; set; } = [];

    public List<string> Software { get; set; } = [];

    /// <summary>Generated connections.</summary>
    public List<string> Connections { get; set; } = [];

    public JsonObject Meta { get; set; } = [];

    public required SourceRef Source { get; set; }

    [JsonIgnore]
    internal SourceSpan Span { get; set; }
}

public sealed class InventoryMatch
{
    public List<string>? Type { get; set; }

    public List<string>? Group { get; set; }

    public string? Name { get; set; }

    public List<string>? Itemtype { get; set; }
}

public sealed class DeviceProfile
{
    public required string Id { get; set; }

    public required string Name { get; set; }

    public required string Kind { get; set; }

    public string? Description { get; set; }

    public bool Shared { get; set; }

    public List<string> Roles { get; set; } = [];

    public int? Count { get; set; }

    public string? ManagedBy { get; set; }

    public List<string> Controls { get; set; } = [];

    /// <summary>Diagram elements: on site and one per VPN pool.</summary>
    public List<string> Elements { get; set; } = [];

    public string? Level { get; set; }

    public string? LevelWhy { get; set; }

    public List<string> Required { get; set; } = [];

    public List<string> Missing { get; set; } = [];

    public List<string> Software { get; set; } = [];

    public InventoryMatch? Inventory { get; set; }

    public required SourceRef Source { get; set; }

    [JsonIgnore]
    internal SourceSpan Span { get; set; }
}

public sealed class VpnPool
{
    public required string Profile { get; set; }

    public required string Cidr { get; set; }

    public required string Zone { get; set; }

    public required string Element { get; set; }
}

public sealed class VpnSite
{
    public required string Gateway { get; set; }

    public List<string> Zones { get; set; } = [];

    public List<string> Networks { get; set; } = [];
}

public sealed class Vpn
{
    public required string Id { get; set; }

    public required string Name { get; set; }

    public required string Type { get; set; }

    public string? Ike { get; set; }

    public string? Proposal { get; set; }

    public string? Gateway { get; set; }

    public List<string> Auth { get; set; } = [];

    public List<VpnPool> Pools { get; set; } = [];

    public List<VpnSite> Sites { get; set; } = [];

    public string? Description { get; set; }

    public JsonObject Meta { get; set; } = [];

    public required SourceRef Source { get; set; }

    [JsonIgnore]
    internal SourceSpan Span { get; set; }
}

public sealed class Process
{
    public required string Id { get; set; }

    public required string Name { get; set; }

    public string? Description { get; set; }

    public string? Owner { get; set; }

    public string? Hours { get; set; }

    public required Cia Cia { get; set; }

    public string? Rto { get; set; }

    public string? Rpo { get; set; }

    public List<string> Systems { get; set; } = [];

    public Dictionary<string, string> Links { get; set; } = [];

    public JsonObject Meta { get; set; } = [];

    public required SourceRef Source { get; set; }

    [JsonIgnore]
    internal SourceSpan Span { get; set; }
}

/// <summary>Which findings a risk covers. All given criteria must match.</summary>
public sealed class RiskMatch
{
    public List<string>? Code { get; set; }

    public List<string>? Refs { get; set; }

    public string? From { get; set; }

    public string? To { get; set; }

    public string? Message { get; set; }
}

public sealed class Risk
{
    public required string Id { get; set; }

    public required string Title { get; set; }

    public string? Description { get; set; }

    public string? Owner { get; set; }

    public required string Status { get; set; }

    public List<RiskMatch> Covers { get; set; } = [];

    public List<string> Systems { get; set; } = [];

    public List<string> Elements { get; set; } = [];

    /// <summary>Manual level, or the highest level of the covered findings.</summary>
    public required string Level { get; set; }

    public string? AcceptedBy { get; set; }

    public string? AcceptedOn { get; set; }

    public string? Until { get; set; }

    public string? Reason { get; set; }

    public string? Treatment { get; set; }

    public string? Change { get; set; }

    public JsonObject Meta { get; set; } = [];

    public required SourceRef Source { get; set; }

    /// <summary>Accepted and not expired.</summary>
    public bool Accepted { get; set; }

    public bool Expired { get; set; }

    /// <summary>Days until the acceptance expires (negative = expired).</summary>
    public int? DaysLeft { get; set; }

    /// <summary>Keys of the findings it covers.</summary>
    public List<string> Findings { get; set; } = [];

    [JsonIgnore]
    internal bool ManualLevel { get; set; }

    [JsonIgnore]
    internal SourceSpan Span { get; set; }
}

public sealed class Connection
{
    public required string Id { get; set; }

    public required string From { get; set; }

    public required string To { get; set; }

    public string? ToInterface { get; set; }

    public required string Type { get; set; }

    public required string Protocol { get; set; }

    public List<PortRange> Ports { get; set; } = [];

    public string? App { get; set; }

    public bool? Encrypted { get; set; }

    public string? Auth { get; set; }

    public string? Access { get; set; }

    public string? Description { get; set; }

    public List<string> Data { get; set; } = [];

    public JsonObject Meta { get; set; } = [];

    public required SourceRef Source { get; set; }

    /// <summary>Set when generated by a cross-cutting aspect.</summary>
    public string? Aspect { get; set; }

    [JsonIgnore]
    internal SourceSpan Span { get; set; }
}

public sealed class SystemInfo
{
    internal SystemInfo Copy() => (SystemInfo)MemberwiseClone();

    public required string Id { get; set; }

    public required string Name { get; set; }

    public string? Description { get; set; }

    public string? Owner { get; set; }

    public string? Icon { get; set; }

    public required string Color { get; set; }

    public string? Criticality { get; set; }

    /// <summary><c>on-prem</c>, <c>hosted</c> or <c>saas</c>; not given: unknown.</summary>
    public string? Hosting { get; set; }

    public string? Vendor { get; set; }

    public List<string>? SupportBy { get; set; }

    public Dictionary<string, string> Links { get; set; } = [];

    public JsonObject Meta { get; set; } = [];

    public List<string> Members { get; set; } = [];

    public required SourceRef Source { get; set; }

    public CiaSpec? CiaOverride { get; set; }

    public string? CiaReason { get; set; }

    public Cia Cia { get; set; } = new();

    public List<string> Processes { get; set; } = [];

    public bool? Hidden { get; set; }

    /// <summary>Strictest RTO / RPO of its processes.</summary>
    public string? Rto { get; set; }

    public string? Rpo { get; set; }

    [JsonIgnore]
    internal SourceSpan Span { get; set; }
}

/// <summary>A contract with a vendor: when it ends and how long before that it must be cancelled.</summary>
public sealed class Contract
{
    public string? Id { get; set; }

    /// <summary>The end date, <c>yyyy-MM-dd</c>.</summary>
    public string? Ends { get; set; }

    /// <summary>The notice period: <c>3m</c>, <c>6w</c>, <c>30d</c>, <c>1y</c>.</summary>
    public string? Notice { get; set; }

    public string? Sla { get; set; }

    /// <summary>The last day to give notice (<see cref="Ends"/> minus <see cref="Notice"/>), when both are given.</summary>
    public string? NoticeBy { get; set; }
}

/// <summary>A vendor, supplier, SaaS provider, hoster or contractor: who the landscape depends on outside the company.</summary>
public sealed class Vendor
{
    internal Vendor Copy() => (Vendor)MemberwiseClone();

    public required string Id { get; set; }

    public required string Name { get; set; }

    /// <summary><c>vendor</c>, <c>saas-provider</c>, <c>hosting</c>, <c>support</c>, <c>supplier</c>, <c>contractor</c>.</summary>
    public List<string> Roles { get; set; } = [];

    public string? Description { get; set; }

    /// <summary>Who in the company manages the relationship.</summary>
    public string? Owner { get; set; }

    public string? Contact { get; set; }

    public string? Support { get; set; }

    public string? Url { get; set; }

    public Contract? Contract { get; set; }

    /// <summary>A data processing agreement exists (<c>true</c>), does not (<c>false</c>) or is not known.</summary>
    public bool? Dpa { get; set; }

    public List<string> Certifications { get; set; } = [];

    public Dictionary<string, string> Links { get; set; } = [];

    public JsonObject Meta { get; set; } = [];

    /// <summary>The systems it makes, provides or supports.</summary>
    public List<string> Systems { get; set; } = [];

    /// <summary>The elements it makes or supports (directly, not through a system).</summary>
    public List<string> Elements { get; set; } = [];

    public required SourceRef Source { get; set; }

    [JsonIgnore]
    internal SourceSpan Span { get; set; }
}

/// <summary>A physical place: a site, building, floor, room or rack (Atlas only).</summary>
public sealed class Location
{
    public required string Id { get; set; }

    public required string Name { get; set; }

    /// <summary><c>site</c>, <c>building</c>, <c>floor</c>, <c>room</c> or <c>rack</c>.</summary>
    public required string Level { get; set; }

    /// <summary>The location it is in (nested or <c>parent</c>); <c>null</c> at the top.</summary>
    public string? Parent { get; set; }

    public string? Address { get; set; }

    public string? Description { get; set; }

    public string? Icon { get; set; }

    public Dictionary<string, string> Links { get; set; } = [];

    public JsonObject Meta { get; set; } = [];

    public required SourceRef Source { get; set; }

    [JsonIgnore]
    internal SourceSpan Span { get; set; }
}

public sealed class Aspect
{
    internal Aspect Copy() => (Aspect)MemberwiseClone();

    public required string Id { get; set; }

    public required string Name { get; set; }

    public string? Description { get; set; }

    public string? Icon { get; set; }

    public required string Color { get; set; }

    public string? Target { get; set; }

    public string? TargetInterface { get; set; }

    public required string Direction { get; set; }

    public required string Type { get; set; }

    public List<string> Members { get; set; } = [];

    public List<string> Expected { get; set; } = [];

    public List<string> Gaps { get; set; } = [];

    public required string Severity { get; set; }

    public required SourceRef Source { get; set; }
}

public sealed class FirewallRule
{
    public required string Id { get; set; }

    public string? Device { get; set; }

    public List<string> From { get; set; } = [];

    public List<string> To { get; set; } = [];

    public required string Protocol { get; set; }

    /// <summary>Empty = any port.</summary>
    public List<PortRange> Ports { get; set; } = [];

    public required string Action { get; set; }

    public string? Comment { get; set; }

    public string? Ticket { get; set; }

    public JsonObject Meta { get; set; } = [];

    public required SourceRef Source { get; set; }

    [JsonIgnore]
    internal SourceSpan Span { get; set; }
}

public sealed class PolicyDeny
{
    public List<string> From { get; set; } = [];

    public List<string> To { get; set; } = [];

    public List<PortRange> Ports { get; set; } = [];
}

public sealed class PolicyEncryption
{
    public List<string> From { get; set; } = [];

    public List<string> To { get; set; } = [];
}

public sealed class Policy
{
    public required string Id { get; set; }

    public string? Description { get; set; }

    public required string Severity { get; set; }

    public PolicyDeny? Deny { get; set; }

    public PolicyEncryption? RequireEncryption { get; set; }

    public required SourceRef Source { get; set; }

    [JsonIgnore]
    internal SourceSpan Span { get; set; }
}

/// <summary>The whole landscape after resolving.</summary>
public sealed class Landscape
{
    internal Landscape Copy() => (Landscape)MemberwiseClone();

    public string Title { get; set; } = "Landscape";

    public List<Zone> Zones { get; set; } = [];

    public List<Element> Elements { get; set; } = [];

    public List<Connection> Connections { get; set; } = [];

    public List<FirewallRule> Firewall { get; set; } = [];

    public List<Policy> Policies { get; set; } = [];

    public List<Aspect> Aspects { get; set; } = [];

    public List<SystemInfo> Systems { get; set; } = [];

    public List<Process> Processes { get; set; } = [];

    public List<Risk> Risks { get; set; } = [];

    public List<Role> Roles { get; set; } = [];

    public List<DeviceProfile> Profiles { get; set; } = [];

    public List<Vpn> Vpns { get; set; } = [];

    public List<Vendor> Vendors { get; set; } = [];

    /// <summary>Sites, buildings, floors, rooms and racks, in declaration order with parents before their children.</summary>
    public List<Location> Locations { get; set; } = [];

    /// <summary>Required device controls per protection level.</summary>
    public Dictionary<string, List<string>> Baselines { get; set; } = [];

    /// <summary>Where live data comes from (no secrets).</summary>
    public JsonObject Integrations { get; set; } = [];

    public DiagramSpec Diagram { get; set; } = new();
}
