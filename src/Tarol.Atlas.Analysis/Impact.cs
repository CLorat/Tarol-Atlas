using System.Globalization;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Tarol.Atlas.Analysis.Model;

namespace Tarol.Atlas.Analysis;

/// <summary>A field of an item that changed; values as compact JSON text (strings without quotes), null when absent.</summary>
public sealed record FieldChange(string Field, string? Before, string? After);

/// <summary>An item (element, zone, connection, rule …) that was added, removed or changed.</summary>
public sealed record ItemChange(string Kind, string Id, string Name, string Change, IReadOnlyList<FieldChange> Fields);

/// <summary>A finding that is new in the draft or gone from it.</summary>
public sealed record FindingChange(string Severity, string Code, string Message, IReadOnlyList<string> Refs, string? File, int? Line);

/// <summary>An element newly reachable from untrusted zones, or no longer; with its effective protection needs.</summary>
public sealed record ExposureChange(string Element, string Name, string Cia, IReadOnlyList<string> ViaRules);

/// <summary>A firewall flow the connections need (<paramref name="Status"/>: allowed, missing, denied, unfiltered).</summary>
public sealed record FlowChange(string Id, string From, string To, string Protocol, string Ports, string Status);

/// <summary>Protection needs of an element, system or process before and after (<c>C/I/A</c>).</summary>
public sealed record CiaChange(string Kind, string Id, string Name, string Before, string After);

/// <summary>A system or business process touched by the change, with its owner.</summary>
public sealed record AffectedItem(string Kind, string Id, string Name, string? Owner, IReadOnlyList<string> Why);

/// <summary>
/// What a draft does to the landscape compared with <c>main</c> (ADR-003 §3): changes, findings, security, affected systems and
/// processes, and the change risk derived from them.
/// </summary>
public sealed class ImpactReport
{
    public List<ItemChange> Changes { get; init; } = [];

    public List<FindingChange> NewFindings { get; init; } = [];

    public List<FindingChange> ResolvedFindings { get; init; } = [];

    public List<ExposureChange> NewlyExposed { get; init; } = [];

    public List<ExposureChange> NoLongerExposed { get; init; } = [];

    public List<FlowChange> FlowsAdded { get; init; } = [];

    public List<FlowChange> FlowsRemoved { get; init; } = [];

    /// <summary>Flows whose status changed (e.g. allowed → missing).</summary>
    public List<FlowChange> FlowsChanged { get; init; } = [];

    public List<CiaChange> CiaChanges { get; init; } = [];

    public List<AffectedItem> Affected { get; init; } = [];

    /// <summary><c>low</c>, <c>medium</c>, <c>high</c> or <c>critical</c>.</summary>
    public required string Risk { get; init; }

    /// <summary>Why the risk is what it is, one sentence per reason.</summary>
    public List<string> RiskReasons { get; init; } = [];

    /// <summary>Things to undo outside the repository when rolling back (firewall rules that were opened).</summary>
    public List<string> RollbackNotes { get; init; } = [];

    public bool Empty => Changes.Count == 0;
}

/// <summary>Compares two analyses of the same landscape (ADR-003 §3).</summary>
public static partial class Impact
{
    /// <summary>The change risks from lowest to highest.</summary>
    public static readonly IReadOnlyList<string> RiskLevels = ["low", "medium", "high", "critical"];

    /// <summary>Fields that are positions or derived values, not what an editor changes.</summary>
    private static readonly HashSet<string> Ignored = new(StringComparer.Ordinal)
    {
        "id", "source", "cia", "members", "processes", "display", "aspect",
    };

    public static ImpactReport Compare(AnalysisResult before, AnalysisResult after)
    {
        ArgumentNullException.ThrowIfNull(before);
        ArgumentNullException.ThrowIfNull(after);

        var changes = ModelChanges(before.Landscape, after.Landscape);
        var (newFindings, resolved) = FindingChanges(before, after);
        var (exposed, unexposed) = ExposureChanges(before, after);
        var (flowsAdded, flowsRemoved, flowsChanged) = FlowChanges(before, after);
        var cia = CiaChanges(before.Landscape, after.Landscape);
        var affected = AffectedBy(before.Landscape, after.Landscape, changes, cia);

        var reasons = new List<string>();
        var risk = 0;

        void Raise(int level, string reason)
        {
            risk = Math.Max(risk, level);
            reasons.Add($"{RiskLevels[level]}: {reason}");
        }

        var newErrors = newFindings.Count(f => f.Severity == Sev.Error);
        if (newErrors > 0)
        {
            Raise(3, $"{Count(newErrors, "new error finding")}");
        }

        var exposedHigh = exposed.Where(e => e.Cia.Split('/').Any(l => CiaRules.Rank(l) >= CiaRules.Rank("high"))).ToList();
        if (exposedHigh.Count > 0)
        {
            Raise(3, $"newly reachable from untrusted zones with a high protection need: {string.Join(", ", exposedHigh.Select(e => e.Element))}");
        }

        if (flowsAdded.Count + flowsRemoved.Count + flowsChanged.Count > 0)
        {
            Raise(2, $"the firewall flows change ({flowsAdded.Count} new, {flowsRemoved.Count} no longer needed, {flowsChanged.Count} changed)");
        }

        if (cia.Count > 0)
        {
            Raise(2, $"protection needs change for {Count(cia.Count, "item")}");
        }

        if (exposed.Count > exposedHigh.Count)
        {
            Raise(2, $"newly reachable from untrusted zones: {string.Join(", ", exposed.Except(exposedHigh).Select(e => e.Element))}");
        }

        var critical = CriticalSystems(after.Landscape).Union(CriticalSystems(before.Landscape)).ToHashSet(StringComparer.Ordinal);
        var touched = affected.Where(a => a.Kind == "system" && critical.Contains(a.Id)).Select(a => a.Id).ToList();
        if (touched.Count > 0)
        {
            Raise(1, $"elements or connections of a critical system change: {string.Join(", ", touched)}");
        }

        if (reasons.Count == 0)
        {
            reasons.Add(changes.Count == 0 ? "low: nothing changed" : "low: no findings, exposure, flows or protection needs change");
        }

        var rollback = flowsAdded.Where(f => f.Status == "allowed")
            .Select(f => $"remove the firewall rule that allows {f.From} → {f.To} {f.Protocol}/{f.Ports} on the devices again")
            .ToList();

        return new ImpactReport
        {
            Changes = changes,
            NewFindings = newFindings,
            ResolvedFindings = resolved,
            NewlyExposed = exposed,
            NoLongerExposed = unexposed,
            FlowsAdded = flowsAdded,
            FlowsRemoved = flowsRemoved,
            FlowsChanged = flowsChanged,
            CiaChanges = cia,
            Affected = affected,
            Risk = RiskLevels[risk],
            RiskReasons = reasons,
            RollbackNotes = rollback,
        };
    }

    private static string Count(int n, string what) => n == 1 ? $"1 {what}" : $"{n} {what}s";

    // ---- the model ------------------------------------------------------------------------------------------------------

    private static readonly (string Kind, string Property)[] Lists =
    [
        ("zone", "zones"), ("element", "elements"), ("connection", "connections"), ("rule", "firewall"), ("policy", "policies"),
        ("aspect", "aspects"), ("system", "systems"), ("process", "processes"), ("risk", "risks"), ("role", "roles"),
        ("profile", "profiles"), ("vpn", "vpns"), ("vendor", "vendors"), ("location", "locations"),
    ];

    private static List<ItemChange> ModelChanges(Landscape before, Landscape after)
    {
        var a = JsonSerializer.SerializeToNode(before, AtlasJson.Default.Landscape)!.AsObject();
        var b = JsonSerializer.SerializeToNode(after, AtlasJson.Default.Landscape)!.AsObject();
        var result = new List<ItemChange>();
        foreach (var (kind, property) in Lists)
        {
            var old = Items(a[property], property == "connections");
            var now = Items(b[property], property == "connections");
            foreach (var (id, item) in now)
            {
                if (!old.TryGetValue(id, out var was))
                {
                    result.Add(new ItemChange(kind, id, NameOf(item, id), "added", []));
                    continue;
                }

                var fields = Fields(was, item);
                if (fields.Count > 0)
                {
                    result.Add(new ItemChange(kind, id, NameOf(item, id), "changed", fields));
                }
            }

            foreach (var (id, item) in old)
            {
                if (!now.ContainsKey(id))
                {
                    result.Add(new ItemChange(kind, id, NameOf(item, id), "removed", []));
                }
            }
        }

        foreach (var key in new[] { "title", "baselines", "diagram" })
        {
            if (!JsonNode.DeepEquals(a[key], b[key]))
            {
                result.Add(new ItemChange("landscape", key, key, "changed", [new FieldChange(key, Text(a[key]), Text(b[key]))]));
            }
        }

        return result;
    }

    private static SortedDictionary<string, JsonObject> Items(JsonNode? list, bool connections = false)
    {
        var map = new SortedDictionary<string, JsonObject>(StringComparer.Ordinal);
        var seen = new Dictionary<string, int>(StringComparer.Ordinal);
        foreach (var item in list?.AsArray().OfType<JsonObject>() ?? [])
        {
            if (item["id"]?.GetValue<string>() is not { } id)
            {
                continue;
            }

            map.TryAdd(connections ? ConnectionKey(id, seen) : id, item);
        }

        return map;
    }

    /// <summary>
    /// The key a connection is compared by. An unnamed connection's id counts all connections in load order (web->db#12): one
    /// added in an earlier file renumbers the rest, so it is compared as from->to and its place among the connections
    /// between the two (<c>web->db (2)</c>). A named connection keeps its id.
    /// </summary>
    private static string ConnectionKey(string id, Dictionary<string, int> seen)
    {
        if (ConnectionNumber().Match(id) is not { Success: true } m)
        {
            return id;
        }

        var pair = m.Groups[1].Value;
        var n = seen[pair] = seen.GetValueOrDefault(pair) + 1;
        return n == 1 ? pair : $"{pair} ({n})";
    }

    private static List<(string Key, Connection Connection)> ConnectionKeys(List<Connection> list)
    {
        var seen = new Dictionary<string, int>(StringComparer.Ordinal);
        return list.Select(c => (ConnectionKey(c.Id, seen), c)).ToList();
    }

    [GeneratedRegex(@"^(.+->.+)#\d+$")]
    private static partial Regex ConnectionNumber();

    private static string NameOf(JsonObject item, string id) =>
        item["name"]?.GetValue<string>() ?? item["title"]?.GetValue<string>() ?? id;

    private static List<FieldChange> Fields(JsonObject before, JsonObject after, string prefix = "")
    {
        var keys = before.Select(p => p.Key).Union(after.Select(p => p.Key)).Where(k => !Ignored.Contains(k)).Order(StringComparer.Ordinal);
        var result = new List<FieldChange>();
        foreach (var key in keys)
        {
            var x = before[key];
            var y = after[key];
            if (JsonNode.DeepEquals(Empty(x) ? null : x, Empty(y) ? null : y))
            {
                continue;
            }

            if ((x is null or JsonObject) && (y is null or JsonObject) && (x ?? y) is not null)
            {
                // a nested object (contract, cia, meta …): one change per field, dotted
                result.AddRange(Fields(x as JsonObject ?? [], y as JsonObject ?? [], $"{prefix}{key}."));
                continue;
            }

            if (Keyed(x) is { } xs && Keyed(y) is { } ys)
            {
                // a list of items (interfaces …): one change per item, not the whole list as JSON
                result.AddRange(ItemChanges(prefix + key, xs, ys));
                continue;
            }

            result.Add(new FieldChange(prefix + key, Text(x), Text(y)));
        }

        return result;
    }

    private static IEnumerable<FieldChange> ItemChanges(string name, SortedDictionary<string, JsonObject> before, SortedDictionary<string, JsonObject> after)
    {
        foreach (var id in before.Keys.Union(after.Keys).Order(StringComparer.Ordinal))
        {
            var was = before.GetValueOrDefault(id);
            var now = after.GetValueOrDefault(id);
            if (was is null)
            {
                yield return new FieldChange($"{name} {id}", null, Summary(now!));
            }
            else if (now is null)
            {
                yield return new FieldChange($"{name} {id}", Summary(was), null);
            }
            else
            {
                foreach (var f in Fields(was, now, $"{name} {id}."))
                {
                    yield return f;
                }
            }
        }
    }

    /// <summary>A list whose entries all have an id, by id; an absent or empty list is an empty one; null for other values.</summary>
    private static SortedDictionary<string, JsonObject>? Keyed(JsonNode? n)
    {
        if (Empty(n))
        {
            return new(StringComparer.Ordinal);
        }

        return n is JsonArray arr && arr.All(i => i is JsonObject o && o["id"] is JsonValue v && v.TryGetValue<string>(out _)) ? Items(arr) : null;
    }

    /// <summary>An item in one line: its values without the id, a name equal to the id, and meta.</summary>
    private static string Summary(JsonObject item)
    {
        var id = item["id"]?.GetValue<string>();
        return string.Join("; ", item
            .Where(p => p.Key is not ("id" or "meta") && !Empty(p.Value) && !(p.Key == "name" && Text(p.Value) == id))
            .Select(p => $"{p.Key} {Text(p.Value)}"));
    }

    private static bool IsRange(JsonNode? n) => n is JsonObject o && o.Count == 2 && o["from"] is JsonValue && o["to"] is JsonValue;

    private static string Range(JsonNode n) =>
        n["from"]!.ToJsonString() == n["to"]!.ToJsonString() ? n["from"]!.ToJsonString() : $"{n["from"]!.ToJsonString()}-{n["to"]!.ToJsonString()}";

    /// <summary>An empty list or object counts as absent (the model fills defaults).</summary>
    private static bool Empty(JsonNode? n) => n is null || n is JsonArray { Count: 0 } || n is JsonObject { Count: 0 };

    private static string? Text(JsonNode? n) => Empty(n) ? null : n switch
    {
        JsonValue v when v.TryGetValue<string>(out var s) => s,
        JsonArray arr when arr.All(i => i is JsonValue iv && iv.TryGetValue<string>(out _)) => string.Join(", ", arr.Select(i => i!.GetValue<string>())),
        JsonArray arr when arr.All(IsRange) => string.Join(", ", arr.Select(i => Range(i!))),
        JsonObject o when IsRange(o) => Range(o),
        _ => n!.ToJsonString(),
    };

    // ---- findings, exposure, flows, protection needs ---------------------------------------------------------------------

    private static (List<FindingChange> New, List<FindingChange> Resolved) FindingChanges(AnalysisResult before, AnalysisResult after)
    {
        static List<Finding> Open(AnalysisResult r) => [.. r.Findings.Where(f => f.Accepted != true)];

        // a finding is the same when its code, message and refs are, with connections compared by their stable key
        static Func<Finding, string> KeyIn(AnalysisResult r)
        {
            var stable = ConnectionKeys(r.Landscape.Connections).ToDictionary(k => k.Connection.Id, k => k.Key, StringComparer.Ordinal);
            return f => $"{f.Code}|{string.Join(",", f.Refs.Select(x => stable.GetValueOrDefault(x, x)))}|{f.Message}";
        }

        var oldKey = KeyIn(before);
        var newKey = KeyIn(after);
        var old = Open(before).Select(oldKey).ToHashSet(StringComparer.Ordinal);
        var now = Open(after).Select(newKey).ToHashSet(StringComparer.Ordinal);
        static FindingChange Of(Finding f) => new(f.Severity, f.Code, f.Message, f.Refs, f.File, f.Line);
        return (
            [.. Open(after).Where(f => !old.Contains(newKey(f))).OrderBy(f => Sev.Order(f.Severity)).Select(Of)],
            [.. Open(before).Where(f => !now.Contains(oldKey(f))).OrderBy(f => Sev.Order(f.Severity)).Select(Of)]);
    }

    private static string CiaText(Cia? c) => c is null ? "normal/normal/normal" : $"{c.C}/{c.I}/{c.A}";

    private static (List<ExposureChange>, List<ExposureChange>) ExposureChanges(AnalysisResult before, AnalysisResult after)
    {
        List<ExposureChange> Diff(AnalysisResult x, AnalysisResult y) => [.. y.Exposed
            .Where(e => !x.Exposed.ContainsKey(e.Key))
            .OrderBy(e => e.Key, StringComparer.Ordinal)
            .Select(e =>
            {
                var el = y.Landscape.Elements.Find(v => v.Id == e.Key);
                return new ExposureChange(e.Key, el?.Name ?? e.Key, CiaText(el?.Cia), e.Value.ViaRules);
            })];
        return (Diff(before, after), Diff(after, before));
    }

    private static (List<FlowChange>, List<FlowChange>, List<FlowChange>) FlowChanges(AnalysisResult before, AnalysisResult after)
    {
        static Dictionary<string, RequiredFlow> Of(AnalysisResult r) =>
            Views.RequiredFlows(r).List.Where(f => f.Filtered).ToDictionary(f => f.Id, StringComparer.Ordinal);
        static FlowChange C(RequiredFlow f) => new(f.Id, f.From, f.To, f.Protocol, Net.FormatPorts(f.Ports), f.Status);
        var a = Of(before);
        var b = Of(after);
        return (
            [.. b.Values.Where(f => !a.ContainsKey(f.Id)).OrderBy(f => f.Id, StringComparer.Ordinal).Select(C)],
            [.. a.Values.Where(f => !b.ContainsKey(f.Id)).OrderBy(f => f.Id, StringComparer.Ordinal).Select(C)],
            [.. b.Values.Where(f => a.TryGetValue(f.Id, out var o) && o.Status != f.Status).OrderBy(f => f.Id, StringComparer.Ordinal).Select(C)]);
    }

    private static List<CiaChange> CiaChanges(Landscape before, Landscape after)
    {
        var result = new List<CiaChange>();

        void Add<T>(string kind, List<T> a, List<T> b, Func<T, string> id, Func<T, string> name, Func<T, Cia?> cia)
        {
            var old = a.GroupBy(id).ToDictionary(g => g.Key, g => g.First(), StringComparer.Ordinal);
            foreach (var item in b.OrderBy(id, StringComparer.Ordinal))
            {
                if (old.TryGetValue(id(item), out var was) && CiaText(cia(was)) != CiaText(cia(item)))
                {
                    result.Add(new CiaChange(kind, id(item), name(item), CiaText(cia(was)), CiaText(cia(item))));
                }
            }
        }

        Add("system", before.Systems, after.Systems, s => s.Id, s => s.Name, s => s.Cia);
        Add("process", before.Processes, after.Processes, p => p.Id, p => p.Name, p => p.Cia);
        Add("element", before.Elements, after.Elements, e => e.Id, e => e.Name, e => e.Cia);
        return result;
    }

    /// <summary>Systems with criticality high or critical, or a very high protection need.</summary>
    private static IEnumerable<string> CriticalSystems(Landscape l) => l.Systems
        .Where(s => s.Criticality is "high" or "critical" or "very-high" || CiaText(s.Cia).Contains("very-high", StringComparison.Ordinal))
        .Select(s => s.Id);

    private static List<AffectedItem> AffectedBy(Landscape before, Landscape after, List<ItemChange> changes, List<CiaChange> cia)
    {
        var why = new SortedDictionary<string, List<string>>(StringComparer.Ordinal);

        void Mark(string system, string reason)
        {
            if (!why.TryGetValue(system, out var list))
            {
                why[system] = list = [];
            }

            if (!list.Contains(reason))
            {
                list.Add(reason);
            }
        }

        var elements = before.Elements.Concat(after.Elements).GroupBy(e => e.Id, StringComparer.Ordinal)
            .ToDictionary(g => g.Key, g => g.SelectMany(e => e.Systems).Distinct(StringComparer.Ordinal).ToList(), StringComparer.Ordinal);
        var connections = new Dictionary<string, Connection>(StringComparer.Ordinal);
        foreach (var list in new[] { before.Connections, after.Connections })
        {
            foreach (var (key, conn) in ConnectionKeys(list))
            {
                connections.TryAdd(key, conn);
            }
        }
        foreach (var c in changes)
        {
            switch (c.Kind)
            {
                case "element":
                    foreach (var s in elements.GetValueOrDefault(c.Id) ?? [])
                    {
                        Mark(s, $"element {c.Id} {c.Change}");
                    }

                    break;
                case "connection" when connections.TryGetValue(c.Id, out var conn):
                    foreach (var s in (elements.GetValueOrDefault(conn.From) ?? []).Concat(elements.GetValueOrDefault(conn.To) ?? []))
                    {
                        Mark(s, $"connection {conn.From} → {conn.To} {c.Change}");
                    }

                    break;
                case "system":
                    Mark(c.Id, $"system {c.Change}");
                    break;
                case "vendor":
                    // a changed contract or provider touches what the vendor makes, provides or supports
                    foreach (var v in before.Vendors.Concat(after.Vendors).Where(v => v.Id == c.Id))
                    {
                        foreach (var sid in v.Systems.Concat(v.Elements.SelectMany(e => elements.GetValueOrDefault(e) ?? [])))
                        {
                            Mark(sid, $"vendor {c.Id} {c.Change}");
                        }
                    }

                    break;
            }
        }

        foreach (var c in cia.Where(c => c.Kind == "system"))
        {
            Mark(c.Id, $"protection needs {c.Before} → {c.After}");
        }

        var systems = before.Systems.Concat(after.Systems).GroupBy(s => s.Id, StringComparer.Ordinal)
            .ToDictionary(g => g.Key, g => g.Last(), StringComparer.Ordinal);
        var result = why.Select(w => new AffectedItem("system", w.Key, systems.GetValueOrDefault(w.Key)?.Name ?? w.Key,
            systems.GetValueOrDefault(w.Key)?.Owner, w.Value)).ToList();

        foreach (var p in after.Processes.Concat(before.Processes).DistinctBy(p => p.Id).OrderBy(p => p.Id, StringComparer.Ordinal))
        {
            var hit = p.Systems.Where(why.ContainsKey).ToList();
            var own = changes.Find(c => c.Kind == "process" && c.Id == p.Id);
            var reasons = hit.Select(s => $"uses system {s}").Concat(own is null ? [] : [$"process {own.Change}"]).ToList();
            if (reasons.Count > 0)
            {
                result.Add(new AffectedItem("process", p.Id, p.Name, p.Owner, reasons));
            }
        }

        return result;
    }

    // ---- Markdown ---------------------------------------------------------------------------------------------------------

    /// <summary>The report as Markdown, for a pull request description (the same structure every time).</summary>
    public static string ToMarkdown(ImpactReport report)
    {
        ArgumentNullException.ThrowIfNull(report);
        var sb = new StringBuilder();
        var inv = CultureInfo.InvariantCulture;
        sb.Append(inv, $"**Change risk: {report.Risk}**\n\n");
        foreach (var r in report.RiskReasons)
        {
            sb.Append(inv, $"- {r}\n");
        }

        sb.Append("\n#### What changed\n\n");
        if (report.Changes.Count == 0)
        {
            sb.Append("Nothing.\n");
        }

        foreach (var c in report.Changes)
        {
            sb.Append(inv, $"- {c.Change} {c.Kind} `{c.Id}`{(c.Name != c.Id ? $" ({c.Name})" : "")}\n");
            foreach (var f in c.Fields)
            {
                sb.Append(inv, $"  - {f.Field}: {f.Before ?? "–"} → {f.After ?? "–"}\n");
            }
        }

        Section(sb, "New findings", report.NewFindings, f => $"{f.Severity} `{f.Code}`: {f.Message}");
        Section(sb, "Resolved findings", report.ResolvedFindings, f => $"{f.Severity} `{f.Code}`: {f.Message}");
        Section(sb, "Newly reachable from untrusted zones", report.NewlyExposed, e => $"`{e.Element}` ({e.Cia}) via {string.Join(", ", e.ViaRules)}");
        Section(sb, "No longer reachable from untrusted zones", report.NoLongerExposed, e => $"`{e.Element}`");
        Section(sb, "Firewall flows needed now", report.FlowsAdded, f => $"{f.From} → {f.To} {f.Protocol}/{f.Ports} ({f.Status})");
        Section(sb, "Firewall flows no longer needed", report.FlowsRemoved, f => $"{f.From} → {f.To} {f.Protocol}/{f.Ports}");
        Section(sb, "Firewall flows with a new status", report.FlowsChanged, f => $"{f.From} → {f.To} {f.Protocol}/{f.Ports}: {f.Status}");
        Section(sb, "Protection needs (C/I/A)", report.CiaChanges, c => $"{c.Kind} `{c.Id}`: {c.Before} → {c.After}");
        Section(sb, "Affected systems and processes", report.Affected,
            a => $"{a.Kind} `{a.Id}`{(a.Owner is null ? "" : $" (owner {a.Owner})")}: {string.Join("; ", a.Why)}");
        return sb.ToString();
    }

    private static void Section<T>(StringBuilder sb, string title, List<T> items, Func<T, string> line)
    {
        if (items.Count == 0)
        {
            return;
        }

        sb.Append(CultureInfo.InvariantCulture, $"\n#### {title}\n\n");
        foreach (var i in items)
        {
            sb.Append(CultureInfo.InvariantCulture, $"- {line(i)}\n");
        }
    }
}
