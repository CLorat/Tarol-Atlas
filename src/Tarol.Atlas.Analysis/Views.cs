using System.Text;
using System.Text.Json.Nodes;
using Tarol.Atlas.Analysis.Model;

namespace Tarol.Atlas.Analysis;

/// <summary>
/// Derived views (the prototype's views.ts). The network view is the analysis itself; the servers view rolls component
/// connections up to the network endpoints the firewall sees; the systems view groups elements by business system.
/// </summary>
public static class Views
{
    private static readonly HashSet<string> HostKinds = new(StringComparer.Ordinal) { "host", "vm", "cluster" };
    private static readonly HashSet<string> GroupKinds = new(StringComparer.Ordinal) { "system", "namespace" };

    /// <summary>The group for elements outside the shown systems.</summary>
    public const string Outside = "sys~outside";

    /// <summary>
    /// The network endpoint an element's traffic comes from or goes to: the nearest element (itself or what it runs on) with its
    /// own IP address, else the nearest host, VM or cluster, else the element itself.
    /// </summary>
    public static string EndpointOf(LandscapeIndex ix, string id)
    {
        ArgumentNullException.ThrowIfNull(ix);
        var chain = ix.ElementChain(id);
        return chain.Find(x => ix.El[x].Ips.Count > 0) ?? chain.Find(x => HostKinds.Contains(ix.El[x].Kind)) ?? id;
    }

    private static T Majority<T>(List<T> xs)
        where T : notnull
    {
        var counts = new List<(T Value, int Count)>();
        foreach (var x in xs)
        {
            var i = counts.FindIndex(c => EqualityComparer<T>.Default.Equals(c.Value, x));
            if (i < 0)
            {
                counts.Add((x, 1));
            }
            else
            {
                counts[i] = (x, counts[i].Count + 1);
            }
        }

        var best = counts[0];
        foreach (var c in counts)
        {
            if (c.Count > best.Count)
            {
                best = c;
            }
        }

        return best.Value;
    }

    private static List<string> Unique(IEnumerable<string> xs) => [.. xs.Distinct(StringComparer.Ordinal)];

    /// <summary>The flows between endpoints the firewall must allow, and how elements and connections map onto them.</summary>
    public sealed record Flows(List<RequiredFlow> List, Dictionary<string, string> Map, Dictionary<string, string> ConnectionToFlow);

    public static Flows RequiredFlows(AnalysisResult a)
    {
        ArgumentNullException.ThrowIfNull(a);
        var ix = new LandscapeIndex(a.Landscape);
        var map = new Dictionary<string, string>(StringComparer.Ordinal);
        foreach (var e in a.Landscape.Elements)
        {
            map[e.Id] = EndpointOf(ix, e.Id);
        }

        var denied = a.Findings.Where(f => f.Code == "connection-denied").Select(f => f.Refs[0]).ToHashSet(StringComparer.Ordinal);
        var flows = new List<(string Key, RequiredFlow Flow, List<string> Apps, List<string> Via, List<string> Rules)>();
        var filtered = new Dictionary<string, bool>(StringComparer.Ordinal);
        var connectionToFlow = new Dictionary<string, string>(StringComparer.Ordinal);
        foreach (var c in a.Landscape.Connections)
        {
            if (!map.TryGetValue(c.From, out var s) || !map.TryGetValue(c.To, out var t) || s == t)
            {
                continue;
            }

            var key = $"{s}|{t}|{c.Protocol}|{Net.FormatPorts(c.Ports)}";
            var index = flows.FindIndex(x => x.Key == key);
            if (index < 0)
            {
                var se = ix.El[s];
                var te = ix.El[t];
                var flow = new RequiredFlow
                {
                    Id = $"flow:{s}->{t}:{c.Protocol}/{Net.FormatPorts(c.Ports)}",
                    From = s,
                    To = t,
                    FromZone = se.Zone,
                    ToZone = te.Zone,
                    Sources = ix.AddressesOf(se),
                    Destinations = ix.AddressesOf(te),
                    Protocol = c.Protocol,
                    Ports = c.Ports,
                    Status = "unfiltered",
                };
                flows.Add((key, flow, flow.Apps, flow.Via, flow.Rules));
                index = flows.Count - 1;
            }

            var f = flows[index];
            f.Via.Add(c.Id);
            connectionToFlow[c.Id] = f.Flow.Id;
            if (c.App is not null && !f.Apps.Contains(c.App))
            {
                f.Apps.Add(c.App);
            }

            if (a.ConnectionFiltered.GetValueOrDefault(c.Id))
            {
                filtered[f.Flow.Id] = true;
            }

            foreach (var r in a.ConnectionRules.GetValueOrDefault(c.Id) ?? [])
            {
                if (!f.Rules.Contains(r))
                {
                    f.Rules.Add(r);
                }
            }
        }

        var result = new List<RequiredFlow>();
        foreach (var (_, f, _, via, _) in flows)
        {
            var isFiltered = filtered.GetValueOrDefault(f.Id);
            var filteredVia = via.Where(v => a.ConnectionFiltered.GetValueOrDefault(v)).ToList();
            var status = !isFiltered ? "unfiltered"
                : filteredVia.Exists(denied.Contains) ? "denied"
                : filteredVia.TrueForAll(v => (a.ConnectionRules.GetValueOrDefault(v)?.Count ?? 0) > 0) ? "allowed"
                : "missing";
            f.Filtered = isFiltered;
            f.Status = status;
            result.Add(f);
        }

        return new Flows(result, map, connectionToFlow);
    }

    /// <summary>Every component connection rolled up to the endpoints it runs on, plus the required firewall flows.</summary>
    public static AnalysisResult ServerView(AnalysisResult a)
    {
        ArgumentNullException.ThrowIfNull(a);
        var ix = new LandscapeIndex(a.Landscape);
        var (flows, map, connectionToFlow) = RequiredFlows(a);
        var connById = new Dictionary<string, Connection>(StringComparer.Ordinal);
        foreach (var c in a.Landscape.Connections)
        {
            connById.TryAdd(c.Id, c);
        }

        // hosted components
        var hosted = new Dictionary<string, List<HostedComponent>>(StringComparer.Ordinal);
        foreach (var e in a.Landscape.Elements)
        {
            var ep = map[e.Id];
            if (ep == e.Id || GroupKinds.Contains(e.Kind))
            {
                continue;
            }

            (hosted.TryGetValue(ep, out var list) ? list : hosted[ep] = []).Add(new HostedComponent(e.Id, e.Name, e.Kind, e.Systems));
        }

        // synthetic listening sockets per endpoint
        var sockets = new Dictionary<string, List<ElementInterface>>(StringComparer.Ordinal);
        static string SocketId(RequiredFlow f) => $"{f.Protocol}-{Net.FormatPorts(f.Ports).Replace(',', '_')}";
        foreach (var f in flows)
        {
            var list = sockets.TryGetValue(f.To, out var known) ? known : sockets[f.To] = [];
            var id = SocketId(f);
            var existing = list.Find(i => i.Id == id);
            if (existing is not null)
            {
                foreach (var app in f.Apps)
                {
                    if (existing.App is null || !existing.App.Split('/').Contains(app))
                    {
                        existing.App = existing.App is null ? app : $"{existing.App}/{app}";
                    }
                }

                continue;
            }

            var original = f.Via.Select(v => connById[v])
                .Select(c => c.ToInterface is null ? null : ix.El.GetValueOrDefault(c.To)?.Interfaces.Find(i => i.Id == c.ToInterface))
                .FirstOrDefault(i => i is not null);
            var apps = string.Join('/', f.Apps);
            list.Add(new ElementInterface
            {
                Id = id,
                Name = apps.Length > 0 ? apps : $"{f.Protocol}/{Net.FormatPorts(f.Ports)}",
                Protocol = f.Protocol,
                Ports = f.Ports,
                App = apps.Length > 0 ? apps : null,
                Exposure = original?.Exposure ?? "internal",
            });
        }

        var endpoints = map.Values.ToHashSet(StringComparer.Ordinal);
        var elements = a.Landscape.Elements
            .Where(e => endpoints.Contains(e.Id) && (e.Ips.Count > 0 || flows.Exists(f => f.From == e.Id || f.To == e.Id)))
            .Select(e =>
            {
                var copy = e.Copy();
                copy.Parent = null;
                copy.Interfaces = [.. (sockets.GetValueOrDefault(e.Id) ?? []).OrderBy(i => i.Ports.Count > 0 ? i.Ports[0].From : 0)];
                return copy;
            })
            .ToList();

        var connections = flows.Select(f =>
        {
            var via = f.Via.Select(v => connById[v]).ToList();
            bool? encrypted = via.TrueForAll(c => c.Encrypted == true) ? true : via.Exists(c => c.Encrypted == false) ? false : null;
            var aspects = via.Select(c => c.Aspect).Distinct().ToList();
            var auth = string.Join(", ", via.Select(c => c.Auth).Where(x => !string.IsNullOrEmpty(x)).Distinct());
            var apps = string.Join('/', f.Apps);
            return new Connection
            {
                Id = f.Id,
                From = f.From,
                To = f.To,
                ToInterface = SocketId(f),
                Type = Majority(via.Select(c => c.Type).ToList()),
                Protocol = f.Protocol,
                Ports = f.Ports,
                App = apps.Length > 0 ? apps : null,
                Encrypted = encrypted,
                Auth = auth.Length > 0 ? auth : null,
                Description = via.Count == 1 ? via[0].Description : $"{via.Count} component connections",
                Data = Unique(via.SelectMany(c => c.Data)),
                Meta = new JsonObject { ["via"] = new JsonArray([.. f.Via.Select(v => (JsonNode?)v)]) },
                Source = via[0].Source,
                Span = via[0].Span,
                Aspect = aspects.Count == 1 ? aspects[0] : null,
            };
        }).ToList();

        string Remap(string id) => connectionToFlow.GetValueOrDefault(id) ?? map.GetValueOrDefault(id) ?? id;
        List<string> Mapped(IEnumerable<string> ids) => Unique(ids.Select(x => map.GetValueOrDefault(x) ?? x));

        var exposed = new Dictionary<string, Exposure>(StringComparer.Ordinal);
        foreach (var (id, x) in a.Exposed)
        {
            var ep = map.GetValueOrDefault(id) ?? id;
            var target = exposed.TryGetValue(ep, out var known) ? known : exposed[ep] = new Exposure();
            foreach (var r in x.ViaRules.Where(r => !target.ViaRules.Contains(r)))
            {
                target.ViaRules.Add(r);
            }
        }

        var landscape = a.Landscape.Copy();
        landscape.Elements = elements;
        landscape.Connections = connections;
        landscape.Aspects = [.. a.Landscape.Aspects.Select(x =>
        {
            var copy = x.Copy();
            copy.Members = Mapped(x.Members);
            copy.Gaps = Mapped(x.Gaps);
            copy.Target = x.Target is null ? null : map.GetValueOrDefault(x.Target);
            return copy;
        })];
        landscape.Systems = [.. a.Landscape.Systems.Select(s =>
        {
            var copy = s.Copy();
            copy.Members = Mapped(s.Members);
            return copy;
        })];
        landscape.Vendors = [.. a.Landscape.Vendors.Select(v =>
        {
            var copy = v.Copy();
            copy.Elements = Mapped(v.Elements);
            return copy;
        })];

        var result = a.Copy();
        result.Landscape = landscape;
        result.Findings = [.. a.Findings.Select(f =>
        {
            var copy = f.Copy();
            copy.Refs = Unique(f.Refs.Select(Remap));
            return copy;
        })];
        result.ConnectionRules = flows.ToDictionary(f => f.Id, f => f.Rules, StringComparer.Ordinal);
        result.ConnectionFiltered = flows.ToDictionary(f => f.Id, f => f.Filtered, StringComparer.Ordinal);
        result.RuleUsage = a.RuleUsage.ToDictionary(e => e.Key, e => Unique(e.Value.Select(Remap)), StringComparer.Ordinal);
        result.Exposed = exposed;
        result.Reachability = [.. a.Reachability.Select(r =>
        {
            var copy = r.Copy();
            copy.Element = map.GetValueOrDefault(r.Element) ?? r.Element;
            return copy;
        })];
        result.View = new ViewInfo { Kind = "servers", Map = map, Flows = flows, Hosted = hosted };
        return result;
    }

    /// <summary>
    /// The logical view: one box per system; parts shared by several systems go into a box for that combination
    /// ("TMS + WMS"), so each element is drawn once; direct neighbours outside the systems go into an "outside" box. With
    /// <paramref name="open"/> (a system id) that system's box holds all its parts, shared ones included.
    /// </summary>
    public static AnalysisResult SystemView(AnalysisResult a, string? open = null)
    {
        ArgumentNullException.ThrowIfNull(a);
        var systems = a.Landscape.Systems;
        var elements = a.Landscape.Elements;
        var order = new Dictionary<string, int>(StringComparer.Ordinal);
        for (var i = 0; i < systems.Count; i++)
        {
            order[systems[i].Id] = i;
        }

        var sysById = systems.ToDictionary(s => s.Id, StringComparer.Ordinal);
        var members = elements.Where(e => e.Systems.Count > 0).Select(e => e.Id).ToHashSet(StringComparer.Ordinal);
        var neighbours = new List<string>();
        foreach (var c in a.Landscape.Connections.Where(c => c.Aspect is null))
        {
            if (members.Contains(c.From) && !members.Contains(c.To) && !neighbours.Contains(c.To))
            {
                neighbours.Add(c.To);
            }

            if (members.Contains(c.To) && !members.Contains(c.From) && !neighbours.Contains(c.From))
            {
                neighbours.Add(c.From);
            }
        }

        string GroupKey(Element e) =>
            !string.IsNullOrEmpty(open) && e.Systems.Contains(open) ? open
            : e.Systems.Count > 0 ? string.Join('+', e.Systems.OrderBy(x => order.GetValueOrDefault(x)))
            : "";
        string GroupId(Element e) => members.Contains(e.Id) ? $"sys~{GroupKey(e)}" : Outside;

        var zones = new List<Zone>();
        void AddGroup(string id, string[] ids)
        {
            if (zones.Exists(z => z.Id == id))
            {
                return;
            }

            var ss = ids.Select(sysById.GetValueOrDefault).OfType<SystemInfo>().ToList();
            var first = ss.Count > 0 ? ss[0] : null;
            var names = string.Join(" + ", ss.Select(s => s.Name));
            var subtitle = string.Join(" · ", new[] { first?.Owner, first?.Criticality is { } cr ? $"criticality {cr}" : null }.Where(x => !string.IsNullOrEmpty(x)));
            zones.Add(new Zone
            {
                Id = id,
                Name = id == Outside ? "Outside these systems" : names,
                Trust = "medium",
                Icon = ss.Count == 1 ? first!.Icon ?? "layout-grid" : id == Outside ? "circle-dashed" : "layers",
                Description = id == Outside ? "What these systems talk to directly"
                    : ss.Count > 1 ? $"Parts used by {string.Join(" and ", ss.Select(s => s.Name))}"
                    : first?.Description,
                Display = new ZoneDisplay
                {
                    Color = first?.Color ?? "#94a3b8",
                    Subtitle = id == Outside ? "direct neighbours" : ss.Count > 1 ? $"shared by {ss.Count} systems" : subtitle.Length > 0 ? subtitle : "system",
                    Systems = [.. ss.Select(s => s.Id)],
                },
                Source = first?.Source ?? new SourceRef { File = "" },
            });
        }

        if (neighbours.Count > 0)
        {
            AddGroup(Outside, []);
        }

        // single-system groups first (declaration order), then shared combinations
        var keys = elements.Where(e => members.Contains(e.Id)).Select(GroupKey).Distinct(StringComparer.Ordinal)
            .OrderBy(k => k.Split('+').Length)
            .ThenBy(k => order.GetValueOrDefault(k.Split('+')[0]))
            .ToList();
        foreach (var k in keys)
        {
            AddGroup($"sys~{k}", k.Split('+'));
        }

        var shown = members.Concat(neighbours).ToHashSet(StringComparer.Ordinal);
        var byId = elements.ToDictionary(e => e.Id, StringComparer.Ordinal);
        var viewElements = elements.Where(e => shown.Contains(e.Id)).Select(e =>
        {
            var p = e.Parent is null ? null : byId.GetValueOrDefault(e.Parent);
            var keepParent = p is not null && shown.Contains(p.Id) && GroupId(p) == GroupId(e);
            var copy = e.Copy();
            copy.Zone = GroupId(e);
            copy.Parent = keepParent ? p!.Id : null;
            return copy;
        }).ToList();
        var viewConnections = a.Landscape.Connections
            .Where(c => shown.Contains(c.From) && shown.Contains(c.To) && (members.Contains(c.From) || members.Contains(c.To)))
            .ToList();

        var landscape = a.Landscape.Copy();
        landscape.Zones = zones;
        landscape.Elements = viewElements;
        landscape.Connections = viewConnections;
        var result = a.Copy();
        result.Landscape = landscape;
        result.View = new ViewInfo
        {
            Kind = "systems",
            Map = members.Concat(neighbours).Distinct(StringComparer.Ordinal).ToDictionary(id => id, id => id, StringComparer.Ordinal),
        };
        return result;
    }

    /// <summary>CSV of the required firewall flows, e.g. for a firewall change request.</summary>
    public static string FlowsCsv(AnalysisResult a, List<RequiredFlow> flows)
    {
        ArgumentNullException.ThrowIfNull(a);
        ArgumentNullException.ThrowIfNull(flows);
        string Name(string id) => a.Landscape.Elements.Find(e => e.Id == id)?.Name ?? id;
        static string Esc(string s) => s.AsSpan().IndexOfAny("\",\n;") >= 0 ? $"\"{s.Replace("\"", "\"\"", StringComparison.Ordinal)}\"" : s;
        var sb = new StringBuilder();
        void Row(params string[] cells) => sb.Append(string.Join(',', cells.Select(Esc))).Append('\n');
        Row("status", "source", "source zone", "source addresses", "destination", "destination zone", "destination addresses", "protocol", "ports", "application", "covering rules", "needed by");
        foreach (var f in flows.Where(f => f.Filtered))
        {
            Row(f.Status, Name(f.From), f.FromZone ?? "", string.Join(' ', f.Sources), Name(f.To), f.ToZone ?? "", string.Join(' ', f.Destinations),
                f.Protocol, Net.FormatPorts(f.Ports), string.Join('/', f.Apps), string.Join(' ', f.Rules), string.Join(' ', f.Via));
        }

        return sb.ToString();
    }
}
