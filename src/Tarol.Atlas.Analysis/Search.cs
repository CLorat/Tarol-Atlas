using Tarol.Atlas.Analysis.Model;

namespace Tarol.Atlas.Analysis;

/// <summary>One search result: what it is, its id and name, and which field matched.</summary>
public sealed record SearchHit(string Kind, string Id, string Name, string Field, string Value, string? Zone);

/// <summary>
/// Finds zones, elements, systems, interfaces, firewall rules and risks by id, name, tag, technology, owner, IP address or
/// network: an IP address finds the elements that have it and the zones whose CIDRs contain it.
/// </summary>
public static class Search
{
    public static List<SearchHit> Find(AnalysisResult a, string query, int limit = 50)
    {
        ArgumentNullException.ThrowIfNull(a);
        ArgumentNullException.ThrowIfNull(query);
        var q = query.Trim();
        if (q.Length == 0)
        {
            return [];
        }

        var isAddress = Net.IsCidrLike(q);
        var hits = new List<(int Rank, SearchHit Hit)>();

        // rank: 0 exact id, 1 id/name prefix, 2 contained, 3 other fields
        void Match(string kind, string id, string name, string? zone, IEnumerable<(string Field, string? Value)> fields)
        {
            foreach (var (field, value) in fields)
            {
                if (string.IsNullOrEmpty(value))
                {
                    continue;
                }

                var rank = value.Equals(q, StringComparison.OrdinalIgnoreCase) ? (field == "id" ? 0 : 1)
                    : value.StartsWith(q, StringComparison.OrdinalIgnoreCase) && field is "id" or "name" ? 1
                    : value.Contains(q, StringComparison.OrdinalIgnoreCase) ? (field is "id" or "name" ? 2 : 3)
                    : isAddress && field is "ip" or "cidr" && Covers(value, q) ? 3
                    : -1;
                if (rank >= 0)
                {
                    hits.Add((rank, new SearchHit(kind, id, name, field, value, zone)));
                    return;
                }
            }
        }

        var l = a.Landscape;
        foreach (var z in l.Zones)
        {
            Match("zone", z.Id, z.Name, z.Parent, [("id", z.Id), ("name", z.Name), .. z.Cidrs.Select(c => ("cidr", (string?)c)), ("vlan", z.Vlan?.ToString(System.Globalization.CultureInfo.InvariantCulture))]);
        }

        foreach (var e in l.Elements)
        {
            Match("element", e.Id, e.Name, e.Zone, [
                ("id", e.Id), ("name", e.Name), ("hostname", e.Hostname), .. e.Ips.Select(ip => ("ip", (string?)ip)),
                ("tech", e.Tech), ("owner", e.Owner), .. e.Tags.Select(t => ("tag", (string?)t)), ("kind", e.Kind), ("description", e.Description),
            ]);
            foreach (var i in e.Interfaces)
            {
                Match("interface", $"{e.Id}:{i.Id}", $"{e.Name} · {i.Name}", e.Zone, [("id", i.Id), ("name", i.Name), ("app", i.App), ("ports", Net.FormatPorts(i.Ports))]);
            }
        }

        foreach (var s in l.Systems)
        {
            Match("system", s.Id, s.Name, null, [("id", s.Id), ("name", s.Name), ("owner", s.Owner), ("description", s.Description)]);
        }

        foreach (var r in l.Firewall)
        {
            Match("rule", r.Id, r.Id, null, [("id", r.Id), .. r.From.Select(x => ("from", (string?)x)), .. r.To.Select(x => ("to", (string?)x)), ("comment", r.Comment), ("device", r.Device)]);
        }

        foreach (var r in l.Risks)
        {
            Match("risk", r.Id, r.Title, null, [("id", r.Id), ("name", r.Title), ("owner", r.Owner)]);
        }

        return [.. hits.OrderBy(h => h.Rank).ThenBy(h => h.Hit.Name.Length).Take(limit).Select(h => h.Hit)];
    }

    // an address finds what holds it; the internet's 0.0.0.0/0 would match every address
    private static bool Covers(string value, string query) =>
        value != "0.0.0.0/0" && (value.Contains('/', StringComparison.Ordinal) ? Net.SafeContains(value, query) : Net.SafeContains(query, value));
}
