namespace Tarol.Atlas.Language.Editing;

/// <summary>
/// The file layout "one file per app, server and vendor" (docs/language/layout.md): where an item belongs, so a person
/// reading only the repository finds it. <c>atlas split</c> moves an existing landscape into it; the editor follows it for
/// new items once a landscape uses it.
/// </summary>
/// <remarks>
/// <list type="bullet">
/// <item>a system: <c>apps/&lt;id&gt;.atlas</c>, a SaaS system (<c>hosting saas</c>) <c>saas/&lt;id&gt;.atlas</c>;</item>
/// <item>a vendor: <c>vendors/&lt;id&gt;.atlas</c>;</item>
/// <item>a site with everything in it: <c>locations/&lt;site&gt;.atlas</c>; a building, floor, room or rack declared on its own
/// (with <c>parent</c>) goes to the file of the location at the top of its chain;</item>
/// <item>an element of kind host, vm or cluster: <c>servers/&lt;id&gt;.atlas</c>, whatever runs on it;</item>
/// <item>an element of exactly one system (its own <c>systems</c>, or its enclosing element's): that system's file;</item>
/// <item>a network device (firewall, router, switch, vpn, gateway, proxy, loadbalancer, access-point):
/// <c>network/&lt;id&gt;.atlas</c>;</item>
/// <item>a SaaS element without one system: <c>saas/&lt;id&gt;.atlas</c>; a person or external party: <c>external/&lt;id&gt;.atlas</c>;
/// a printer, scanner, camera, PLC, sensor or other device: <c>devices/&lt;id&gt;.atlas</c>;</item>
/// <item>any other element: nested, it stays in what encloses it; at the top level it is a shared service,
/// <c>services/&lt;id&gt;.atlas</c>;</item>
/// <item>zones, firewall rules, policies and VPNs: <c>network/zones.atlas</c>, <c>network/firewall.atlas</c>,
/// <c>network/policies.atlas</c>, <c>network/vpns.atlas</c>; aspects, processes, risks: <c>aspects.atlas</c>,
/// <c>processes.atlas</c>, <c>risks.atlas</c>; roles and device profiles <c>access.atlas</c>;</item>
/// <item>a top-level connection: the file of its source element.</item>
/// </list>
/// </remarks>
public static class FileLayout
{
    /// <summary>The folders that mark a landscape as using the layout.</summary>
    public static readonly IReadOnlyList<string> Folders = ["apps/", "saas/", "servers/", "vendors/", "locations/"];

    private static readonly HashSet<string> ServerKinds = new(StringComparer.Ordinal) { "host", "vm", "cluster" };

    private static readonly HashSet<string> NetworkKinds = new(StringComparer.Ordinal)
    {
        "firewall", "router", "switch", "vpn", "gateway", "proxy", "loadbalancer", "access-point",
    };

    private static readonly HashSet<string> DeviceKinds = new(StringComparer.Ordinal)
    {
        "printer", "scanner", "device", "laptop", "desktop", "smartphone", "tablet", "camera", "plc", "sensor",
    };

    private static readonly Dictionary<string, string> TopicFiles = new(StringComparer.Ordinal)
    {
        ["zone"] = "network/zones.atlas",
        ["rule"] = "network/firewall.atlas",
        ["policy"] = "network/policies.atlas",
        ["vpn"] = "network/vpns.atlas",
        ["aspect"] = "aspects.atlas",
        ["process"] = "processes.atlas",
        ["risk"] = "risks.atlas",
        ["role"] = "access.atlas",
        ["profile"] = "access.atlas",
    };

    /// <summary>A landscape uses the layout when it has a file in one of its <see cref="Folders"/>.</summary>
    public static bool IsUsed(IEnumerable<string> paths) =>
        paths.Any(p => Folders.Any(f => p.StartsWith(f, StringComparison.Ordinal)));

    /// <summary>The file of a system.</summary>
    public static string SystemFile(string id, string? hosting) => $"{(hosting == "saas" ? "saas" : "apps")}/{id}.atlas";

    /// <summary>The file of a vendor.</summary>
    public static string VendorFile(string id) => $"vendors/{id}.atlas";

    /// <summary>The file of a location at the top of its chain (a site), which holds everything in it.</summary>
    public static string LocationFile(string id) => $"locations/{id}.atlas";

    /// <summary>The file of a construct kept by topic (zone, rule …), or null for one kept per item.</summary>
    public static string? TopicFile(string kind) => TopicFiles.GetValueOrDefault(kind);

    /// <summary>
    /// The file an element belongs in by itself, or null when it has none: it then stays in what encloses it or what it runs on.
    /// </summary>
    /// <param name="id">The element's id.</param>
    /// <param name="kind">Its kind (null: <c>service</c>).</param>
    /// <param name="systems">Its systems, own or (nested) from the enclosing element.</param>
    /// <param name="hosting">The <c>hosting</c> of a system by id.</param>
    public static string? ElementHome(string id, string? kind, IReadOnlyList<string> systems, Func<string, string?> hosting)
    {
        ArgumentNullException.ThrowIfNull(systems);
        ArgumentNullException.ThrowIfNull(hosting);
        kind ??= "service";
        if (ServerKinds.Contains(kind))
        {
            return $"servers/{id}.atlas";
        }

        if (systems is [var only])
        {
            return SystemFile(only, hosting(only));
        }

        return kind switch
        {
            _ when NetworkKinds.Contains(kind) => $"network/{id}.atlas",
            "saas" => $"saas/{id}.atlas",
            "person" or "external" => $"external/{id}.atlas",
            _ when DeviceKinds.Contains(kind) => $"devices/{id}.atlas",
            _ => null,
        };
    }

    /// <summary>The file of a top-level element without a home of its own: a shared service.</summary>
    public static string ServiceFile(string id) => $"services/{id}.atlas";

    /// <summary>
    /// The moves that bring the <c>.atlas</c> files into the layout (YAML files are left alone): top-level items to their file,
    /// nested elements that belong elsewhere out of what encloses them, with <c>runs-on</c> keeping what they run on. Applying
    /// them with <see cref="LandscapeEditor"/> changes no meaning; applied to a landscape in the layout there are none.
    /// </summary>
    public static List<EditOperation> Plan(IEnumerable<(string Path, string Text)> files)
    {
        ArgumentNullException.ThrowIfNull(files);
        var bag = new DiagnosticBag();
        var roots = files.Where(f => f.Path.EndsWith(".atlas", StringComparison.Ordinal))
            .OrderBy(f => f.Path, StringComparer.Ordinal)
            .Select(f => (f.Path, Root: LandscapeLoader.Parse(f.Path, f.Text, bag).Root))
            .ToList();
        if (bag.Items.FirstOrDefault(d => d.Severity == Severity.Error) is { } error)
        {
            throw new FormatException($"{error.Span.File}:{error.Span.Line}: {error.Message} – fix it before splitting");
        }

        var hosting = roots.SelectMany(r => r.Root.Items("systems"))
            .Where(s => s.Str("id") is not null)
            .GroupBy(s => s.Str("id")!, StringComparer.Ordinal)
            .ToDictionary(g => g.Key, g => g.First().Str("hosting"), StringComparer.Ordinal);
        string? Hosting(string system) => hosting.GetValueOrDefault(system);

        // where every element ends up: its home; else what encloses it; else, at the top level, a shared service
        var info = new Dictionary<string, (string? Home, string? Enclosing)>(StringComparer.Ordinal);
        foreach (var (_, root) in roots)
        {
            foreach (var e in root.Items("elements"))
            {
                Collect(e, null, []);
            }
        }

        void Collect(MapNode e, string? enclosing, IReadOnlyList<string> inherited)
        {
            if (e.Str("id") is not { } id)
            {
                return;
            }

            var systems = e.Has("systems") ? e.Strs("systems").ToList() : inherited;
            info.TryAdd(id, (ElementHome(id, e.Str("kind"), systems, Hosting), enclosing));
            foreach (var child in e.Items("children"))
            {
                Collect(child, id, systems);
            }
        }

        var target = new Dictionary<string, string>(StringComparer.Ordinal);
        string FileOf(string id, int depth)
        {
            if (target.TryGetValue(id, out var known))
            {
                return known;
            }

            var (home, enclosing) = info[id];
            var file = home ?? (enclosing is not null && depth < 64 ? FileOf(enclosing, depth + 1) : ServiceFile(id));
            target[id] = file;
            return file;
        }

        foreach (var id in info.Keys)
        {
            FileOf(id, 0);
        }

        var ops = new List<EditOperation>();
        void Move(string kind, string id, string from, string to)
        {
            if (from != to)
            {
                ops.Add(new MoveItem(ItemPath.Of(kind, id), null, to));
            }
        }

        // systems and vendors first, so they head their files
        foreach (var (path, root) in roots)
        {
            foreach (var s in root.Items("systems").Where(s => s.Str("id") is not null))
            {
                Move("system", s.Str("id")!, path, SystemFile(s.Str("id")!, s.Str("hosting")));
            }
        }

        foreach (var (path, root) in roots)
        {
            foreach (var v in root.Items("vendors").Where(v => v.Str("id") is not null))
            {
                Move("vendor", v.Str("id")!, path, VendorFile(v.Str("id")!));
            }
        }

        // locations: each top-level one to the file of the location at the top of its chain, sites first
        var locationParent = new Dictionary<string, string?>(StringComparer.Ordinal);
        void Locations(MapNode map, string? enclosing)
        {
            foreach (var level in Schema.LocationLevels)
            {
                foreach (var l in map.Items(level + "s").Where(l => l.Str("id") is not null))
                {
                    locationParent.TryAdd(l.Str("id")!, l.Str("parent") ?? enclosing);
                    Locations(l, l.Str("id"));
                }
            }
        }

        foreach (var (_, root) in roots)
        {
            Locations(root, null);
        }

        string TopOf(string id)
        {
            for (var depth = 0; depth < 64 && locationParent.GetValueOrDefault(id) is { } up && locationParent.ContainsKey(up); depth++)
            {
                id = up;
            }

            return id;
        }

        foreach (var level in Schema.LocationLevels)
        {
            foreach (var (path, root) in roots)
            {
                foreach (var l in root.Items(level + "s").Where(l => l.Str("id") is not null))
                {
                    Move(level, l.Str("id")!, path, LocationFile(TopOf(l.Str("id")!)));
                }
            }
        }

        foreach (var (path, root) in roots)
        {
            foreach (var e in root.Items("elements"))
            {
                Elements(e, path, null);
            }
        }

        void Elements(MapNode e, string file, string? parent)
        {
            if (e.Str("id") is not { } id || !target.TryGetValue(id, out var to))
            {
                return;
            }

            if (parent is null)
            {
                Move("element", id, file, to);
            }
            else if (to != file)
            {
                ops.Add(new MoveItem(ItemPath.Of("element", id), null, to));
                if (!e.Has("parent"))
                {
                    ops.Add(new SetProperty(ItemPath.Of("element", id), "runs-on", [parent]));
                }
            }

            foreach (var child in e.Items("children"))
            {
                Elements(child, to, id);
            }
        }

        foreach (var (path, root) in roots)
        {
            foreach (var field in Schema.File.Fields.Where(f => f.Kind == FieldKind.Items && f.Type != Schema.Location && f.Key is not ("systems" or "vendors" or "elements")))
            {
                var kind = LandscapeEditor.KindOf(field);
                var items = root.Items(field.Key);
                for (var i = 0; i < items.Count; i++)
                {
                    var to = kind == "connection"
                        ? target.GetValueOrDefault(items[i].Str("from")?.Split(':')[0] ?? "")
                        : TopicFile(kind);
                    if (to is not null)
                    {
                        Move(kind, LandscapeEditor.IdOf(items[i], field.Type!, i), path, to);
                    }
                }
            }
        }

        return ops;
    }
}
