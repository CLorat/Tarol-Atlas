using System.Globalization;
using Tarol.Atlas.Analysis.Model;
using Tarol.Atlas.Language;

namespace Tarol.Atlas.Analysis;

/// <summary>Options of an analysis.</summary>
public sealed class AnalyzeOptions
{
    /// <summary>Reference date for the expiry of risk acceptances and of vendor contracts.</summary>
    public DateOnly? Now { get; init; }
}

/// <summary>The checks (the prototype's check.ts): firewall coverage, exposure, rules, policies; then access, CIA and risks.</summary>
public static class Checker
{
    private static readonly Dictionary<string, int> ExposureMinTrust = new(StringComparer.Ordinal)
    {
        ["public"] = 0,
        ["partner"] = 1,
        ["internal"] = 2,
        ["private"] = 99,
    };

    private static int MinTrust(string exposure) => ExposureMinTrust.GetValueOrDefault(exposure, 2);

    private static bool ProtoMatch(string rule, string conn) => rule == "any" || rule == conn;

    /// <summary>Reads, resolves and checks: language diagnostics become findings with their position.</summary>
    public static AnalysisResult Analyze(LoadResult load, AnalyzeOptions? options = null)
    {
        ArgumentNullException.ThrowIfNull(load);
        var diagnostics = load.Diagnostics.Select(d => new Finding
        {
            Severity = Diagnostic.Name(d.Severity),
            Code = d.Code,
            Message = d.Message,
            File = d.Span.File,
            Line = d.Span.Line > 0 ? d.Span.Line : null,
            Column = d.Span.Line > 0 ? d.Span.Column : null,
        });
        var (landscape, findings) = Resolver.Resolve(load.Files);
        return Analyze(landscape, [.. diagnostics, .. findings], options);
    }

    public static AnalysisResult Analyze(Landscape landscape, List<Finding> initial, AnalyzeOptions? options = null)
    {
        ArgumentNullException.ThrowIfNull(landscape);
        var sink = new FindingSink();
        sink.Items.AddRange(initial);
        var ix = new LandscapeIndex(landscape);
        var connections = landscape.Connections;
        var firewall = landscape.Firewall;
        var connectionRules = new Dictionary<string, List<string>>(StringComparer.Ordinal);
        var connectionFiltered = new Dictionary<string, bool>(StringComparer.Ordinal);
        var ruleUsage = firewall.ToDictionary(r => r.Id, _ => new List<string>(), StringComparer.Ordinal);
        var decisiveUse = new HashSet<string>(StringComparer.Ordinal);

        bool Filtered(Element src, Element dst) =>
            src.Zone is not null && dst.Zone is not null && (src.Zone != dst.Zone || ix.ZoneChain(src.Zone).Exists(z => ix.Zone[z].Microsegmented));

        bool RuleMatches(FirewallRule r, Element src, Element dst, Connection c) =>
            ProtoMatch(r.Protocol, c.Protocol) && Net.PortsCover(r.Ports, c.Ports) && ix.MatchesAny(r.From, src) && ix.MatchesAny(r.To, dst);

        ElementInterface? InterfaceOf(Connection c) =>
            c.ToInterface is null ? null : ix.El.GetValueOrDefault(c.To)?.Interfaces.Find(i => i.Id == c.ToInterface);

        // 1. Every boundary-crossing connection must be allowed by the firewall.
        foreach (var c in connections)
        {
            var src = ix.El[c.From];
            var dst = ix.El[c.To];
            var f = Filtered(src, dst);
            connectionFiltered[c.Id] = f;
            var matching = firewall.FindAll(r => RuleMatches(r, src, dst, c));
            var allowing = matching.FindAll(r => r.Action == "allow");
            connectionRules[c.Id] = [.. allowing.Select(r => r.Id)];
            allowing.ForEach(r => ruleUsage[r.Id].Add(c.Id));
            if (!f)
            {
                continue;
            }

            var decisive = matching.Count > 0 ? matching[0] : null;
            if (decisive is not null)
            {
                decisiveUse.Add(decisive.Id);
            }

            var label = $"{c.From} → {c.To}{(c.ToInterface is null ? "" : ":" + c.ToInterface)} ({c.Protocol}/{Net.FormatPorts(c.Ports)})";
            if (decisive is null)
            {
                sink.Error("connection-not-allowed", $"{label} crosses {src.Zone} → {dst.Zone} but no firewall rule allows it", [c.Id, c.From, c.To], c.Span);
            }
            else if (decisive.Action == "deny")
            {
                sink.Error("connection-denied", $"{label} is blocked by deny rule {decisive.Id}", [c.Id, c.From, c.To, decisive.Id], c.Span);
            }

            if (c.Ports.Count == 0 && c.Protocol != "icmp")
            {
                sink.Warn("connection-any-port", $"{label} has no port – declare an interface or port", [c.Id, c.From, c.To], c.Span);
            }

            var srcTrust = LandscapeIndex.Rank(ix.TrustOf(src));
            var dstTrust = LandscapeIndex.Rank(ix.TrustOf(dst));
            if (c.Encrypted == false)
            {
                sink.Warn("unencrypted-crossing", $"{label} crosses a zone boundary unencrypted", [c.Id, c.From, c.To], c.Span);
            }
            else if (c.Encrypted is null && Math.Min(srcTrust, dstTrust) <= 1)
            {
                sink.Warn("encryption-unknown", $"{label} touches an untrusted/partner zone but does not declare encrypted: true", [c.Id, c.From, c.To], c.Span);
            }

            if (srcTrust <= 1 && string.IsNullOrEmpty(c.Auth) && InterfaceOf(c)?.Exposure != "public")
            {
                sink.Add(Sev.Info, "no-auth", $"{label} comes from {src.Zone} without declared authentication", [c.Id, c.From, c.To], c.Span);
            }
        }

        // 2. Declared intent vs. interface exposure.
        foreach (var c in connections)
        {
            var iface = InterfaceOf(c);
            if (iface is null || !connectionFiltered[c.Id])
            {
                continue;
            }

            var src = ix.El[c.From];
            var dst = ix.El[c.To];
            var srcTrust = LandscapeIndex.Rank(ix.TrustOf(src));
            var violates = iface.Exposure == "private" ? src.Zone != dst.Zone : srcTrust < MinTrust(iface.Exposure);
            if (violates)
            {
                sink.Error("exposure-violation", $"{c.From} ({src.Zone}) uses {dst.Id}:{iface.Id} which is declared \"{iface.Exposure}\" – raise the exposure or remove the connection", [c.Id, c.From, c.To], c.Span);
            }
        }

        // 3. Firewall rules: unused, too broad, exposing more than declared.
        var reachability = new List<Reachability>();
        var exposed = new Dictionary<string, Exposure>(StringComparer.Ordinal);
        var connById = new Dictionary<string, Connection>(StringComparer.Ordinal);
        foreach (var c in connections)
        {
            connById.TryAdd(c.Id, c);
        }

        foreach (var r in firewall)
        {
            if (r.Action != "allow")
            {
                continue;
            }

            var used = ruleUsage[r.Id].FindAll(cid => connectionFiltered[cid]);
            var srcTrust = r.From.Count == 0 ? int.MaxValue : r.From.Min(ix.EndpointTrust);
            var srcEls = ix.ElementsMatching(r.From);
            var dstEls = ix.ElementsMatching(r.To);
            var desc = $"{string.Join(',', r.From)} → {string.Join(',', r.To)} {r.Protocol}/{Net.FormatPorts(r.Ports)}";
            if (used.Count == 0)
            {
                sink.Warn("unused-rule", $"firewall rule {r.Id} ({desc}) is not needed by any declared connection", [r.Id], r.Span);
            }

            if (used.Count > 0 && !decisiveUse.Contains(r.Id))
            {
                sink.Warn("shadowed-rule", $"firewall rule {r.Id} only matches traffic already handled by earlier rules – it is redundant and can be removed", [r.Id], r.Span);
            }

            if (r.Ports.Count == 0 && r.Protocol != "icmp")
            {
                sink.Add(srcTrust == 0 ? Sev.Error : Sev.Warning, "any-port-rule", $"firewall rule {r.Id} allows any port", [r.Id], r.Span);
            }

            if (r.From.Contains("any") && r.To.Contains("any"))
            {
                sink.Error("any-any-rule", $"firewall rule {r.Id} allows any → any", [r.Id], r.Span);
            }

            // interfaces this rule opens up
            var opened = new List<(Element El, ElementInterface Iface)>();
            var anyOrCidr = r.From.Exists(ep => ep == "any" || Net.IsCidrLike(ep));
            foreach (var el in dstEls)
            {
                // traffic from sources in the same (unfiltered) zone never passes this rule
                if (srcEls.Count > 0 && !anyOrCidr && !srcEls.Exists(s => Filtered(s, el)))
                {
                    continue;
                }

                foreach (var iface in el.Interfaces)
                {
                    if (!ProtoMatch(r.Protocol, iface.Protocol) && iface.Protocol != "any")
                    {
                        continue;
                    }

                    if (Net.PortsOverlap(r.Ports, iface.Ports))
                    {
                        opened.Add((el, iface));
                    }
                }
            }

            foreach (var (el, iface) in opened)
            {
                reachability.Add(new Reachability { InterfaceId = $"{el.Id}:{iface.Id}", Element = el.Id, RuleId = r.Id, Sources = r.From, FromUntrusted = srcTrust == 0 });
                if (srcTrust == 0)
                {
                    var x = exposed.TryGetValue(el.Id, out var known) ? known : exposed[el.Id] = new Exposure();
                    if (!x.ViaRules.Contains(r.Id))
                    {
                        x.ViaRules.Add(r.Id);
                    }

                    if (!x.Interfaces.Contains(iface.Id))
                    {
                        x.Interfaces.Add(iface.Id);
                    }
                }

                var violates = iface.Exposure == "private"
                    ? !r.From.TrueForAll(ep => ep == el.Zone || (ix.El.TryGetValue(ep, out var e) && e.Zone == el.Zone))
                    : srcTrust < MinTrust(iface.Exposure);
                if (violates)
                {
                    sink.Error("over-exposed", $"firewall rule {r.Id} makes {el.Id}:{iface.Id} (declared \"{iface.Exposure}\") reachable from {string.Join(',', r.From)}", [r.Id, el.Id], r.Span);
                }
            }

            if (used.Count > 0)
            {
                // A firewall only sees host + protocol + port: interfaces sharing those are indistinguishable.
                static string Socket(string elId, ElementInterface i) => $"{elId}|{i.Protocol}|{Net.FormatPorts(i.Ports)}";
                var usedSockets = used.SelectMany(cid =>
                {
                    var c = connById[cid];
                    var i = InterfaceOf(c);
                    return i is null ? [] : new[] { Socket(c.To, i) };
                }).ToHashSet(StringComparer.Ordinal);
                var extra = opened.Where(o => !usedSockets.Contains(Socket(o.El.Id, o.Iface))).Select(o => $"{o.El.Id}:{o.Iface.Id}").ToList();
                if (extra.Count > 0)
                {
                    sink.Warn("overbroad-rule", $"firewall rule {r.Id} also opens {string.Join(", ", extra)} which no declared connection needs", [r.Id, .. extra.Select(x => x.Split(':')[0])], r.Span);
                }

                var usedPorts = used.SelectMany(cid => connById[cid].Ports);
                var unique = new SortedSet<int>(usedPorts.Where(p => p.To - p.From < 4096).SelectMany(p => Enumerable.Range(p.From, p.To - p.From + 1)));
                if (r.Ports.Count > 0 && unique.Count > 0 && Net.PortCount(r.Ports) > unique.Count)
                {
                    sink.Warn("overbroad-ports", $"firewall rule {r.Id} allows ports {Net.FormatPorts(r.Ports)} but only {string.Join(',', unique)} are used", [r.Id], r.Span);
                }

                // source broader than needed (only for trusted, enumerable sources)
                if (srcTrust > 0 && r.From.Exists(ep => !ix.El.ContainsKey(ep)))
                {
                    var usedSrc = used.Select(cid => connById[cid].From).Distinct(StringComparer.Ordinal).ToList();
                    var usedChains = usedSrc.SelectMany(ix.ElementChain).ToHashSet(StringComparer.Ordinal);
                    var unnecessary = srcEls.Where(e => e.Kind != "person" && !usedChains.Contains(e.Id) && !ix.HasChildren(e.Id)).ToList();
                    if (unnecessary.Count > 0 && usedSrc.Count <= 3)
                    {
                        sink.Add(Sev.Info, "broad-source", $"firewall rule {r.Id} allows {srcEls.Count} source elements; only {string.Join(", ", usedSrc)} need it", [r.Id, .. usedSrc], r.Span);
                    }
                }
            }

            // rule targets an element directly on a port it does not declare
            foreach (var ep in r.To)
            {
                if (!ix.El.TryGetValue(ep, out var el) || ix.HasChildren(el.Id))
                {
                    continue;
                }

                if (!el.Interfaces.Exists(i => Net.PortsOverlap(r.Ports, i.Ports)))
                {
                    sink.Warn("undeclared-port", $"firewall rule {r.Id} opens {r.Protocol}/{Net.FormatPorts(r.Ports)} on {el.Id}, which declares no interface on that port", [r.Id, el.Id], r.Span);
                }
            }
        }

        // public interfaces nobody can reach
        foreach (var el in landscape.Elements)
        {
            foreach (var iface in el.Interfaces.Where(i => i.Exposure == "public"))
            {
                var reachable = reachability.Exists(x => x.InterfaceId == $"{el.Id}:{iface.Id}" && x.FromUntrusted) || ix.TrustOf(el) == "untrusted";
                if (!reachable)
                {
                    sink.Add(Sev.Info, "public-not-reachable", $"{el.Id}:{iface.Id} is declared public but no firewall rule opens it to an untrusted zone", [el.Id], el.Span);
                }

                var t = ix.TrustOf(el);
                if (t is not null && LandscapeIndex.Rank(t) >= LandscapeIndex.TrustRank["high"])
                {
                    sink.Warn("public-in-trusted-zone", $"{el.Id}:{iface.Id} is public but runs in {t}-trust zone {el.Zone}", [el.Id], el.Span);
                }
            }
        }

        // 4. Policies
        foreach (var p in landscape.Policies)
        {
            var about = p.Description is null ? "" : $" ({p.Description})";
            if (p.Deny is { } d)
            {
                foreach (var c in connections)
                {
                    if (ix.MatchesAny(d.From, ix.El[c.From]) && ix.MatchesAny(d.To, ix.El[c.To]) && Net.PortsOverlap(d.Ports, c.Ports))
                    {
                        sink.Add(p.Severity, "policy-violation", $"connection {c.From} → {c.To} violates policy {p.Id}{about}", [c.Id, c.From, c.To, p.Id], c.Span);
                    }
                }

                var polSrc = ix.ElementsMatching(d.From).Select(e => e.Id).ToHashSet(StringComparer.Ordinal);
                var polDst = ix.ElementsMatching(d.To).Select(e => e.Id).ToHashSet(StringComparer.Ordinal);
                foreach (var r in firewall)
                {
                    if (r.Action != "allow" || !Net.PortsOverlap(d.Ports, r.Ports))
                    {
                        continue;
                    }

                    var srcHit = r.From.Exists(ep => d.From.Contains(ep) || d.From.Contains("any")) || ix.ElementsMatching(r.From).Exists(e => polSrc.Contains(e.Id));
                    var dstHit = r.To.Exists(ep => d.To.Contains(ep) || d.To.Contains("any")) || ix.ElementsMatching(r.To).Exists(e => polDst.Contains(e.Id));
                    if (srcHit && dstHit)
                    {
                        sink.Add(p.Severity, "policy-violation", $"firewall rule {r.Id} violates policy {p.Id}{about}", [r.Id, p.Id], r.Span);
                    }
                }
            }

            if (p.RequireEncryption is { } q)
            {
                foreach (var c in connections)
                {
                    if (c.Encrypted != true && ix.MatchesAny(q.From, ix.El[c.From]) && ix.MatchesAny(q.To, ix.El[c.To]))
                    {
                        sink.Add(p.Severity, "policy-violation", $"connection {c.From} → {c.To} must be encrypted (policy {p.Id})", [c.Id, c.From, c.To, p.Id], c.Span);
                    }
                }
            }
        }

        // 5. Access, protection needs (CIA), risk rating and the risk register
        AccessRules.Check(landscape, ix, Filtered, sink);
        RiskRules.CiaChecks(landscape, ix, connectionFiltered, sink);
        var now = options?.Now ?? DateOnly.FromDateTime(DateTime.UtcNow);
        VendorRules.Check(landscape, now, sink);
        var findings = sink.Items;
        foreach (var f in findings)
        {
            f.Key = KeyOf(f);
            f.Rating = RiskRules.Rate(f, landscape, ix, exposed);
        }

        RiskRules.ApplyRisks(landscape, findings, ix, now, sink);
        foreach (var f in findings)
        {
            f.Key ??= KeyOf(f);
        }

        var sorted = findings
            .OrderBy(f => f.Accepted == true ? 1 : 0)
            .ThenBy(f => Sev.Order(f.Severity))
            .ThenByDescending(f => RiskRules.LevelRank(f.Rating?.Level ?? "low"))
            .ThenBy(f => f.Code, StringComparer.Ordinal)
            .ToList();
        return new AnalysisResult
        {
            Landscape = landscape,
            Findings = sorted,
            ConnectionRules = connectionRules,
            ConnectionFiltered = connectionFiltered,
            RuleUsage = ruleUsage,
            Exposed = exposed,
            Reachability = reachability,
            AsOf = now.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
        };
    }

    private static string KeyOf(Finding f) => $"{f.Code}:{string.Join(',', f.Refs)}";
}
