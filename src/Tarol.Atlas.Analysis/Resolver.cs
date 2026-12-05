using System.Globalization;
using System.Text;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Tarol.Atlas.Analysis.Model;
using Tarol.Atlas.Language;
using Tarol.Atlas.Language.Services;

namespace Tarol.Atlas.Analysis;

/// <summary>
/// Merges all files into one flattened, indexed landscape (the prototype's resolve.ts, statement by statement, so findings,
/// their order and their messages match). Structural problems are findings, never exceptions, so the viewer can still show
/// what is valid.
/// </summary>
public static partial class Resolver
{
    [GeneratedRegex("^[A-Za-z0-9][A-Za-z0-9_.-]*$")]
    private static partial Regex IdRe();

    [GeneratedRegex(@"^\d{4}-\d{2}-\d{2}$")]
    private static partial Regex DateRe();

    [GeneratedRegex(@"\{(\w+)\}")]
    private static partial Regex PlaceholderRe();

    // the allowed values live in the language's vocabulary (completion offers the same lists)
    private static readonly IReadOnlyList<string> Trust = Vocabulary.Trust;
    private static readonly IReadOnlyList<string> ExposureValues = Vocabulary.Exposure;
    private static readonly IReadOnlyList<string> Protocols = Vocabulary.Protocols;
    internal static readonly IReadOnlyList<string> Kinds = Vocabulary.ElementKinds;
    private static readonly IReadOnlyList<string> DeviceKinds = Vocabulary.DeviceKinds;
    private static readonly string[] SystemPalette = ["#2563eb", "#db2777", "#059669", "#d97706", "#7c3aed", "#0891b2", "#dc2626", "#4f46e5", "#65a30d", "#c2410c"];
    private static readonly IReadOnlyList<string> ConnectionTypes = Vocabulary.ConnectionTypes;
    private static readonly string[] RiskStatus = ["open", "mitigating", "accepted", "closed"];
    private static readonly string[] RiskLevels = ["low", "medium", "high", "critical"];
    private static readonly string[] SaasOnly = ["zone", "tech"];
    private static readonly string[] Redundancies = ["none", "active-passive", "active-active", "cluster"];

    /// <summary>The resolved landscape and the findings resolving produced.</summary>
    public sealed record Result(Landscape Landscape, List<Finding> Findings);

    public static Result Resolve(IReadOnlyList<SourceFile> files)
    {
        ArgumentNullException.ThrowIfNull(files);
        var r = new Run();
        r.Execute(files);
        return new Result(r.L, r.F.Items);
    }

    /// <summary><c>JSON.stringify</c> of an id, as the prototype's messages show it.</summary>
    internal static string Q(string? s)
    {
        if (s is null)
        {
            return "undefined";
        }

        var sb = new StringBuilder("\"");
        foreach (var c in s)
        {
            sb.Append(c switch
            {
                '"' => "\\\"",
                '\\' => "\\\\",
                '\n' => "\\n",
                '\t' => "\\t",
                _ => c.ToString(),
            });
        }

        return sb.Append('"').ToString();
    }

    internal static JsonObject Meta(Node? node) => node is MapNode m ? (JsonObject)Json(m)! : [];

    private static JsonNode? Json(Node? node) => node switch
    {
        ScalarNode s => JsonValue.Create(s.Value),
        ListNode l => new JsonArray([.. l.Items.Select(Json)]),
        MapNode m => new JsonObject(m.Entries.Select(e => KeyValuePair.Create(e.Key, Json(e.Value)))),
        _ => null,
    };

    private static Dictionary<string, string> Links(Node? node)
    {
        var result = new Dictionary<string, string>(StringComparer.Ordinal);
        if (node is MapNode m)
        {
            foreach (var e in m.Entries)
            {
                if (e.Value is ScalarNode s)
                {
                    result[e.Key] = s.Value;
                }
            }
        }

        return result;
    }

    private static bool? Flag(MapNode m, string key) => m.Str(key) switch
    {
        "true" => true,
        "false" => false,
        _ => null,
    };

    private static int? Int(string? s) => int.TryParse(s, NumberStyles.AllowLeadingSign, CultureInfo.InvariantCulture, out var n) ? n : null;

    private static string Encode(string s)
    {
        // encodeURIComponent: everything but A-Z a-z 0-9 - _ . ! ~ * ' ( )
        var sb = new StringBuilder();
        foreach (var b in Encoding.UTF8.GetBytes(s))
        {
            var c = (char)b;
            if (char.IsAsciiLetterOrDigit(c) || "-_.!~*'()".Contains(c, StringComparison.Ordinal))
            {
                sb.Append(c);
            }
            else
            {
                sb.Append('%').Append(b.ToString("X2", CultureInfo.InvariantCulture));
            }
        }

        return sb.ToString();
    }

    /// <summary>What an element declaration says, from the source or made up for a device profile or a VPN pool.</summary>
    private sealed class ElementInput
    {
        public string? Id { get; init; }

        public string? Name { get; init; }

        public string? Kind { get; init; }

        public string? Icon { get; init; }

        public List<string> Aspects { get; init; } = [];

        public List<string> Systems { get; init; } = [];

        public string? Zone { get; init; }

        public SourceSpan ZoneSpan { get; init; }

        public string? Location { get; init; }

        public SourceSpan LocationSpan { get; init; }

        public string? Parent { get; init; }

        public string? Tech { get; init; }

        public string? Owner { get; init; }

        public string? Description { get; init; }

        public string? Vendor { get; init; }

        public List<string> SupportBy { get; init; } = [];

        public List<string> Ip { get; init; } = [];

        public List<string> Tags { get; init; } = [];

        public IReadOnlyList<MapNode> Interfaces { get; init; } = [];

        public IReadOnlyList<MapNode> Children { get; init; } = [];

        public IReadOnlyList<MapNode> Connections { get; init; } = [];

        public Dictionary<string, string> Links { get; init; } = [];

        public JsonObject Meta { get; init; } = [];

        public MapNode? Cia { get; init; }

        public string? CiaReason { get; init; }

        public string? Redundancy { get; init; }

        public MapNode? Layout { get; init; }

        public string? Hostname { get; init; }

        public List<string>? Inventory { get; init; }

        public List<string>? Monitor { get; init; }

        public SourceSpan Span { get; init; }

        public static ElementInput From(MapNode e) => new()
        {
            Id = e.Str("id"),
            Name = e.Str("name"),
            Kind = e.Str("kind"),
            Icon = e.Str("icon"),
            Aspects = [.. e.Strs("aspects")],
            Systems = [.. e.Strs("systems")],
            Zone = e.Str("zone"),
            ZoneSpan = e.Text("zone")?.Span ?? e.Span,
            Location = e.Str("location"),
            LocationSpan = e.Text("location")?.Span ?? e.Span,
            Parent = e.Str("parent"),
            Tech = e.Str("tech"),
            Owner = e.Str("owner"),
            Description = e.Str("description"),
            Vendor = e.Str("vendor"),
            SupportBy = [.. e.Strs("supportBy")],
            Ip = [.. e.Strs("ip")],
            Tags = [.. e.Strs("tags")],
            Interfaces = e.Items("interfaces"),
            Children = e.Items("children"),
            Connections = e.Items("connections"),
            Links = Resolver.Links(e["links"]),
            Meta = Resolver.Meta(e["meta"]),
            Cia = e.Obj("cia"),
            CiaReason = e.Str("ciaReason"),
            Redundancy = e.Str("redundancy"),
            Layout = e.Obj("layout"),
            Hostname = e.Str("hostname"),
            Inventory = Tracked(e, "inventory"),
            Monitor = Tracked(e, "monitor"),
            Span = e.Span,
        };

        private static List<string>? Tracked(MapNode e, string key) =>
            !e.Has(key) ? null : e.Strs(key) is ["false"] ? Element.NotTracked : [.. e.Strs(key)];
    }

    private sealed class ZoneInput
    {
        public string? Id { get; init; }

        public string? Name { get; init; }

        public string? Icon { get; init; }

        public string? Trust { get; init; }

        public List<string> Cidrs { get; init; } = [];

        public string? Vlan { get; init; }

        public List<ZoneInput> Zones { get; init; } = [];

        public string? Parent { get; init; }

        public bool Microsegmented { get; init; }

        public MapNode? Layout { get; init; }

        public string? Description { get; init; }

        public JsonObject Meta { get; init; } = [];

        public SourceSpan Span { get; init; }

        public static ZoneInput From(MapNode z) => new()
        {
            Id = z.Str("id"),
            Name = z.Str("name"),
            Icon = z.Str("icon"),
            Trust = z.Str("trust"),
            Cidrs = [.. z.Strs("cidrs")],
            Vlan = z.Str("vlan"),
            Zones = [.. z.Items("zones").Select(From)],
            Parent = z.Str("parent"),
            Microsegmented = z.Str("microsegmented") == "true",
            Layout = z.Obj("layout"),
            Description = z.Str("description"),
            Meta = Resolver.Meta(z["meta"]),
            Span = z.Span,
        };
    }

    private sealed class ConnSpec
    {
        public string? Id { get; init; }

        public required string From { get; init; }

        public required string To { get; init; }

        public string? Type { get; init; }

        public string? Protocol { get; init; }

        public List<string>? Port { get; init; }

        public string? App { get; init; }

        public bool? Encrypted { get; init; }

        public string? Auth { get; init; }

        public string? Access { get; init; }

        public string? Description { get; init; }

        public List<string> Data { get; init; } = [];

        public JsonObject Meta { get; init; } = [];

        public string? Aspect { get; init; }

        public SourceSpan Span { get; init; }

        public static ConnSpec Of(MapNode c, string? from = null, string? id = null, string? type = null, string? description = null, JsonObject? meta = null) => new()
        {
            Id = id ?? c.Str("id"),
            From = from ?? c.Str("from") ?? "",
            To = c.Str("to") ?? "",
            Type = c.Str("type") ?? type,
            Protocol = c.Str("protocol"),
            Port = c.Has("port") ? [.. c.Strs("port")] : null,
            App = c.Str("app"),
            Encrypted = Flag(c, "encrypted"),
            Auth = c.Str("auth"),
            Access = c.Str("access"),
            Description = c.Str("description") ?? description,
            Data = [.. c.Strs("data")],
            Meta = meta ?? Resolver.Meta(c["meta"]),
            Span = c.Span,
        };
    }

    private sealed class Run
    {
        public Landscape L { get; } = new();

        public FindingSink F { get; } = new();

        private readonly List<ConnSpec> _connSpecs = [];
        private readonly List<(string Ref, List<string> Ids, SourceSpan Span)> _layoutRefs = [];
        private readonly Dictionary<string, string> _ids = new(StringComparer.Ordinal);
        private readonly List<(SystemInfo System, MapNode Spec)> _systemSpecs = [];
        private readonly HashSet<string> _madeForSaas = new(StringComparer.Ordinal);
        private readonly List<Location> _locations = [];

        private void Err(string code, string message, List<string> refs, SourceSpan span) => F.Error(code, message, refs, span);

        private void Warn(string code, string message, List<string> refs, SourceSpan span) => F.Warn(code, message, refs, span);

        private Layout? LayoutOf(MapNode? h, string reference)
        {
            if (h is null)
            {
                return null;
            }

            var column = h.Str("column");
            if (column is not null and not "first" and not "last")
            {
                Warn("invalid-value", $"{reference}: layout.column must be first or last", [], h.Span);
            }

            var after = h.Strs("after").ToList();
            var before = h.Strs("before").ToList();
            _layoutRefs.Add((reference, [.. after, .. before], h.Span));
            return new Layout
            {
                After = after,
                Before = before,
                Column = column is "first" or "last" ? column : null,
                Collapsed = Flag(h, "collapsed"),
                Hidden = Flag(h, "hidden"),
            };
        }

        private CiaSpec? CiaOf(MapNode? spec, string context)
        {
            if (spec is null)
            {
                return null;
            }

            var result = new CiaSpec { C = spec.Str("c"), I = spec.Str("i"), A = spec.Str("a") };
            if (spec.Entries.Count == 0 || new[] { result.C, result.I, result.A }.Any(v => v is not null && CiaRules.Rank(v) < 0))
            {
                Err("invalid-value", $"{context}: cia must look like {{ c: normal|high|very-high, i: …, a: … }}", [], spec.Span);
                return null;
            }

            return result;
        }

        private bool Claim(string? id, string what, SourceSpan span)
        {
            if (id is null || !IdRe().IsMatch(id))
            {
                Err("invalid-id", $"{what} has invalid or missing id {Q(id)}", [], span);
                return false;
            }

            if (_ids.TryGetValue(id, out var previous))
            {
                Err("duplicate-id", $"id \"{id}\" ({what}) already used by {previous}", [id], span);
                return false;
            }

            _ids[id] = $"{what} in {span.File}";
            return true;
        }

        private void AddZone(ZoneInput z, string? parent = null)
        {
            if (!Claim(z.Id, "zone", z.Span))
            {
                return;
            }

            var id = z.Id!;
            if (z.Trust is not null && !Trust.Contains(z.Trust))
            {
                Err("invalid-value", $"zone {id}: unknown trust \"{z.Trust}\"", [id], z.Span);
            }

            int? vlan = null;
            if (z.Vlan is not null)
            {
                vlan = Int(z.Vlan);
                if (vlan is not (>= 1 and <= 4094))
                {
                    Err("invalid-value", $"zone {id}: vlan must be 1-4094", [id], z.Span);
                }
            }

            foreach (var c in z.Cidrs)
            {
                try
                {
                    Net.ParseCidr(c);
                }
                catch (FormatException e)
                {
                    Err("invalid-cidr", $"zone {id}: {e.Message}", [id], z.Span);
                }
            }

            L.Zones.Add(new Zone
            {
                Id = id,
                Name = z.Name ?? id,
                Trust = z.Trust ?? "medium",
                Icon = z.Icon,
                Cidrs = z.Cidrs,
                Vlan = vlan,
                Parent = z.Parent ?? parent,
                Microsegmented = z.Microsegmented,
                Layout = LayoutOf(z.Layout, $"zone {id}"),
                Description = z.Description,
                Meta = z.Meta,
                Source = SourceRef.Of(z.Span),
                Span = z.Span,
            });
            foreach (var child in z.Zones)
            {
                AddZone(child, id);
            }
        }

        private ElementInterface? ParseInterface(MapNode i, string owner, List<string> refs)
        {
            var id = i.Str("id");
            if (id is null || !IdRe().IsMatch(id))
            {
                Err("invalid-id", $"element {owner}: interface with invalid id {Q(id)}", refs, i.Span);
                return null;
            }

            var exposure = i.Str("exposure");
            var protocol = i.Str("protocol");
            if (exposure is not null && !ExposureValues.Contains(exposure))
            {
                Err("invalid-value", $"{owner}:{id}: unknown exposure \"{exposure}\"", refs, i.Span);
            }

            if (protocol is not null && !Protocols.Contains(protocol))
            {
                Err("invalid-value", $"{owner}:{id}: unknown protocol \"{protocol}\"", refs, i.Span);
            }

            List<PortRange> ports = [];
            try
            {
                ports = Net.ParsePorts(i.Has("port") ? i.Strs("port") : null);
            }
            catch (FormatException e)
            {
                Err("invalid-port", $"{owner}:{id}: {e.Message}", refs, i.Span);
            }

            return new ElementInterface
            {
                Id = id,
                Name = i.Str("name") ?? id,
                Protocol = protocol ?? "tcp",
                Ports = ports,
                App = i.Str("app"),
                Exposure = exposure ?? "internal",
                Endpoint = i.Str("endpoint"),
                Description = i.Str("description"),
                Meta = Resolver.Meta(i["meta"]),
            };
        }

        private void AddElement(ElementInput e, string? parent = null)
        {
            if (!Claim(e.Id, "element", e.Span))
            {
                return;
            }

            var id = e.Id!;
            if (e.Kind is not null && !Kinds.Contains(e.Kind))
            {
                Warn("unknown-kind", $"element {id}: unknown kind \"{e.Kind}\"", [id], e.Span);
            }

            var interfaces = new List<ElementInterface>();
            var interfaceIds = new HashSet<string>(StringComparer.Ordinal);
            foreach (var i in e.Interfaces)
            {
                var parsed = ParseInterface(i, id, [id]);
                if (parsed is null)
                {
                    continue;
                }

                if (!interfaceIds.Add(parsed.Id))
                {
                    Err("duplicate-id", $"element {id}: duplicate interface \"{parsed.Id}\"", [id], i.Span);
                    continue;
                }

                interfaces.Add(parsed);
            }

            foreach (var ip in e.Ip)
            {
                try
                {
                    Net.ParseCidr(ip);
                }
                catch (FormatException x)
                {
                    Err("invalid-ip", $"element {id}: {x.Message}", [id], e.Span);
                }
            }

            L.Elements.Add(new Element
            {
                Id = id,
                Name = e.Name ?? id,
                Kind = e.Kind ?? "service",
                Icon = e.Icon,
                AspectRefs = e.Aspects,
                Systems = e.Systems,
                Zone = e.Zone,
                ZoneSpan = e.ZoneSpan,
                Location = e.Location,
                LocationSpan = e.LocationSpan,
                Parent = e.Parent ?? parent,
                Tech = e.Tech,
                Owner = e.Owner,
                Description = e.Description,
                Vendor = e.Vendor,
                SupportBy = e.SupportBy.Count > 0 ? e.SupportBy : null,
                Ips = e.Ip,
                Tags = e.Tags,
                Interfaces = interfaces,
                Links = e.Links,
                Meta = e.Meta,
                Source = SourceRef.Of(e.Span),
                Span = e.Span,
                Redundancy = e.Redundancy,
                CiaOverride = CiaOf(e.Cia, $"element {id}"),
                CiaReason = e.CiaReason,
                Layout = LayoutOf(e.Layout, $"element {id}"),
                Hostname = e.Hostname,
                Inventory = e.Inventory,
                Monitor = e.Monitor,
            });
            if (e.Redundancy is not null && !Redundancies.Contains(e.Redundancy))
            {
                Warn("invalid-value", $"element {id}: redundancy must be none, active-passive, active-active or cluster", [id], e.Span);
            }

            foreach (var c in e.Connections)
            {
                _connSpecs.Add(ConnSpec.Of(c, from: c.Str("from") ?? id));
            }

            foreach (var child in e.Children)
            {
                AddElement(ElementInput.From(child), id);
            }
        }

        public void Execute(IReadOnlyList<SourceFile> files)
        {
            var aspectSpecs = new List<MapNode>();
            var riskSpecs = new List<MapNode>();
            var roleSpecs = new List<MapNode>();
            var profileSpecs = new List<MapNode>();
            var vpnSpecs = new List<MapNode>();

            // Pass 1: zones and elements (the id table is complete before references are resolved)
            foreach (var file in files)
            {
                var data = file.Root;
                if (data.Str("title") is { Length: > 0 } title)
                {
                    L.Title = title;
                }

                if (data.Obj("diagram") is { } d)
                {
                    var direction = d.Str("direction");
                    if (direction is not null and not "right" and not "down")
                    {
                        Warn("invalid-value", "diagram.direction must be right or down", [], d.Span);
                    }
                    else if (direction is not null)
                    {
                        L.Diagram.Direction = direction;
                    }

                    var spacing = d.Str("spacing");
                    if (spacing is not null and not "compact" and not "normal" and not "wide")
                    {
                        Warn("invalid-value", "diagram.spacing must be compact, normal or wide", [], d.Span);
                    }
                    else if (spacing is not null)
                    {
                        L.Diagram.Spacing = spacing;
                    }

                    var detail = d.Str("detail");
                    if (detail is not null and not "simple" and not "detailed")
                    {
                        Warn("invalid-value", "diagram.detail must be simple or detailed", [], d.Span);
                    }
                    else if (detail is not null)
                    {
                        L.Diagram.Detail = detail;
                    }
                }

                foreach (var z in data.Items("zones"))
                {
                    AddZone(ZoneInput.From(z));
                }

                foreach (var e in data.Items("elements"))
                {
                    AddElement(ElementInput.From(e));
                }

                foreach (var c in data.Items("connections"))
                {
                    _connSpecs.Add(ConnSpec.Of(c));
                }

                aspectSpecs.AddRange(data.Items("aspects"));
                foreach (var s in data.Items("systems"))
                {
                    // systems have their own id namespace (a system "erp" and a server "erp" may coexist)
                    var sid = s.Str("id");
                    var duplicate = L.Systems.Exists(x => x.Id == sid);
                    if (sid is null || !IdRe().IsMatch(sid) || duplicate)
                    {
                        Err(duplicate ? "duplicate-id" : "invalid-id", $"system with invalid or duplicate id {Q(sid)}", [], s.Span);
                        continue;
                    }

                    var hosting = s.Str("hosting");
                    if (hosting is not null && !Vocabulary.Hosting.Contains(hosting))
                    {
                        Warn("invalid-value", $"system {sid}: hosting must be on-prem, hosted or saas", [], s.Span);
                        hosting = null;
                    }

                    var system = new SystemInfo
                    {
                        Id = sid,
                        Name = s.Str("name") ?? sid,
                        Description = s.Str("description"),
                        Owner = s.Str("owner"),
                        Icon = s.Str("icon"),
                        Color = s.Str("color") ?? SystemPalette[L.Systems.Count % SystemPalette.Length],
                        Criticality = s.Str("criticality"),
                        Hosting = hosting,
                        Vendor = s.Str("vendor"),
                        SupportBy = s.Has("supportBy") ? [.. s.Strs("supportBy")] : null,
                        Links = Links(s["links"]),
                        Meta = Meta(s["meta"]),
                        Source = SourceRef.Of(s.Span),
                        Span = s.Span,
                        CiaOverride = CiaOf(s.Obj("cia"), $"system {sid}"),
                        CiaReason = s.Str("ciaReason"),
                        Hidden = s.Obj("layout")?.Str("hidden") == "true",
                    };
                    L.Systems.Add(system);
                    _systemSpecs.Add((system, s));
                }

                foreach (var v in data.Items("vendors"))
                {
                    AddVendor(v);
                }

                AddLocations(data, null);

                foreach (var p in data.Items("processes"))
                {
                    var pid = p.Str("id");
                    if (pid is null || !IdRe().IsMatch(pid) || L.Processes.Exists(x => x.Id == pid))
                    {
                        Err("invalid-id", $"process with invalid or duplicate id {Q(pid)}", [], p.Span);
                        continue;
                    }

                    var cia = new Cia();
                    if (CiaOf(p.Obj("cia"), $"process {pid}") is { } spec)
                    {
                        cia.C = spec.C ?? cia.C;
                        cia.I = spec.I ?? cia.I;
                        cia.A = spec.A ?? cia.A;
                    }

                    if (!p.Has("cia"))
                    {
                        Warn("cia-missing", $"process {pid} has no protection needs (cia) – assuming normal", [], p.Span);
                    }

                    L.Processes.Add(new Process
                    {
                        Id = pid,
                        Name = p.Str("name") ?? pid,
                        Description = p.Str("description"),
                        Owner = p.Str("owner"),
                        Hours = p.Str("hours"),
                        Cia = cia,
                        Rto = p.Str("rto"),
                        Rpo = p.Str("rpo"),
                        Systems = [.. p.Strs("systems")],
                        Links = Links(p["links"]),
                        Meta = Meta(p["meta"]),
                        Source = SourceRef.Of(p.Span),
                        Span = p.Span,
                    });
                }

                riskSpecs.AddRange(data.Items("risks"));
                roleSpecs.AddRange(data.Items("roles"));
                profileSpecs.AddRange(data.Items("profiles"));
                vpnSpecs.AddRange(data.Items("vpns"));
                if (data.Obj("integrations") is { } integrations)
                {
                    foreach (var e in integrations.Entries)
                    {
                        if (e.Key is not ("glpi" or "prometheus" or "alertmanager" or "grafana"))
                        {
                            Warn("invalid-value", $"integrations: unknown key \"{e.Key}\"", [], e.KeySpan);
                        }
                        else if (e.Value is not MapNode v || v["url"] is not ScalarNode)
                        {
                            Err("invalid-value", $"integrations.{e.Key} needs a url", [], e.KeySpan);
                        }
                        else
                        {
                            L.Integrations[e.Key] = Meta(v);
                        }
                    }
                }

                if (data.Obj("baselines") is { } baselines)
                {
                    foreach (var e in baselines.Entries)
                    {
                        if (e.Key is not ("normal" or "high" or "very-high"))
                        {
                            Err("invalid-value", $"baselines: unknown level \"{e.Key}\" (normal, high, very-high)", [], e.KeySpan);
                        }
                        else
                        {
                            L.Baselines[e.Key] = e.Value is ListNode l ? [.. l.Items.OfType<ScalarNode>().Select(s => s.Value)] : [];
                        }
                    }
                }
            }

            AddSaasElements();
            ResolveProfiles(profileSpecs);
            ResolveVpns(vpnSpecs);
            var zoneById = L.Zones.ToDictionary(z => z.Id);
            var elById = L.Elements.ToDictionary(e => e.Id);
            foreach (var v in L.Vpns)
            {
                if (v.Gateway is not null && !elById.ContainsKey(v.Gateway))
                {
                    Err("unknown-ref", $"vpn {v.Id}: unknown gateway \"{v.Gateway}\"", [], v.Span);
                }

                foreach (var site in v.Sites)
                {
                    if (!elById.ContainsKey(site.Gateway))
                    {
                        Err("unknown-ref", $"vpn {v.Id}: unknown gateway \"{site.Gateway}\"", [], v.Span);
                    }

                    foreach (var z in site.Zones.Where(z => !zoneById.ContainsKey(z)))
                    {
                        Err("unknown-ref", $"vpn {v.Id}: unknown zone \"{z}\"", [], v.Span);
                    }

                    foreach (var n in site.Networks)
                    {
                        try
                        {
                            Net.ParseCidr(n);
                        }
                        catch (FormatException x)
                        {
                            Err("invalid-cidr", $"vpn {v.Id}: {x.Message}", [], v.Span);
                        }
                    }
                }
            }

            foreach (var z in L.Zones)
            {
                if (z.Parent is not null && !zoneById.ContainsKey(z.Parent))
                {
                    Err("unknown-ref", $"zone {z.Id}: unknown parent zone \"{z.Parent}\"", [z.Id], z.Span);
                }
            }

            foreach (var e in L.Elements)
            {
                if (e.Parent is not null && !elById.ContainsKey(e.Parent))
                {
                    Err("unknown-ref", $"element {e.Id}: unknown parent \"{e.Parent}\"", [e.Id], e.Span);
                    e.Parent = null;
                }
            }

            foreach (var e in L.Elements)
            {
                var seen = new HashSet<string>(StringComparer.Ordinal) { e.Id };
                var p = e.Parent;
                while (p is not null)
                {
                    if (!seen.Add(p))
                    {
                        Err("cycle", $"element {e.Id}: parent chain contains a cycle", [e.Id], e.Span);
                        e.Parent = null;
                        break;
                    }

                    p = elById.GetValueOrDefault(p)?.Parent;
                }
            }

            foreach (var e in L.Elements)
            {
                if (e.Zone is not null && !zoneById.ContainsKey(e.Zone))
                {
                    Err("unknown-ref", $"element {e.Id}: unknown zone \"{e.Zone}\"", [e.Id], e.ZoneSpan);
                    e.Zone = null;
                }
            }

            string? ZoneOf(Element e, int depth) =>
                e.Zone ?? (e.Parent is not null && depth < 64 ? ZoneOf(elById[e.Parent], depth + 1) : null);
            foreach (var e in L.Elements)
            {
                var z = ZoneOf(e, 0);
                if (z is null && e.Kind != "system")
                {
                    Warn("no-zone", $"element {e.Id} has no zone (neither directly nor via parent) – firewall checks are skipped for it", [e.Id], e.Span);
                }

                e.Zone = z;
            }

            ResolveSystems(elById);
            ResolveVendors();
            ResolveLocations();
            ResolveAspects(zoneById, elById, aspectSpecs);
            ResolveRoles(roleSpecs);
            ResolveConnections(elById);
            ResolveFirewall(files, zoneById, elById);
            ResolveRisks(riskSpecs, elById);
            foreach (var (reference, refIds, span) in _layoutRefs)
            {
                foreach (var id in refIds.Where(id => !_ids.ContainsKey(id)))
                {
                    Warn("unknown-ref", $"{reference}: layout refers to unknown element or zone \"{id}\"", [], span);
                }
            }

            GrafanaLinks();
            CiaRules.Compute(L, F);
        }

        private void ResolveProfiles(List<MapNode> specs)
        {
            foreach (var p in specs)
            {
                var before = L.Elements.Count;
                var kind = p.Str("kind");
                if (kind is not null && !DeviceKinds.Contains(kind))
                {
                    Err("invalid-value", $"profile {p.Str("id")}: kind must be {string.Join(", ", DeviceKinds)}", [], p.Span);
                }

                var name = p.Str("name") ?? p.Str("id");
                var count = p.Str("count");
                var hasCount = count is { Length: > 0 } and not "0";
                var meta = Meta(p["meta"]);
                if (hasCount)
                {
                    meta["count"] = Int(count) is { } n ? JsonValue.Create(n) : JsonValue.Create(count);
                }

                if (p.Str("managedBy") is { } managedBy)
                {
                    meta["managedBy"] = managedBy;
                }

                AddElement(new ElementInput
                {
                    Id = p.Str("id"),
                    Name = hasCount && name is not null && !name.Contains('×', StringComparison.Ordinal) ? $"{name} (×{count})" : name,
                    Kind = kind ?? "laptop",
                    Zone = p.Str("zone"),
                    ZoneSpan = p.Text("zone")?.Span ?? p.Span,
                    Ip = [.. p.Strs("ip")],
                    Owner = p.Str("owner"),
                    Description = p.Str("description"),
                    Links = Links(p["links"]),
                    Meta = meta,
                    Span = p.Span,
                });
                if (L.Elements.Count == before)
                {
                    continue; // invalid or duplicate id
                }

                var id = p.Str("id")!;
                L.Elements[before].Profile = id;
                var inventory = p.Obj("inventory");
                L.Profiles.Add(new DeviceProfile
                {
                    Id = id,
                    Name = p.Str("name") ?? id,
                    Kind = kind ?? "laptop",
                    Description = p.Str("description"),
                    Shared = p.Str("shared") == "true",
                    Roles = [.. p.Strs("roles")],
                    Count = Int(count),
                    ManagedBy = p.Str("managedBy"),
                    Controls = [.. p.Strs("controls")],
                    Elements = [id],
                    Inventory = inventory is null ? null : new InventoryMatch
                    {
                        Type = inventory.Has("type") ? [.. inventory.Strs("type")] : null,
                        Group = inventory.Has("group") ? [.. inventory.Strs("group")] : null,
                        Name = inventory.Str("name"),
                        Itemtype = inventory.Has("itemtype") ? [.. inventory.Strs("itemtype")] : null,
                    },
                    Source = SourceRef.Of(p.Span),
                    Span = p.Span,
                });
            }
        }

        private void ResolveVpns(List<MapNode> specs)
        {
            foreach (var v in specs)
            {
                var id = v.Str("id");
                if (id is null || !IdRe().IsMatch(id) || L.Vpns.Exists(x => x.Id == id))
                {
                    Err("invalid-id", $"vpn with invalid or duplicate id {Q(id)}", [], v.Span);
                    continue;
                }

                var type = v.Str("type");
                if (type is not ("site-to-site" or "point-to-site"))
                {
                    Err("invalid-value", $"vpn {id}: type must be site-to-site or point-to-site", [], v.Span);
                    continue;
                }

                var vpn = new Vpn
                {
                    Id = id,
                    Name = v.Str("name") ?? id,
                    Type = type,
                    Ike = v.Str("ike"),
                    Proposal = v.Str("proposal"),
                    Gateway = v.Str("gateway"),
                    Auth = [.. v.Strs("auth")],
                    Sites = [.. v.Items("sites").Select(s => new VpnSite { Gateway = s.Str("gateway") ?? "undefined", Zones = [.. s.Strs("zones")], Networks = [.. s.Strs("networks")] })],
                    Description = v.Str("description"),
                    Meta = Meta(v["meta"]),
                    Source = SourceRef.Of(v.Span),
                    Span = v.Span,
                };
                if (type == "point-to-site")
                {
                    var pools = v.Items("pools").Where(pl =>
                    {
                        if (L.Profiles.Exists(x => x.Id == pl.Str("profile")))
                        {
                            return true;
                        }

                        Err("unknown-ref", $"vpn {id}: unknown device profile \"{pl.Str("profile") ?? "undefined"}\"", [], pl.Span);
                        return false;
                    }).ToList();
                    var trust = v.Str("trust") ?? "low";
                    string PoolZone(MapNode pl) => pl.Str("zone") ?? $"{id}-{pl.Str("profile")}";
                    AddZone(new ZoneInput
                    {
                        Id = id,
                        Name = vpn.Name,
                        Icon = "lock",
                        Trust = trust,
                        Zones = [.. pools.Select(pl => new ZoneInput
                        {
                            Id = PoolZone(pl),
                            Name = $"{L.Profiles.First(x => x.Id == pl.Str("profile")).Name} pool",
                            Trust = trust,
                            Cidrs = [.. pl.Strs("cidr")],
                            Span = pl.Span,
                        })],
                        Span = v.Span,
                    });
                    foreach (var pl in pools)
                    {
                        var profile = L.Profiles.First(x => x.Id == pl.Str("profile"));
                        var baseElement = L.Elements.First(e => e.Id == profile.Id);
                        var elementId = $"{profile.Id}--{id}";
                        var before = L.Elements.Count;
                        AddElement(new ElementInput
                        {
                            Id = elementId,
                            Name = $"{baseElement.Name} via {vpn.Name}",
                            Kind = baseElement.Kind,
                            Zone = PoolZone(pl),
                            ZoneSpan = pl.Span,
                            Meta = (JsonObject)baseElement.Meta.DeepClone(),
                            Span = pl.Span,
                        });
                        if (L.Elements.Count == before)
                        {
                            continue;
                        }

                        L.Elements[before].Profile = profile.Id;
                        L.Elements[before].Vpn = id;
                        profile.Elements.Add(elementId);
                        vpn.Pools.Add(new VpnPool { Profile = profile.Id, Cidr = pl.Str("cidr") ?? "", Zone = PoolZone(pl), Element = elementId });
                    }
                }
                else if (vpn.Sites.Count != 2)
                {
                    Err("invalid-value", $"vpn {id}: a site-to-site VPN needs exactly two sites", [], v.Span);
                }

                L.Vpns.Add(vpn);
            }
        }

        private void AddVendor(MapNode v)
        {
            // vendors have their own id namespace, like systems
            var id = v.Str("id");
            var duplicate = L.Vendors.Exists(x => x.Id == id);
            if (id is null || !IdRe().IsMatch(id) || duplicate)
            {
                Err(duplicate ? "duplicate-id" : "invalid-id", $"vendor with invalid or duplicate id {Q(id)}", [], v.Span);
                return;
            }

            var roles = v.Strs("roles").ToList();
            foreach (var role in roles.Where(r => !Vocabulary.VendorRoles.Contains(r)))
            {
                Warn("invalid-value", $"vendor {id}: unknown role \"{role}\" ({string.Join(", ", Vocabulary.VendorRoles)})", [], v.Span);
            }

            L.Vendors.Add(new Vendor
            {
                Id = id,
                Name = v.Str("name") ?? id,
                Roles = [.. roles.Where(Vocabulary.VendorRoles.Contains)],
                Description = v.Str("description"),
                Owner = v.Str("owner"),
                Contact = v.Str("contact"),
                Support = v.Str("support"),
                Url = v.Str("url"),
                Contract = ContractOf(v.Obj("contract"), id),
                Dpa = Flag(v, "dpa"),
                Certifications = [.. v.Strs("certifications")],
                Links = Links(v["links"]),
                Meta = Meta(v["meta"]),
                Source = SourceRef.Of(v.Span),
                Span = v.Span,
            });
        }

        /// <summary>The locations declared in <paramref name="map"/> (the file or a location), parents before children.</summary>
        private void AddLocations(MapNode map, string? parent)
        {
            var declared = Schema.LocationLevels
                .SelectMany(level => map.Items(level + "s").Select(l => (Level: level, Node: l)))
                .OrderBy(x => x.Node.Span.Line).ThenBy(x => x.Node.Span.Column);
            foreach (var (level, l) in declared)
            {
                // locations have their own id namespace, like vendors
                var id = l.Str("id");
                var duplicate = _locations.Exists(x => x.Id == id);
                if (id is null || !IdRe().IsMatch(id) || duplicate)
                {
                    Err(duplicate ? "duplicate-id" : "invalid-id", $"{level} with invalid or duplicate id {Q(id)}", [], l.Span);
                    continue;
                }

                _locations.Add(new Location
                {
                    Id = id,
                    Name = l.Str("name") ?? id,
                    Level = level,
                    Parent = l.Str("parent") ?? parent,
                    Address = l.Str("address"),
                    Description = l.Str("description"),
                    Icon = l.Str("icon"),
                    Links = Links(l["links"]),
                    Meta = Meta(l["meta"]),
                    Source = SourceRef.Of(l.Span),
                    Span = l.Span,
                });
                AddLocations(l, id);
            }
        }

        /// <summary>
        /// Checks the locations' parents (known, no cycle, a higher level) and the elements' locations (known, on hardware), and
        /// lists the locations in declaration order with every parent before its children.
        /// </summary>
        private void ResolveLocations()
        {
            var byId = _locations.ToDictionary(l => l.Id, StringComparer.Ordinal);
            var rank = Schema.LocationLevels.Select((level, i) => (level, i)).ToDictionary(x => x.level, x => x.i, StringComparer.Ordinal);
            int Rank(Location l) => rank[l.Level];
            foreach (var l in _locations)
            {
                if (l.Parent is null)
                {
                    continue;
                }

                if (!byId.TryGetValue(l.Parent, out var parent))
                {
                    Err("unknown-ref", $"{l.Level} {l.Id}: unknown parent location \"{l.Parent}\"", [], l.Span);
                    l.Parent = null;
                }
                else if (Rank(parent) >= Rank(l))
                {
                    Err("location-level", $"{parent.Level} {parent.Id} cannot contain {l.Level} {l.Id} – a location contains only lower levels (site, building, floor, room, rack)", [], l.Span);
                }
            }

            foreach (var l in _locations)
            {
                var seen = new HashSet<string>(StringComparer.Ordinal);
                for (var p = l.Parent; p is not null; p = byId[p].Parent)
                {
                    if (p == l.Id)
                    {
                        Err("cycle", $"{l.Level} {l.Id}: parent chain contains a cycle", [], l.Span);
                        l.Parent = null;
                        break;
                    }

                    if (!seen.Add(p))
                    {
                        break; // a cycle further up, reported for its own members
                    }
                }
            }

            var placed = new HashSet<string>(StringComparer.Ordinal);
            void Place(Location l)
            {
                if (!placed.Add(l.Id))
                {
                    return;
                }

                if (l.Parent is not null)
                {
                    Place(byId[l.Parent]);
                }

                L.Locations.Add(l);
            }

            foreach (var l in _locations)
            {
                Place(l);
            }

            foreach (var e in L.Elements.Where(e => e.Location is not null))
            {
                if (!byId.ContainsKey(e.Location!))
                {
                    Err("unknown-ref", $"element {e.Id}: unknown location \"{e.Location}\"", [e.Id], e.LocationSpan);
                    e.Location = null;
                }
                else if (Kinds.Contains(e.Kind) && !Vocabulary.PhysicalKinds.Contains(e.Kind))
                {
                    Warn("location-on-logical", $"element {e.Id} is a {e.Kind}, not hardware: it runs on hardware – give the location to what it runs on", [e.Id], e.LocationSpan);
                }
            }
        }

        private Contract? ContractOf(MapNode? c, string vendor)
        {
            if (c is null)
            {
                return null;
            }

            var ends = c.Str("ends");
            var notice = c.Str("notice");
            DateOnly? end = null;
            if (ends is not null)
            {
                if (DateRe().IsMatch(ends) && DateOnly.TryParseExact(ends, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var d))
                {
                    end = d;
                }
                else
                {
                    Warn("invalid-value", $"vendor {vendor}: contract ends must be a date (yyyy-MM-dd)", [], c.Span);
                }
            }

            string? noticeBy = null;
            if (notice is not null)
            {
                if (Period(notice) is not { } subtract)
                {
                    Warn("invalid-value", $"vendor {vendor}: contract notice must look like 30d, 6w, 3m or 1y", [], c.Span);
                }
                else if (end is { } e)
                {
                    noticeBy = subtract(e).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
                }
            }

            return new Contract { Id = c.Str("id"), Ends = end is null ? null : ends, Notice = notice, Sla = c.Str("sla"), NoticeBy = noticeBy };
        }

        /// <summary>A period (<c>30d</c>, <c>6w</c>, <c>3m</c>, <c>1y</c>) as a function that goes back that far from a date.</summary>
        private static Func<DateOnly, DateOnly>? Period(string text)
        {
            if (text.Length < 2 || Int(text[..^1]) is not { } n || n < 0)
            {
                return null;
            }

            return text[^1] switch
            {
                'd' => d => d.AddDays(-n),
                'w' => d => d.AddDays(-7 * n),
                'm' => d => d.AddMonths(-n),
                'y' => d => d.AddYears(-n),
                _ => null,
            };
        }

        /// <summary>
        /// A SaaS system (<c>hosting saas</c>) that no element belongs to gets one, with the system's id, so it is drawn, can
        /// be connected to and carries its protection needs; its zone, technology and interfaces are written on the system.
        /// </summary>
        private void AddSaasElements()
        {
            var used = L.Elements.SelectMany(e => e.Systems).ToHashSet(StringComparer.Ordinal);
            foreach (var (system, spec) in _systemSpecs)
            {
                var own = SaasOnly.Where(spec.Has).Concat(spec.Items("interfaces").Count > 0 ? ["interface"] : []).ToList();
                if (system.Hosting != "saas" || used.Contains(system.Id))
                {
                    if (own.Count > 0)
                    {
                        Warn("invalid-value", $"system {system.Id}: {string.Join(", ", own)} only apply to a SaaS system without elements (hosting saas) – write them on its elements", [], spec.Span);
                    }

                    continue;
                }

                if (_ids.TryGetValue(system.Id, out var taken))
                {
                    Err("duplicate-id", $"SaaS system {system.Id} has no elements and its id is already used by {taken} – add `systems {system.Id}` to that element or rename one of them", [system.Id], spec.Span);
                    continue;
                }

                _madeForSaas.Add(system.Id);
                AddElement(new ElementInput
                {
                    Id = system.Id,
                    Name = system.Name,
                    Kind = "saas",
                    Icon = system.Icon,
                    Systems = [system.Id],
                    Zone = spec.Str("zone"),
                    ZoneSpan = spec.Text("zone")?.Span ?? spec.Span,
                    Tech = spec.Str("tech"),
                    Owner = system.Owner,
                    Description = system.Description,
                    Vendor = system.Vendor,
                    SupportBy = system.SupportBy ?? [],
                    Interfaces = spec.Items("interfaces"),
                    Span = spec.Span,
                });
            }
        }

        private void ResolveVendors()
        {
            var byId = L.Vendors.ToDictionary(v => v.Id, StringComparer.Ordinal);
            List<Vendor> Known(string what, string? vendor, List<string>? supportBy, SourceSpan span, List<string> refs)
            {
                var result = new List<Vendor>();
                foreach (var id in (vendor is null ? supportBy ?? [] : [vendor, .. supportBy ?? []]).Distinct(StringComparer.Ordinal))
                {
                    if (byId.TryGetValue(id, out var v))
                    {
                        result.Add(v);
                    }
                    else
                    {
                        Err("unknown-ref", $"{what}: unknown vendor \"{id}\"", refs, span);
                    }
                }

                return result;
            }

            List<string>? Keep(List<string>? ids) => ids?.Where(byId.ContainsKey).ToList() is { Count: > 0 } kept ? kept : null;
            foreach (var s in L.Systems)
            {
                foreach (var v in Known($"system {s.Id}", s.Vendor, s.SupportBy, s.Span, []))
                {
                    v.Systems.Add(s.Id);
                }

                s.Vendor = s.Vendor is not null && byId.ContainsKey(s.Vendor) ? s.Vendor : null;
                s.SupportBy = Keep(s.SupportBy);
                if (s.Hosting == "saas" && s.Vendor is null && s.SupportBy is null)
                {
                    Warn("saas-without-vendor", $"SaaS system {s.Id} names no vendor – who provides it, under which contract?", [], s.Span);
                }
            }

            var systemById = L.Systems.ToDictionary(s => s.Id, StringComparer.Ordinal);
            foreach (var e in L.Elements)
            {
                var made = _madeForSaas.Contains(e.Id);
                foreach (var v in made ? [] : Known($"element {e.Id}", e.Vendor, e.SupportBy, e.Span, [e.Id]))
                {
                    v.Elements.Add(e.Id);
                }

                e.Vendor = e.Vendor is not null && byId.ContainsKey(e.Vendor) ? e.Vendor : null;
                e.SupportBy = Keep(e.SupportBy);
                if (e.Kind == "saas" && !made && e.Vendor is null && e.SupportBy is null
                    && !e.Systems.Exists(s => systemById[s] is { } sys && (sys.Vendor is not null || sys.SupportBy is not null)))
                {
                    Warn("saas-without-vendor", $"SaaS element {e.Id} names no vendor, nor does a system it belongs to", [e.Id], e.Span);
                }
            }
        }

        private void ResolveSystems(Dictionary<string, Element> elById)
        {
            var systemById = L.Systems.ToDictionary(s => s.Id);
            foreach (var e in L.Elements)
            {
                foreach (var s in e.Systems.Where(s => !systemById.ContainsKey(s)))
                {
                    Err("unknown-ref", $"element {e.Id}: unknown system \"{s}\"", [e.Id], e.Span);
                }

                e.Systems = [.. e.Systems.Where(systemById.ContainsKey)];
            }

            // inherit from the nearest ancestor that belongs to a system
            foreach (var e in L.Elements)
            {
                if (e.Systems.Count > 0 || e.Parent is null)
                {
                    continue;
                }

                var p = elById[e.Parent];
                for (var depth = 0; p.Systems.Count == 0 && p.Parent is not null && depth <= 64; depth++)
                {
                    p = elById[p.Parent];
                }

                e.Systems = [.. p.Systems];
            }

            foreach (var e in L.Elements)
            {
                foreach (var s in e.Systems)
                {
                    systemById[s].Members.Add(e.Id);
                }
            }

            foreach (var s in L.Systems.Where(s => s.Members.Count == 0))
            {
                Warn("empty-system", $"system {s.Id} has no members", [], s.Span);
            }

            foreach (var p in L.Processes)
            {
                foreach (var sid in p.Systems.Where(sid => !systemById.ContainsKey(sid)))
                {
                    Err("unknown-ref", $"process {p.Id}: unknown system \"{sid}\"", [], p.Span);
                }

                p.Systems = [.. p.Systems.Where(systemById.ContainsKey)];
                if (p.Systems.Count == 0)
                {
                    Warn("process-without-systems", $"process {p.Id} uses no systems", [], p.Span);
                }
            }

            if (L.Processes.Count > 0)
            {
                var used = L.Processes.SelectMany(p => p.Systems).ToHashSet(StringComparer.Ordinal);
                foreach (var s in L.Systems.Where(s => !used.Contains(s.Id)))
                {
                    F.Add(Sev.Info, "system-without-process", $"system {s.Id} supports no business process – its protection needs default to normal", [], s.Span);
                }
            }
        }

        private void ResolveAspects(Dictionary<string, Zone> zoneById, Dictionary<string, Element> elById, List<MapNode> specs)
        {
            var systemIds = L.Systems.Select(s => s.Id).ToHashSet(StringComparer.Ordinal);
            var aspectIds = new HashSet<string>(StringComparer.Ordinal);
            List<string> AncestorsOf(string id)
            {
                var result = new List<string>();
                var p = elById.GetValueOrDefault(id)?.Parent;
                while (p is not null && result.Count < 64)
                {
                    result.Add(p);
                    p = elById.GetValueOrDefault(p)?.Parent;
                }

                return result;
            }

            List<string> ZoneChainOf(string? z)
            {
                var result = new List<string>();
                while (z is not null && result.Count < 64)
                {
                    result.Add(z);
                    z = zoneById.GetValueOrDefault(z)?.Parent;
                }

                return result;
            }

            List<string> Select(MapNode? sel, string context)
            {
                var result = new List<string>();
                if (sel is null)
                {
                    return result;
                }

                var ids = sel.Strs("ids");
                var runsOn = sel.Strs("runsOn");
                var exclude = sel.Strs("exclude");
                foreach (var reference in ids.Concat(runsOn).Concat(exclude).Where(x => !elById.ContainsKey(x)))
                {
                    Err("unknown-ref", $"{context}: unknown element \"{reference}\"", [], sel.Span);
                }

                var zones = sel.Strs("zones");
                foreach (var z in zones.Where(z => !zoneById.ContainsKey(z)))
                {
                    Err("unknown-ref", $"{context}: unknown zone \"{z}\"", [], sel.Span);
                }

                var kinds = sel.Strs("kinds");
                var tags = sel.Strs("tags");
                var systems = sel.Strs("systems");
                foreach (var s in systems.Where(s => !systemIds.Contains(s)))
                {
                    Err("unknown-ref", $"{context}: unknown system \"{s}\"", [], sel.Span);
                }

                var hasCriteria = kinds.Count + zones.Count + tags.Count + runsOn.Count + systems.Count > 0;
                foreach (var e in L.Elements)
                {
                    var byId = ids.Contains(e.Id);
                    var byCriteria = hasCriteria
                        && (kinds.Count == 0 || kinds.Contains(e.Kind))
                        && (zones.Count == 0 || ZoneChainOf(e.Zone).Exists(zones.Contains))
                        && (tags.Count == 0 || e.Tags.Exists(tags.Contains))
                        && (runsOn.Count == 0 || AncestorsOf(e.Id).Exists(runsOn.Contains))
                        && (systems.Count == 0 || e.Systems.Exists(systems.Contains));
                    if ((byId || byCriteria) && !exclude.Contains(e.Id))
                    {
                        result.Add(e.Id);
                    }
                }

                return result;
            }

            foreach (var a in specs)
            {
                var id = a.Str("id") ?? "";
                if (!IdRe().IsMatch(id) || aspectIds.Contains(id))
                {
                    Err(aspectIds.Contains(id) ? "duplicate-id" : "invalid-id", $"aspect with invalid or duplicate id {Q(a.Str("id"))}", [], a.Span);
                    continue;
                }

                aspectIds.Add(id);
                var context = $"aspect {id}";
                var direction = a.Str("direction") ?? "push";
                var target = a.Str("target");
                var parts = target?.Split(':');
                var targetEl = parts?[0];
                var targetIf = parts is { Length: > 1 } ? parts[1] : null;
                if (!string.IsNullOrEmpty(targetEl) && !elById.ContainsKey(targetEl))
                {
                    Err("unknown-ref", $"{context}: unknown target \"{targetEl}\"", [], a.Span);
                    continue;
                }

                var members = Select(a.Obj("members"), context);
                foreach (var e in L.Elements)
                {
                    if (e.AspectRefs.Contains(id) && !members.Contains(e.Id))
                    {
                        members.Add(e.Id);
                    }

                    if (e.AspectRefs.Contains("!" + id))
                    {
                        members.Remove(e.Id);
                    }
                }

                var expected = Select(a.Obj("expect"), context);

                // the target itself (and whatever it runs on or runs on it) does not talk to itself
                if (!string.IsNullOrEmpty(targetEl))
                {
                    var targetAncestors = AncestorsOf(targetEl);
                    foreach (var set in new[] { members, expected })
                    {
                        set.Remove(targetEl);
                        set.RemoveAll(targetAncestors.Contains);
                        set.RemoveAll(m => AncestorsOf(m).Contains(targetEl));
                    }
                }

                var gaps = expected.Where(x => !members.Contains(x)).ToList();
                var aspect = new Aspect
                {
                    Id = id,
                    Name = a.Str("name") ?? id,
                    Description = a.Str("description"),
                    Icon = a.Str("icon"),
                    Color = a.Str("color") ?? "#475569",
                    Target = string.IsNullOrEmpty(targetEl) ? null : targetEl,
                    TargetInterface = targetIf,
                    Direction = direction,
                    Type = a.Str("type") ?? "monitoring",
                    Members = members,
                    Expected = expected,
                    Gaps = gaps,
                    Severity = a.Str("severity") ?? Sev.Warning,
                    Source = SourceRef.Of(a.Span),
                };
                L.Aspects.Add(aspect);
                foreach (var g in gaps)
                {
                    F.Add(aspect.Severity, "aspect-gap", $"{g} is not covered by \"{aspect.Name}\"", [g, "aspect:" + id], elById.GetValueOrDefault(g)?.Span ?? a.Span);
                }

                if (string.IsNullOrEmpty(targetEl))
                {
                    continue;
                }

                ElementInterface? pulled = null;
                if (direction == "pull")
                {
                    if (a.Obj("interface") is not { } spec)
                    {
                        Err("invalid-aspect", $"{context}: pull aspects need an \"interface\" that is added to every member", [], a.Span);
                        continue;
                    }

                    pulled = ParseInterface(spec, $"aspect {id}", ["aspect " + id]);
                    if (pulled is null)
                    {
                        continue;
                    }
                }
                else if (targetIf is not null && !elById[targetEl].Interfaces.Exists(i => i.Id == targetIf))
                {
                    Err("unknown-ref", $"{context}: {targetEl} has no interface \"{targetIf}\"", [], a.Span);
                    continue;
                }

                var encrypted = Flag(a, "encrypted");
                var auth = a.Str("auth");
                foreach (var m in members)
                {
                    var el = elById[m];
                    if (pulled is not null)
                    {
                        if (!el.Interfaces.Exists(i => i.Id == pulled.Id))
                        {
                            el.Interfaces.Add(pulled.With(id));
                        }

                        _connSpecs.Add(new ConnSpec { Id = $"{id}:{m}", From = targetEl, To = $"{m}:{pulled.Id}", Type = aspect.Type, Encrypted = encrypted, Auth = auth, Aspect = id, Span = a.Span });
                    }
                    else
                    {
                        _connSpecs.Add(new ConnSpec { Id = $"{id}:{m}", From = m, To = target!, Type = aspect.Type, Encrypted = encrypted, Auth = auth, Aspect = id, Span = a.Span });
                    }
                }
            }

            foreach (var e in L.Elements)
            {
                foreach (var reference in e.AspectRefs.Select(r => r.TrimStart('!')).Where(r => !aspectIds.Contains(r)))
                {
                    Warn("unknown-ref", $"element {e.Id}: unknown aspect \"{reference}\"", [e.Id], e.Span);
                }
            }
        }

        private void ResolveRoles(List<MapNode> specs)
        {
            foreach (var r in specs)
            {
                var id = r.Str("id");
                if (id is null || !IdRe().IsMatch(id) || L.Roles.Exists(x => x.Id == id))
                {
                    Err("invalid-id", $"role with invalid or duplicate id {Q(id)}", [], r.Span);
                    continue;
                }

                var own = r.Strs("profiles").Where(pid =>
                {
                    if (L.Profiles.Exists(p => p.Id == pid))
                    {
                        return true;
                    }

                    Err("unknown-ref", $"role {id}: unknown device profile \"{pid}\"", [], r.Span);
                    return false;
                }).ToList();
                var viaShared = L.Profiles.Where(p => p.Roles.Contains(id)).Select(p => p.Id);
                var access = r.Items("access");
                var name = r.Str("name") ?? id;
                var role = new Role
                {
                    Id = id,
                    Name = name,
                    Description = r.Str("description"),
                    Group = r.Str("group"),
                    Privileged = r.Str("privileged") == "true",
                    Profiles = [.. own.Concat(viaShared).Distinct(StringComparer.Ordinal)],
                    Access = [.. access.Select(x => x.Str("to") ?? "undefined")],
                    Software = [.. r.Strs("software")],
                    Meta = Meta(r["meta"]),
                    Source = SourceRef.Of(r.Span),
                    Span = r.Span,
                };
                L.Roles.Add(role);
                if (role.Profiles.Count == 0)
                {
                    Warn("role-without-device", $"role {id} works from no device profile – its access is not checked", [], r.Span);
                }

                foreach (var pid in role.Profiles)
                {
                    var profile = L.Profiles.First(p => p.Id == pid);
                    if (!profile.Roles.Contains(id))
                    {
                        profile.Roles.Add(id);
                    }

                    foreach (var elId in profile.Elements)
                    {
                        foreach (var x in access)
                        {
                            var connId = $"role:{id}:{elId}->{x.Str("to")}";
                            role.Connections.Add(connId);
                            var meta = Meta(x["meta"]);
                            meta["role"] = id;
                            _connSpecs.Add(ConnSpec.Of(x, from: elId, id: connId, type: "sync", description: name, meta: meta));
                        }
                    }
                }
            }

            foreach (var p in L.Profiles)
            {
                foreach (var rid in p.Roles.Where(rid => !L.Roles.Exists(r => r.Id == rid)))
                {
                    Err("unknown-ref", $"profile {p.Id}: unknown role \"{rid}\"", [p.Id], p.Span);
                }

                p.Roles = [.. p.Roles.Where(rid => L.Roles.Exists(r => r.Id == rid))];
                if (p.Shared && p.Roles.Count == 0)
                {
                    Warn("shared-device-without-role", $"shared device profile {p.Id} has no roles – set \"roles\" on the profile", [p.Id], p.Span);
                }

                p.Software = [.. L.Roles.Where(r => p.Roles.Contains(r.Id)).SelectMany(r => r.Software).Distinct(StringComparer.Ordinal)];
            }
        }

        private void ResolveConnections(Dictionary<string, Element> elById)
        {
            var autoId = 0;
            foreach (var c in _connSpecs)
            {
                var from = c.From;
                var toRaw = c.To;
                var parts = toRaw.Split(':');
                var to = parts[0];
                var interfaceId = parts.Length > 1 ? parts[1] : null;
                var id = c.Id ?? $"{from}->{toRaw}#{++autoId}";
                if (!elById.ContainsKey(from))
                {
                    Err("unknown-ref", $"connection {id}: unknown source \"{from}\"", [id], c.Span);
                    continue;
                }

                if (!elById.TryGetValue(to, out var target))
                {
                    Err("unknown-ref", $"connection {id}: unknown target \"{to}\"", [from], c.Span);
                    continue;
                }

                if (c.Type is not null && !ConnectionTypes.Contains(c.Type))
                {
                    Warn("invalid-value", $"connection {id}: unknown type \"{c.Type}\"", [from, to], c.Span);
                }

                ElementInterface? iface = null;
                var own = target.Interfaces.Where(i => i.Aspect is null).ToList();
                if (!string.IsNullOrEmpty(interfaceId))
                {
                    iface = target.Interfaces.Find(i => i.Id == interfaceId);
                    if (iface is null)
                    {
                        Err("unknown-ref", $"connection {id}: element {to} has no interface \"{interfaceId}\"", [from, to], c.Span);
                        continue;
                    }
                }
                else if (own.Count == 1 && c.Port is null)
                {
                    iface = own[0];
                }
                else if (own.Count > 1 && c.Port is null)
                {
                    Err("ambiguous-interface", $"connection {id}: {to} has several interfaces – use \"{to}:<interface>\"", [from, to], c.Span);
                    continue;
                }

                var ports = iface?.Ports ?? [];
                if (c.Port is not null)
                {
                    try
                    {
                        ports = Net.ParsePorts(c.Port);
                    }
                    catch (FormatException x)
                    {
                        Err("invalid-port", $"connection {id}: {x.Message}", [from, to], c.Span);
                    }
                }

                L.Connections.Add(new Connection
                {
                    Id = id,
                    From = from,
                    To = to,
                    ToInterface = iface?.Id,
                    Type = c.Type ?? "sync",
                    Protocol = c.Protocol ?? iface?.Protocol ?? "tcp",
                    Ports = ports,
                    App = c.App ?? iface?.App,
                    Encrypted = c.Encrypted,
                    Auth = c.Auth,
                    Access = c.Access,
                    Description = c.Description,
                    Data = c.Data,
                    Meta = c.Meta,
                    Source = SourceRef.Of(c.Span),
                    Span = c.Span,
                    Aspect = c.Aspect,
                });
            }

            var connIds = new HashSet<string>(StringComparer.Ordinal);
            foreach (var c in L.Connections)
            {
                if (!connIds.Add(c.Id))
                {
                    Err("duplicate-id", $"duplicate connection id \"{c.Id}\"", [c.From, c.To], c.Span);
                }
            }
        }

        private void CheckEndpoint(string ep, string context, SourceSpan span, List<string> refs, Dictionary<string, Zone> zoneById, Dictionary<string, Element> elById)
        {
            if (ep == "any" || zoneById.ContainsKey(ep) || elById.ContainsKey(ep))
            {
                return;
            }

            if (Net.IsCidrLike(ep))
            {
                try
                {
                    Net.ParseCidr(ep);
                }
                catch (FormatException x)
                {
                    Err("invalid-cidr", $"{context}: {x.Message}", refs, span);
                }

                return;
            }

            Err("unknown-ref", $"{context}: \"{ep}\" is neither zone, element, CIDR nor \"any\"", refs, span);
        }

        private void ResolveFirewall(IReadOnlyList<SourceFile> files, Dictionary<string, Zone> zoneById, Dictionary<string, Element> elById)
        {
            var ruleIds = new HashSet<string>(StringComparer.Ordinal);
            var policyIds = new HashSet<string>(StringComparer.Ordinal);
            foreach (var file in files)
            {
                foreach (var r in file.Root.Items("firewall"))
                {
                    var id = r.Str("id") ?? "";
                    if (!IdRe().IsMatch(id) || ruleIds.Contains(id))
                    {
                        Err(ruleIds.Contains(id) ? "duplicate-id" : "invalid-id", $"firewall rule with invalid or duplicate id {Q(r.Str("id"))}", [id], r.Span);
                        continue;
                    }

                    ruleIds.Add(id);
                    var from = r.Strs("from").ToList();
                    var to = r.Strs("to").ToList();
                    if (from.Count == 0 || to.Count == 0)
                    {
                        Err("invalid-rule", $"firewall rule {id}: \"from\" and \"to\" are required", [id], r.Span);
                    }

                    foreach (var ep in from.Concat(to))
                    {
                        CheckEndpoint(ep, $"firewall rule {id}", r.Span, [id], zoneById, elById);
                    }

                    List<PortRange> ports = [];
                    try
                    {
                        ports = Net.ParsePorts(r.Has("ports") ? r.Strs("ports") : null);
                    }
                    catch (FormatException x)
                    {
                        Err("invalid-port", $"firewall rule {id}: {x.Message}", [id], r.Span);
                    }

                    L.Firewall.Add(new FirewallRule
                    {
                        Id = id,
                        Device = r.Str("device"),
                        From = from,
                        To = to,
                        Protocol = r.Str("protocol") ?? "tcp",
                        Ports = ports,
                        Action = r.Str("action") ?? "allow",
                        Comment = r.Str("comment"),
                        Ticket = r.Str("ticket"),
                        Meta = Meta(r["meta"]),
                        Source = SourceRef.Of(r.Span),
                        Span = r.Span,
                    });
                }

                foreach (var p in file.Root.Items("policies"))
                {
                    var id = p.Str("id") ?? "";
                    if (!IdRe().IsMatch(id) || policyIds.Contains(id))
                    {
                        Err("invalid-id", $"policy with invalid or duplicate id {Q(p.Str("id"))}", [], p.Span);
                        continue;
                    }

                    policyIds.Add(id);
                    var policy = new Policy { Id = id, Description = p.Str("description"), Severity = p.Str("severity") ?? Sev.Error, Source = SourceRef.Of(p.Span), Span = p.Span };
                    if (p.Obj("deny") is { } deny)
                    {
                        List<PortRange> ports = [];
                        try
                        {
                            ports = Net.ParsePorts(deny.Has("ports") ? deny.Strs("ports") : null);
                        }
                        catch (FormatException x)
                        {
                            Err("invalid-port", $"policy {id}: {x.Message}", [id], p.Span);
                        }

                        policy.Deny = new PolicyDeny { From = [.. deny.Strs("from")], To = [.. deny.Strs("to")], Ports = ports };
                        foreach (var ep in policy.Deny.From.Concat(policy.Deny.To))
                        {
                            CheckEndpoint(ep, $"policy {id}", p.Span, [], zoneById, elById);
                        }
                    }

                    if (p.Obj("requireEncryption") is { } enc)
                    {
                        policy.RequireEncryption = new PolicyEncryption
                        {
                            From = enc.Has("from") ? [.. enc.Strs("from")] : ["any"],
                            To = enc.Has("to") ? [.. enc.Strs("to")] : ["any"],
                        };
                        foreach (var ep in policy.RequireEncryption.From.Concat(policy.RequireEncryption.To))
                        {
                            CheckEndpoint(ep, $"policy {id}", p.Span, [], zoneById, elById);
                        }
                    }

                    L.Policies.Add(policy);
                }
            }
        }

        private void ResolveRisks(List<MapNode> specs, Dictionary<string, Element> elById)
        {
            var systemIds = L.Systems.Select(s => s.Id).ToHashSet(StringComparer.Ordinal);
            foreach (var r in specs)
            {
                var id = r.Str("id");
                if (id is null || !IdRe().IsMatch(id) || L.Risks.Exists(x => x.Id == id))
                {
                    Err("invalid-id", $"risk with invalid or duplicate id {Q(id)}", [], r.Span);
                    continue;
                }

                var status = r.Str("status");
                var level = r.Str("level");
                if (status is not null && !RiskStatus.Contains(status))
                {
                    Err("invalid-value", $"risk {id}: status must be {string.Join(", ", RiskStatus)}", [], r.Span);
                }

                if (level is not null && !RiskLevels.Contains(level))
                {
                    Err("invalid-value", $"risk {id}: level must be {string.Join(", ", RiskLevels)}", [], r.Span);
                }

                foreach (var date in new[] { r.Str("until"), r.Str("acceptedOn") })
                {
                    if (date is not null && !DateRe().IsMatch(date))
                    {
                        Err("invalid-value", $"risk {id}: dates must be YYYY-MM-DD", [], r.Span);
                    }
                }

                var systems = r.Strs("systems").Where(x =>
                {
                    if (systemIds.Contains(x))
                    {
                        return true;
                    }

                    Err("unknown-ref", $"risk {id}: unknown system \"{x}\"", [], r.Span);
                    return false;
                }).ToList();
                var elements = r.Strs("elements").Where(x =>
                {
                    if (elById.ContainsKey(x))
                    {
                        return true;
                    }

                    Err("unknown-ref", $"risk {id}: unknown element \"{x}\"", [], r.Span);
                    return false;
                }).ToList();
                var meta = Meta(r["meta"]);
                if (level is not null)
                {
                    meta["manualLevel"] = true;
                }

                L.Risks.Add(new Risk
                {
                    Id = id,
                    Title = r.Str("title") ?? id,
                    Description = r.Str("description"),
                    Owner = r.Str("owner"),
                    Status = status is not null && RiskStatus.Contains(status) ? status : "open",
                    Covers = [.. r.Items("covers").Select(m => new RiskMatch
                    {
                        Code = m.Has("code") ? [.. m.Strs("code")] : null,
                        Refs = m.Has("refs") ? [.. m.Strs("refs")] : null,
                        From = m.Str("from"),
                        To = m.Str("to"),
                        Message = m.Str("message"),
                    })],
                    Systems = systems,
                    Elements = elements,
                    Level = level is not null && RiskLevels.Contains(level) ? level : "medium",
                    AcceptedBy = r.Str("acceptedBy"),
                    AcceptedOn = r.Str("acceptedOn"),
                    Until = r.Str("until"),
                    Reason = r.Str("reason"),
                    Treatment = r.Str("treatment"),
                    Change = r.Str("change"),
                    Meta = meta,
                    ManualLevel = level is not null,
                    Source = SourceRef.Of(r.Span),
                    Span = r.Span,
                });
            }
        }

        private void GrafanaLinks()
        {
            if (L.Integrations["grafana"] is not JsonObject g || g["dashboards"] is not JsonObject dashboards)
            {
                return;
            }

            var url = g["url"]?.GetValue<string>() ?? "";
            foreach (var e in L.Elements)
            {
                var template = (dashboards[e.Kind] ?? (e.Profile is not null ? null : dashboards["default"]))?.GetValue<string>();
                if (template is null || e.Links.ContainsKey("grafana") || ReferenceEquals(e.Monitor, Element.NotTracked))
                {
                    continue;
                }

                var host = e.Hostname ?? e.Id;
                var values = new Dictionary<string, string>(StringComparer.Ordinal)
                {
                    ["id"] = e.Id,
                    ["name"] = e.Name,
                    ["host"] = host,
                    ["ip"] = e.Ips.Find(x => !x.Contains('/', StringComparison.Ordinal)) ?? "",
                    ["instance"] = e.Monitor is [var first, ..] ? first : host,
                };
                var path = PlaceholderRe().Replace(template, m => values.TryGetValue(m.Groups[1].Value, out var v) ? Encode(v) : m.Value);
                e.Links = new Dictionary<string, string>(e.Links, StringComparer.Ordinal)
                {
                    ["grafana"] = path.StartsWith("http:", StringComparison.Ordinal) || path.StartsWith("https:", StringComparison.Ordinal)
                        ? path
                        : url.TrimEnd('/') + path,
                };
            }
        }
    }
}
