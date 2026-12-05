using Tarol.Atlas.Analysis.Model;

namespace Tarol.Atlas.Analysis;

/// <summary>Lookups over a resolved landscape, shared by the checks and the views (check.ts <c>Index</c>).</summary>
public sealed class LandscapeIndex
{
    public static readonly IReadOnlyDictionary<string, int> TrustRank = new Dictionary<string, int>(StringComparer.Ordinal)
    {
        ["untrusted"] = 0,
        ["partner"] = 1,
        ["low"] = 2,
        ["medium"] = 3,
        ["high"] = 4,
        ["restricted"] = 5,
    };

    public static int Rank(string? trust) => trust is not null && TrustRank.TryGetValue(trust, out var r) ? r : TrustRank["medium"];

    public Landscape L { get; }

    public Dictionary<string, Zone> Zone { get; } = new(StringComparer.Ordinal);

    public Dictionary<string, Element> El { get; } = new(StringComparer.Ordinal);

    /// <summary>Parent id ("" for top level) → elements running on it.</summary>
    public Dictionary<string, List<Element>> Children { get; } = new(StringComparer.Ordinal);

    public LandscapeIndex(Landscape l)
    {
        ArgumentNullException.ThrowIfNull(l);
        L = l;
        foreach (var z in l.Zones)
        {
            Zone[z.Id] = z;
        }

        foreach (var e in l.Elements)
        {
            El[e.Id] = e;
        }

        foreach (var e in l.Elements)
        {
            var k = e.Parent ?? "";
            (Children.TryGetValue(k, out var list) ? list : Children[k] = []).Add(e);
        }
    }

    public bool HasChildren(string id) => Children.TryGetValue(id, out var c) && c.Count > 0;

    public List<string> ZoneChain(string? id)
    {
        var result = new List<string>();
        var z = id is null ? null : Zone.GetValueOrDefault(id);
        while (z is not null && result.Count < 64)
        {
            result.Add(z.Id);
            z = z.Parent is null ? null : Zone.GetValueOrDefault(z.Parent);
        }

        return result;
    }

    public List<string> ElementChain(string id)
    {
        var result = new List<string>();
        var e = El.GetValueOrDefault(id);
        while (e is not null && result.Count < 64)
        {
            result.Add(e.Id);
            e = e.Parent is null ? null : El.GetValueOrDefault(e.Parent);
        }

        return result;
    }

    public string? TrustOf(Element el) => el.Zone is null ? null : Zone.GetValueOrDefault(el.Zone)?.Trust;

    /// <summary>CIDRs an element is known to live in: its own IPs, else the innermost zone with ranges.</summary>
    public List<string> AddressesOf(Element el)
    {
        if (el.Ips.Count > 0)
        {
            return el.Ips;
        }

        foreach (var z in ZoneChain(el.Zone))
        {
            var cidrs = Zone[z].Cidrs;
            if (cidrs.Count > 0)
            {
                return cidrs;
            }
        }

        return [];
    }

    /// <summary>Does a rule or policy endpoint (zone, element, CIDR, <c>any</c>) cover the element?</summary>
    public bool Matches(string ep, Element el)
    {
        if (ep == "any")
        {
            return true;
        }

        if (Zone.ContainsKey(ep))
        {
            return ZoneChain(el.Zone).Contains(ep);
        }

        if (El.ContainsKey(ep))
        {
            return ElementChain(el.Id).Contains(ep);
        }

        if (Net.IsCidrLike(ep))
        {
            var addresses = AddressesOf(el);
            try
            {
                return addresses.Count > 0 && addresses.TrueForAll(a => Net.CidrContains(ep, a));
            }
            catch (FormatException)
            {
                return false;
            }
        }

        return false;
    }

    public bool MatchesAny(List<string> eps, Element el) => eps.Exists(ep => Matches(ep, el));

    public List<Element> ElementsMatching(List<string> eps) => L.Elements.FindAll(e => MatchesAny(eps, e));

    /// <summary>Trust rank of a rule endpoint; 0 = untrusted (internet-like).</summary>
    public int EndpointTrust(string ep)
    {
        if (ep == "any")
        {
            return 0;
        }

        if (Zone.TryGetValue(ep, out var z))
        {
            return Rank(z.Trust);
        }

        if (El.TryGetValue(ep, out var e))
        {
            return Rank(TrustOf(e));
        }

        if (Net.IsCidrLike(ep))
        {
            // as trusted as the least-trusted zone containing it; outside every known range it is untrusted
            var best = -1;
            foreach (var zone in L.Zones)
            {
                if (zone.Cidrs.Exists(c => Net.SafeContains(c, ep)))
                {
                    best = Math.Max(best, Rank(zone.Trust));
                }
            }

            return best < 0 ? 0 : best;
        }

        return TrustRank["medium"];
    }
}
