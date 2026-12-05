namespace Tarol.Atlas.Language.Services;

/// <summary>
/// The values a property takes (docs/language/reference.md) and the kinds of items a reference names. Used by completion and
/// hover; the resolver checks the same lists.
/// </summary>
public static class Vocabulary
{
    public static readonly IReadOnlyList<string> Trust = ["untrusted", "partner", "low", "medium", "high", "restricted"];
    public static readonly IReadOnlyList<string> Exposure = ["public", "partner", "internal", "private"];
    public static readonly IReadOnlyList<string> Protocols = ["tcp", "udp", "icmp", "any"];
    public static readonly IReadOnlyList<string> Levels = ["normal", "high", "very-high"];

    public static readonly IReadOnlyList<string> ElementKinds =
    [
        "person", "external", "system", "service", "webapp", "database", "queue", "cache", "storage",
        "loadbalancer", "gateway", "firewall", "host", "vm", "cluster", "namespace", "container", "function", "saas",
        "fileshare", "directory", "security", "monitoring", "backup", "mail", "proxy", "router", "switch", "vpn",
        "printer", "scanner", "device", "laptop", "desktop", "smartphone", "tablet", "camera", "plc", "sensor", "access-point",
    ];

    /// <summary>
    /// The kinds that are hardware with a place of their own, so they take a <c>location</c>. Every other kind (services,
    /// databases, VMs, clusters, SaaS, people …) is placed by the hardware it runs on (<c>location-on-logical</c>).
    /// </summary>
    public static readonly IReadOnlyList<string> PhysicalKinds =
    [
        "host", "storage", "firewall", "router", "switch", "loadbalancer", "gateway", "proxy", "vpn", "access-point",
        "printer", "scanner", "device", "laptop", "desktop", "smartphone", "tablet", "camera", "plc", "sensor",
    ];

    public static readonly IReadOnlyList<string> DeviceKinds = ["laptop", "desktop", "smartphone", "tablet", "scanner", "device"];
    public static readonly IReadOnlyList<string> ConnectionTypes = ["sync", "async", "data", "replication", "management", "monitoring", "auth", "dns", "backup"];

    public static readonly IReadOnlyList<string> VendorRoles = ["vendor", "saas-provider", "hosting", "support", "supplier", "contractor"];
    public static readonly IReadOnlyList<string> Hosting = ["on-prem", "hosted", "saas"];

    /// <summary>The values of a property: (construct, node key) → values.</summary>
    public static IReadOnlyList<string> ValuesOf(TypeDef type, string key)
    {
        ArgumentNullException.ThrowIfNull(type);
        return (type.Name, key) switch
        {
            ("zone" or "vpn", "trust") => Trust,
            ("interface", "exposure") => Exposure,
            ("interface" or "connection" or "access" or "rule", "protocol") => Protocols,
            ("element", "kind") => ElementKinds,
            ("element", "redundancy") => ["none", "active-passive", "active-active", "cluster"],
            ("cia", "c" or "i" or "a") => Levels,
            ("file", "baselines") => Levels,
            ("system", "criticality") or ("risk", "level") => ["low", "medium", "high", "critical"],
            ("risk", "status") => ["open", "mitigating", "accepted", "closed"],
            ("rule", "action") => ["allow", "deny"],
            ("policy" or "aspect", "severity") => ["error", "warning", "info"],
            ("connection" or "access", "type") => ConnectionTypes,
            ("connection" or "access", "access") => ["read", "write", "read-write"],
            ("connection" or "access" or "aspect", "auth") => ["mtls", "jwt", "password", "none"],
            ("diagram", "direction") => ["right", "down"],
            ("diagram", "spacing") => ["compact", "normal", "wide"],
            ("diagram", "detail") => ["simple", "detailed"],
            ("layout", "column") => ["first", "last"],
            ("profile", "kind") => DeviceKinds,
            ("vpn", "type") => ["site-to-site", "point-to-site"],
            ("vendor", "roles") => VendorRoles,
            ("system", "hosting") => Hosting,
            _ => [],
        };
    }

    /// <summary>
    /// The kinds of items a reference property names: (construct, node key) → <c>zone</c>, <c>element</c>, <c>interface</c>
    /// (<c>element:interface</c>), <c>system</c>, <c>aspect</c>, <c>profile</c>, <c>role</c>, <c>vendor</c>, <c>location</c>.
    /// </summary>
    public static IReadOnlyList<string> ReferencesOf(TypeDef type, string key)
    {
        ArgumentNullException.ThrowIfNull(type);
        return (type.Name, key) switch
        {
            ("zone", "parent") or ("element" or "profile" or "pool" or "system", "zone") or ("site" or "selector", "zones") => ["zone"],
            ("element", "parent") or ("rule" or "vpn" or "site", "device" or "gateway") or ("risk", "elements") => ["element"],
            ("selector", "ids" or "exclude" or "runsOn") or ("covers", "refs") => ["element"],
            ("connection" or "access", "to") => ["element", "interface"],
            ("connection", "from") => ["element", "zone"],
            ("rule" or "deny" or "require-encryption", "from" or "to") => ["zone", "element"],
            ("layout", "after" or "before") => ["element", "zone"],
            ("element" or "process" or "risk" or "selector", "systems") => ["system"],
            ("element", "aspects") => ["aspect"],
            ("role", "profiles") or ("pool", "profile") => ["profile"],
            ("profile", "roles") => ["role"],
            ("system" or "element", "vendor" or "supportBy") => ["vendor"],
            ("element", "location") or ("location", "parent") => ["location"],
            _ => [],
        };
    }
}
