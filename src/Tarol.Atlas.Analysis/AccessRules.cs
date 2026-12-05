using System.Text.RegularExpressions;
using Tarol.Atlas.Analysis.Model;

namespace Tarol.Atlas.Analysis;

/// <summary>
/// Roles, device profiles and VPNs (access.ts): device baselines from what the roles on a device can reach; over-reach
/// (the firewall sees networks, not roles); privileged access only from dedicated devices; VPN selectors, pools, crypto.
/// </summary>
public static partial class AccessRules
{
    [GeneratedRegex(@"\b(3?des|md5|sha1|dh(1|2|5)|modp(768|1024)|ikev1|aggressive)\b", RegexOptions.IgnoreCase)]
    private static partial Regex WeakCrypto();

    [GeneratedRegex("mfa", RegexOptions.IgnoreCase)]
    private static partial Regex Mfa();

    private const int MaxList = 6;

    private static string ListText(List<string> xs) =>
        xs.Count > MaxList ? $"{string.Join(", ", xs.Take(MaxList))} … (+{xs.Count - MaxList})" : string.Join(", ", xs);

    /// <summary>What the firewall opens on one socket (element, protocol, ports).</summary>
    public sealed class Socket
    {
        public List<string> Labels { get; init; } = [];

        public required string Element { get; init; }

        public List<string> Rules { get; init; } = [];
    }

    private static string SocketOf(string elId, ElementInterface i) => $"{elId}|{i.Protocol}|{Net.FormatPorts(i.Ports)}";

    /// <summary>What the firewall lets an element reach in other zones (allow rules only, first match ignored).</summary>
    public static List<KeyValuePair<string, Socket>> ReachFrom(Landscape l, LandscapeIndex ix, Element src, Func<Element, Element, bool> filtered)
    {
        ArgumentNullException.ThrowIfNull(l);
        ArgumentNullException.ThrowIfNull(ix);
        ArgumentNullException.ThrowIfNull(filtered);
        var sockets = new List<KeyValuePair<string, Socket>>();
        foreach (var r in l.Firewall)
        {
            if (r.Action != "allow" || !ix.MatchesAny(r.From, src))
            {
                continue;
            }

            foreach (var d in ix.ElementsMatching(r.To))
            {
                if (d.Id == src.Id || !filtered(src, d))
                {
                    continue;
                }

                foreach (var i in d.Interfaces)
                {
                    if (r.Protocol != "any" && i.Protocol != "any" && r.Protocol != i.Protocol)
                    {
                        continue;
                    }

                    if (!Net.PortsOverlap(r.Ports, i.Ports))
                    {
                        continue;
                    }

                    var k = SocketOf(d.Id, i);
                    var index = sockets.FindIndex(x => x.Key == k);
                    var x = index >= 0 ? sockets[index].Value : new Socket { Element = d.Id };
                    if (index < 0)
                    {
                        sockets.Add(new(k, x));
                    }

                    if (!x.Labels.Contains($"{d.Id}:{i.Id}"))
                    {
                        x.Labels.Add($"{d.Id}:{i.Id}");
                    }

                    if (!x.Rules.Contains(r.Id))
                    {
                        x.Rules.Add(r.Id);
                    }
                }
            }
        }

        return sockets;
    }

    /// <summary>Sockets a list of <c>element:interface</c> targets stands for.</summary>
    private static HashSet<string> TargetSockets(LandscapeIndex ix, List<string> targets)
    {
        var result = new HashSet<string>(StringComparer.Ordinal);
        foreach (var t in targets)
        {
            var parts = t.Split(':');
            if (!ix.El.TryGetValue(parts[0], out var el))
            {
                continue;
            }

            foreach (var i in el.Interfaces)
            {
                if (parts.Length < 2 || parts[1].Length == 0 || i.Id == parts[1])
                {
                    result.Add(SocketOf(parts[0], i));
                }
            }
        }

        return result;
    }

    internal static void Check(Landscape l, LandscapeIndex ix, Func<Element, Element, bool> filtered, FindingSink sink)
    {
        var roleById = l.Roles.ToDictionary(r => r.Id, StringComparer.Ordinal);
        string[] levelOrder = ["normal", "high", "very-high"];

        // 1. Device baselines from what the roles on a device can reach
        var profileLevel = new Dictionary<string, string>(StringComparer.Ordinal);
        foreach (var p in l.Profiles)
        {
            string? level = null;
            var why = "";
            foreach (var rid in p.Roles)
            {
                var role = roleById[rid];
                if (role.Privileged && CiaRules.Rank(level) < CiaRules.Rank("very-high"))
                {
                    // admin access reaches everything behind the jump host: always the strictest baseline
                    level = "very-high";
                    why = $"{role.Name} is a privileged role";
                }

                foreach (var t in role.Access)
                {
                    var el = ix.El.GetValueOrDefault(t.Split(':')[0]);
                    if (el?.Cia is not { } cia)
                    {
                        continue;
                    }

                    foreach (var d in new[] { 'c', 'i' })
                    {
                        if (CiaRules.Rank(cia[d]) > CiaRules.Rank(level))
                        {
                            level = cia[d];
                            why = $"{role.Name} → {el.Name} ({(d == 'c' ? "confidentiality" : "integrity")} {CiaRules.Label(cia[d])})";
                        }
                    }
                }
            }

            p.Level = level ?? (p.Roles.Count > 0 ? "normal" : null);
            p.LevelWhy = why.Length > 0 ? why : null;
            if (p.Level is not null)
            {
                profileLevel[p.Id] = p.Level;
            }

            // baselines are cumulative: a higher level includes the lower ones
            var upTo = p.Level is null ? [] : levelOrder.Take(Array.IndexOf(levelOrder, p.Level) + 1);
            p.Required = [.. upTo.SelectMany(lv => l.Baselines.GetValueOrDefault(lv) ?? []).Distinct(StringComparer.Ordinal)];
            p.Missing = [.. p.Required.Where(c => !p.Controls.Contains(c))];
            List<string> refs = [.. p.Elements];
            if (p.ManagedBy is null && p.Level is not null && CiaRules.Rank(p.Level) >= CiaRules.Rank("high"))
            {
                sink.Warn("unmanaged-device", $"{p.Name} is not managed (no \"managedBy\") but can reach {why}", refs, p.Span);
            }

            if (p.Missing.Count > 0)
            {
                sink.Warn("device-baseline", $"{p.Name} needs baseline \"{CiaRules.Label(p.Level!)}\"{(why.Length > 0 ? $" because {why}" : "")} – not enforced yet: {string.Join(", ", p.Missing)}", [.. refs], p.Span);
            }
        }

        // 2. What each device network can reach vs. what its roles need
        var reachCache = new Dictionary<string, List<KeyValuePair<string, Socket>>>(StringComparer.Ordinal);
        List<KeyValuePair<string, Socket>> ReachOf(Element el) =>
            reachCache.TryGetValue(el.Id, out var known) ? known : reachCache[el.Id] = ReachFrom(l, ix, el, filtered);

        foreach (var p in l.Profiles)
        {
            foreach (var rid in p.Roles)
            {
                var role = roleById[rid];
                var need = TargetSockets(ix, role.Access);

                // one finding per role and device profile, over all its networks (on site, VPN pools)
                var extra = new List<KeyValuePair<string, Socket>>();
                var nets = new List<string>();
                foreach (var elId in p.Elements)
                {
                    var el = ix.El.GetValueOrDefault(elId);
                    if (el?.Zone is null)
                    {
                        continue;
                    }

                    var hit = false;
                    foreach (var (k, x) in ReachOf(el))
                    {
                        if (need.Contains(k))
                        {
                            continue;
                        }

                        hit = true;
                        var index = extra.FindIndex(e => e.Key == k);
                        var current = index >= 0 ? extra[index].Value : new Socket { Labels = x.Labels, Element = x.Element };
                        if (index < 0)
                        {
                            extra.Add(new(k, current));
                        }

                        foreach (var r in x.Rules.Where(r => !current.Rules.Contains(r)))
                        {
                            current.Rules.Add(r);
                        }
                    }

                    if (hit)
                    {
                        nets.Add(el.Vpn is not null ? $"via {l.Vpns.Find(v => v.Id == el.Vpn)?.Name ?? el.Vpn}" : $"in {ix.Zone.GetValueOrDefault(el.Zone)?.Name ?? el.Zone}");
                    }
                }

                if (extra.Count == 0)
                {
                    continue;
                }

                List<string> NeededBy(string k) => [.. l.Roles.Where(r => r.Id != rid && TargetSockets(ix, r.Access).Contains(k)).Select(r => r.Name)];
                var byOthers = extra.Where(e => NeededBy(e.Key).Count > 0).ToList();
                var byNobody = extra.Where(e => NeededBy(e.Key).Count == 0).ToList();
                var sensitive = extra.Exists(e => ix.El.GetValueOrDefault(e.Value.Element)?.Cia is { } c && (CiaRules.Rank(c.C) >= 1 || CiaRules.Rank(c.I) >= 1));
                var parts = new List<string>();
                if (byOthers.Count > 0)
                {
                    parts.Add($"{ListText([.. byOthers.Select(e => $"{string.Join('/', e.Value.Labels)} (for {string.Join(", ", NeededBy(e.Key))})")])} because the roles share the network");
                }

                if (byNobody.Count > 0)
                {
                    parts.Add($"{ListText([.. byNobody.Select(e => $"{string.Join('/', e.Value.Labels)} (via {string.Join(',', e.Value.Rules)})")])} which no role needs");
                }

                sink.Add(
                    sensitive ? Sev.Warning : Sev.Info,
                    "role-overreach",
                    $"{role.Name} on {p.Name} ({string.Join(", ", nets)}) can also reach {string.Join("; and ", parts)} – separate the roles into their own VLAN / VPN pool or narrow the rules",
                    [.. p.Elements, .. extra.Select(e => e.Value.Element).Distinct(StringComparer.Ordinal)],
                    p.Span);
            }
        }

        // 3. Privileged access
        foreach (var role in l.Roles.Where(r => r.Privileged))
        {
            foreach (var pid in role.Profiles)
            {
                var p = l.Profiles.First(x => x.Id == pid);
                var others = p.Roles.Where(r => !roleById[r].Privileged).ToList();
                if (others.Count > 0)
                {
                    sink.Warn("privileged-shared-device", $"{p.Name} is used by privileged role {role.Name} and by {string.Join(", ", others)} – admins need dedicated devices", [.. p.Elements], p.Span);
                }
            }

            var need = TargetSockets(ix, role.Access);
            var privilegedEls = l.Profiles.Where(p => p.Roles.Count > 0 && p.Roles.TrueForAll(r => roleById[r].Privileged)).SelectMany(p => p.Elements).ToHashSet(StringComparer.Ordinal);
            foreach (var p in l.Profiles)
            {
                foreach (var elId in p.Elements)
                {
                    if (privilegedEls.Contains(elId) || ix.El.GetValueOrDefault(elId) is not { Zone: not null } el)
                    {
                        continue;
                    }

                    var hits = ReachOf(el).Where(e => need.Contains(e.Key)).ToList();
                    if (hits.Count > 0)
                    {
                        sink.Warn(
                            "privileged-target-reachable",
                            $"{ListText([.. hits.Select(h => $"{h.Value.Labels[0]} (via {string.Join(',', h.Value.Rules)})")])} – needed by privileged role {role.Name} – is reachable from {el.Name}",
                            [elId, .. hits.Select(h => h.Value.Element)],
                            p.Span);
                    }
                }
            }
        }

        // 4. VPNs
        foreach (var v in l.Vpns)
        {
            var crypto = string.Join(' ', new[] { v.Ike, v.Proposal }.Where(x => !string.IsNullOrEmpty(x)));
            if (crypto.Length > 0 && WeakCrypto().IsMatch(crypto))
            {
                sink.Warn("vpn-weak-crypto", $"vpn {v.Name} uses weak crypto ({crypto})", [], v.Span);
            }

            if (crypto.Length == 0)
            {
                sink.Add(Sev.Info, "vpn-crypto-unknown", $"vpn {v.Name} declares no ike / proposal", [], v.Span);
            }

            if (v.Type == "point-to-site")
            {
                var top = v.Pools.Select(pl => profileLevel.GetValueOrDefault(pl.Profile)).OrderByDescending(CiaRules.Rank).FirstOrDefault();
                if (top is not null && CiaRules.Rank(top) >= CiaRules.Rank("high") && !v.Auth.Exists(a => Mfa().IsMatch(a)))
                {
                    sink.Warn("vpn-no-mfa", $"vpn {v.Name} gives access to systems with {CiaRules.Label(top)} protection needs but requires no MFA (auth: {(v.Auth.Count > 0 ? string.Join(", ", v.Auth) : "none")})", [], v.Span);
                }

                foreach (var pl in v.Pools)
                {
                    var own = ix.ZoneChain(pl.Zone).ToHashSet(StringComparer.Ordinal);
                    foreach (var z in l.Zones)
                    {
                        if (own.Contains(z.Id) || ix.ZoneChain(z.Id).Contains(pl.Zone))
                        {
                            continue;
                        }

                        var clash = z.Cidrs.Where(c => c != "0.0.0.0/0" && (Net.SafeContains(c, pl.Cidr) || Net.SafeContains(pl.Cidr, c))).ToList();
                        if (clash.Count > 0)
                        {
                            sink.Error("vpn-pool-overlap", $"vpn {v.Name}: pool {pl.Cidr} ({pl.Profile}) overlaps zone {z.Id} ({string.Join(", ", clash)})", [pl.Element], v.Span);
                        }
                    }
                }
            }
            else if (v.Sites.Count == 2)
            {
                int SideOf(Element e) => v.Sites.FindIndex(s => ix.ZoneChain(e.Zone).Exists(s.Zones.Contains));
                var usedNets = new HashSet<string>(StringComparer.Ordinal);
                var usedZones = new HashSet<string>(StringComparer.Ordinal);
                foreach (var c in l.Connections)
                {
                    if (ix.El.GetValueOrDefault(c.From) is not { } src || ix.El.GetValueOrDefault(c.To) is not { } dst)
                    {
                        continue;
                    }

                    var a = SideOf(src);
                    var b = SideOf(dst);
                    if (a < 0 || b < 0 || a == b)
                    {
                        continue;
                    }

                    var ok = true;
                    foreach (var (e, side) in new[] { (src, a), (dst, b) })
                    {
                        ix.ZoneChain(e.Zone).ForEach(z => usedZones.Add(z));
                        foreach (var address in ix.AddressesOf(e))
                        {
                            var net = v.Sites[side].Networks.Find(n => Net.SafeContains(n, address));
                            if (net is not null)
                            {
                                usedNets.Add($"{side}|{net}");
                            }
                            else
                            {
                                ok = false;
                            }
                        }
                    }

                    if (!ok)
                    {
                        sink.Error("vpn-not-covered", $"{c.From} → {c.To} goes through {v.Name} but {string.Join(' ', ix.AddressesOf(src))} → {string.Join(' ', ix.AddressesOf(dst))} is not inside the tunnel networks – it will not pass", [c.Id, c.From, c.To], v.Span);
                    }
                }

                for (var side = 0; side < v.Sites.Count; side++)
                {
                    var s = v.Sites[side];
                    foreach (var n in s.Networks)
                    {
                        if (!usedNets.Contains($"{side}|{n}"))
                        {
                            sink.Warn("vpn-selector-unused", $"vpn {v.Name}: network {n} behind {s.Gateway} is not used by any connection between the sites", [], v.Span);
                            continue;
                        }

                        var idle = l.Zones.Where(z => z.Cidrs.Count > 0 && z.Cidrs.TrueForAll(c => Net.SafeContains(n, c)) && !usedZones.Contains(z.Id)).Select(z => z.Id).ToList();
                        if (idle.Count > 0)
                        {
                            sink.Add(Sev.Info, "vpn-selector-broad", $"vpn {v.Name}: network {n} also covers {string.Join(", ", idle)}, which no connection between the sites needs", [], v.Span);
                        }
                    }
                }
            }
        }
    }
}
