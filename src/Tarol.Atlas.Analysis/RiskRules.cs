using Tarol.Atlas.Analysis.Model;

namespace Tarol.Atlas.Analysis;

/// <summary>Checks driven by protection needs, the risk rating and the risk register (risk.ts).</summary>
public static class RiskRules
{
    public static readonly IReadOnlyList<string> Levels = ["low", "medium", "high", "critical"];

    public static int LevelRank(string level) => level switch { "low" => 0, "medium" => 1, "high" => 2, "critical" => 3, _ => -1 };

    /// <summary>Kinds that are deployed software or data stores, where redundancy matters.</summary>
    private static readonly HashSet<string> ComponentKinds = new(StringComparer.Ordinal)
    {
        "service", "webapp", "function", "database", "queue", "cache", "storage", "fileshare", "loadbalancer", "gateway", "proxy", "directory", "mail",
    };

    /// <summary>Model-integrity and bookkeeping findings are not risks.</summary>
    public static readonly IReadOnlySet<string> NotRated = new HashSet<string>(StringComparer.Ordinal)
    {
        "unknown-ref", "duplicate-id", "invalid-id", "invalid-value", "invalid-port", "invalid-cidr", "invalid-ip", "invalid-file", "invalid-rule",
        "ambiguous-interface", "cycle", "no-zone", "unknown-kind", "missing-icon", "empty-system", "cia-lowered", "cia-missing",
        "system-without-process", "process-without-systems", "redundancy-unknown", "role-without-device", "shared-device-without-role", "vpn-crypto-unknown",
        "inventory-missing", "inventory-ip-mismatch", "inventory-inactive", "inventory-stale", "inventory-unmodelled", "profile-count",
        "monitoring-unmodelled", "status-stale", "saas-without-vendor", "contract-expired", "contract-notice", "location-level",
        "location-on-logical",

        // the language's own codes (Atlas): problems in the files, not in the landscape
        "syntax-error", "yaml-syntax", "unknown-property", "duplicate-property", "invalid-aspect",
    };

    private static readonly HashSet<string> Availability = new(StringComparer.Ordinal)
    {
        "connection-not-allowed", "connection-denied", "cia-spof", "shadowed-rule", "vpn-not-covered", "target-down", "alert-firing", "monitoring-missing",
    };

    private static readonly HashSet<string> ConfIntegrity = new(StringComparer.Ordinal)
    {
        "unencrypted-crossing", "encryption-unknown", "cia-encryption-unknown", "cia-plaintext", "cia-zone", "cia-no-auth", "no-auth",
        "over-exposed", "exposure-violation", "any-any-rule", "any-port-rule", "overbroad-rule", "overbroad-ports", "broad-source",
        "undeclared-port", "unused-rule", "public-in-trusted-zone", "policy-violation", "vendor-without-dpa",
        "role-overreach", "privileged-target-reachable", "privileged-shared-device", "device-baseline", "unmanaged-device",
        "vpn-weak-crypto", "vpn-no-mfa", "vpn-pool-overlap", "vpn-selector-broad", "vpn-selector-unused",
    };

    private static (string Level, char? Dim) Strongest(Element? e, char[] dims)
    {
        var own = e is null ? null : CiaRules.Own(e);
        (string Level, char? Dim) best = ("normal", null);
        if (own is not null)
        {
            foreach (var d in dims)
            {
                if (CiaRules.Rank(own[d]) > CiaRules.Rank(best.Level))
                {
                    best = (own[d], d);
                }
            }
        }

        return best;
    }

    /// <summary>Where a value comes from, readable: "process outbound-shipping → system wms-new".</summary>
    public static string Origin(List<string> why) => string.Join(" → ", why.Select(w =>
    {
        var i = w.IndexOf(':', StringComparison.Ordinal);
        return i < 0 ? w : w[..i] + " " + w[(i + 1)..];
    }));

    internal static void CiaChecks(Landscape l, LandscapeIndex ix, Dictionary<string, bool> filtered, FindingSink sink)
    {
        foreach (var c in l.Connections)
        {
            if (c.Type is "monitoring" or "dns")
            {
                continue;
            }

            var src = ix.El.GetValueOrDefault(c.From);
            var dst = ix.El.GetValueOrDefault(c.To);
            var a = Strongest(src, ['c', 'i']);
            var b = Strongest(dst, ['c', 'i']);
            var ci = CiaRules.Rank(b.Level) > CiaRules.Rank(a.Level) ? b : a;
            if (CiaRules.Rank(ci.Level) < CiaRules.Rank("high") || ci.Dim is not { } dim)
            {
                continue;
            }

            var label = $"{c.From} → {c.To}{(c.ToInterface is null ? "" : ":" + c.ToInterface)}";
            var need = $"{CiaRules.DimLabel(dim).ToLowerInvariant()} {CiaRules.Label(ci.Level)}";
            if (filtered[c.Id] && c.Encrypted is null)
            {
                sink.Warn("cia-encryption-unknown", $"{label} crosses a zone boundary without declaring encryption, but needs {need}", [c.Id, c.From, c.To], c.Span);
            }
            else if (!filtered[c.Id] && c.Encrypted == false && ci.Level == "very-high")
            {
                sink.Warn("cia-plaintext", $"{label} is unencrypted inside {src?.Zone} but needs {need}", [c.Id, c.From, c.To], c.Span);
            }

            // integrity: who calls must be known
            var iface = c.ToInterface is null ? null : dst?.Interfaces.Find(i => i.Id == c.ToInterface);
            var di = Strongest(dst, ['i']);
            if (filtered[c.Id] && string.IsNullOrEmpty(c.Auth) && CiaRules.Rank(di.Level) >= CiaRules.Rank("high") && iface?.Exposure != "public"
                && c.Type is not "backup" and not "replication" && c.Aspect is null)
            {
                sink.Add(Sev.Info, "cia-no-auth", $"{label} declares no authentication, but {c.To} needs integrity {CiaRules.Label(di.Level)}", [c.Id, c.From, c.To], c.Span);
            }
        }

        var unknownRedundancy = new List<(string System, List<string> Ids)>();
        foreach (var e in l.Elements)
        {
            var own = CiaRules.Own(e);
            if (own is null)
            {
                continue;
            }

            var trust = ix.TrustOf(e);
            // a SaaS runs in the internet by nature: what protects its data is the vendor's agreement (vendor-without-dpa)
            if (CiaRules.Rank(own.C) >= CiaRules.Rank("high") && trust is "low" or "untrusted" or "partner" && e.Kind != "saas")
            {
                sink.Warn("cia-zone", $"{e.Id} needs confidentiality {CiaRules.Label(own.C)} ({Origin(own.Why.C)}) but runs in {trust}-trust zone {e.Zone}", [e.Id], e.Span);
            }

            if (own.A == "very-high" && ComponentKinds.Contains(e.Kind))
            {
                if (e.Redundancy == "none")
                {
                    sink.Warn("cia-spof", $"{e.Id} needs availability very high ({Origin(own.Why.A)}) but has no redundancy – single point of failure", [e.Id], e.Span);
                }
                else if (e.Redundancy is null)
                {
                    var sys = own.Why.A.Find(w => w.StartsWith("system:", StringComparison.Ordinal))?[7..] ?? "";
                    var entry = unknownRedundancy.FindIndex(x => x.System == sys);
                    if (entry < 0)
                    {
                        unknownRedundancy.Add((sys, [e.Id]));
                    }
                    else
                    {
                        unknownRedundancy[entry].Ids.Add(e.Id);
                    }
                }
            }
        }

        foreach (var (sys, ids) in unknownRedundancy)
        {
            sink.Add(Sev.Info, "redundancy-unknown", $"system {sys} needs availability very high – declare \"redundancy\" for {string.Join(", ", ids)}", ids, ix.El.GetValueOrDefault(ids[0])?.Span);
        }
    }

    private static string ScoreLevel(int score) => score >= 9 ? "critical" : score >= 6 ? "high" : score >= 3 ? "medium" : "low";

    internal static Rating? Rate(Finding f, Landscape l, LandscapeIndex ix, Dictionary<string, Exposure> exposed)
    {
        if (NotRated.Contains(f.Code) || f.Code.StartsWith("risk-", StringComparison.Ordinal))
        {
            return null;
        }

        char[] dims = Availability.Contains(f.Code) ? ['a'] : ConfIntegrity.Contains(f.Code) ? ['c', 'i'] : ['c', 'i', 'a'];

        // elements the finding is about (connections → both ends, rules → what they open)
        var els = new List<string>();
        void AddEl(string id)
        {
            if (!els.Contains(id))
            {
                els.Add(id);
            }
        }

        foreach (var r in f.Refs)
        {
            if (ix.El.ContainsKey(r))
            {
                AddEl(r);
            }

            if (l.Connections.Find(x => x.Id == r) is { } c)
            {
                AddEl(c.From);
                AddEl(c.To);
            }

            if (l.Firewall.Find(x => x.Id == r) is { } rule)
            {
                ix.ElementsMatching(rule.To).ForEach(e => AddEl(e.Id));
            }
        }

        var impact = "normal";
        foreach (var id in els)
        {
            var el = ix.El.GetValueOrDefault(id);

            // a device is as sensitive as the most sensitive thing its users can reach
            var level = el?.Profile is { } pid ? l.Profiles.Find(p => p.Id == pid)?.Level : null;
            var cia = el?.Cia ?? (level is not null ? new Cia { C = level, I = level, A = "normal" } : null);
            if (cia is null)
            {
                continue;
            }

            foreach (var d in dims)
            {
                if (CiaRules.Rank(cia[d]) > CiaRules.Rank(impact))
                {
                    impact = cia[d];
                }
            }
        }

        // findings about a whole system
        foreach (var r in f.Refs)
        {
            var s = ix.El.ContainsKey(r) ? null : l.Systems.Find(x => x.Id == r);
            if (s is null)
            {
                continue;
            }

            foreach (var d in dims)
            {
                if (CiaRules.Rank(s.Cia[d]) > CiaRules.Rank(impact))
                {
                    impact = s.Cia[d];
                }
            }
        }

        var likelihood = f.Severity == Sev.Error ? 3 : f.Severity == Sev.Warning ? 2 : 1;
        if (els.Exists(exposed.ContainsKey))
        {
            likelihood = Math.Min(3, likelihood + 1);
        }

        return new Rating(ScoreLevel(likelihood * (CiaRules.Rank(impact) + 1)), impact, [.. dims.Select(d => d.ToString())]);
    }

    private static bool MatchesRisk(RiskMatch m, Finding f)
    {
        var codes = m.Code ?? [];
        if (codes.Count > 0 && !codes.Contains(f.Code))
        {
            return false;
        }

        var refs = new List<string>(m.Refs ?? []);
        if (!string.IsNullOrEmpty(m.From))
        {
            refs.Add(m.From);
        }

        if (!string.IsNullOrEmpty(m.To))
        {
            refs.Add(m.To);
        }

        if (!refs.TrueForAll(f.Refs.Contains))
        {
            return false;
        }

        if (!string.IsNullOrEmpty(m.Message) && !f.Message.Contains(m.Message, StringComparison.Ordinal))
        {
            return false;
        }

        return codes.Count > 0 || refs.Count > 0 || !string.IsNullOrEmpty(m.Message);
    }

    internal static void ApplyRisks(Landscape l, List<Finding> findings, LandscapeIndex ix, DateOnly now, FindingSink sink)
    {
        foreach (var r in l.Risks)
        {
            r.Findings = [];
            r.Accepted = false;
            r.Expired = false;
            r.DaysLeft = r.Until is not null && DateOnly.TryParseExact(r.Until, "yyyy-MM-dd", out var until) ? until.DayNumber - now.DayNumber : null;
            var reference = $"risk:{r.Id}";
            if (r.Status != "accepted")
            {
                continue;
            }

            var missing = new[] { ("owner", r.Owner), ("until", r.Until), ("reason", r.Reason) }.Where(x => string.IsNullOrEmpty(x.Item2)).Select(x => x.Item1).ToList();
            if (missing.Count > 0)
            {
                sink.Error("risk-incomplete", $"risk {r.Id} is accepted without {string.Join(", ", missing)} – the acceptance is not valid", [reference], r.Span);
            }
            else if (r.DaysLeft is null or < 0)
            {
                // an unreadable date never counts as valid (the prototype compared with NaN, which is never < 0, and accepted it)
                r.Expired = true;
                sink.Error("risk-expired", $"acceptance of risk {r.Id} \"{r.Title}\" expired on {r.Until} – decide again or fix it", [reference, .. r.Elements], r.Span);
            }
            else
            {
                r.Accepted = true;
                if (r.DaysLeft <= 30)
                {
                    sink.Warn("risk-expiring", $"acceptance of risk {r.Id} \"{r.Title}\" expires in {r.DaysLeft} day(s) ({r.Until})", [reference, .. r.Elements], r.Span);
                }
            }
        }

        foreach (var f in findings)
        {
            if (f.Code.StartsWith("risk-", StringComparison.Ordinal))
            {
                continue;
            }

            // prefer a valid acceptance if several risks cover the same finding
            var covering = l.Risks.FindAll(r => r.Status != "closed" && r.Covers.Exists(m => MatchesRisk(m, f)));
            var risk = covering.Find(x => x.Accepted) ?? (covering.Count > 0 ? covering[0] : null);
            if (risk is null)
            {
                continue;
            }

            f.Risk = risk.Id;
            f.Accepted = risk.Accepted;
            risk.Findings.Add(f.Key!);
        }

        foreach (var r in l.Risks)
        {
            var reference = $"risk:{r.Id}";
            var covered = findings.FindAll(f => f.Risk == r.Id);
            if (!r.ManualLevel)
            {
                if (covered.Count > 0)
                {
                    r.Level = covered.Select(f => f.Rating?.Level ?? "low").MaxBy(LevelRank)!;
                }
                else if (r.Covers.Count == 0)
                {
                    // a manual risk without a level: derived from what it affects
                    var cias = r.Elements.Select(id => ix.El.GetValueOrDefault(id)?.Cia).Concat(r.Systems.Select(id => l.Systems.Find(x => x.Id == id)?.Cia));
                    var top = cias.SelectMany(c => c is null ? [] : new[] { CiaRules.Rank(c.C), CiaRules.Rank(c.I), CiaRules.Rank(c.A) }).DefaultIfEmpty(-1).Max();
                    r.Level = top >= 0 ? Levels[top] : "medium";
                }
            }

            if (r.Covers.Count > 0 && covered.Count == 0 && r.Status != "closed")
            {
                sink.Warn("risk-stale", $"risk {r.Id} \"{r.Title}\" covers no current finding – close it if it is fixed, or correct \"covers\"", [reference], r.Span);
            }

            if (r.Status == "closed" && r.Covers.Count > 0 && findings.Exists(f => r.Covers.Exists(m => MatchesRisk(m, f)) && !f.Code.StartsWith("risk-", StringComparison.Ordinal)))
            {
                sink.Warn("risk-reopened", $"risk {r.Id} \"{r.Title}\" is closed but its finding still exists", [reference], r.Span);
            }

            if (r.Covers.Count == 0 && r.Status is "open" or "mitigating")
            {
                sink.Add(r.Level == "critical" ? Sev.Error : Sev.Warning, "risk-open", $"risk {r.Id} \"{r.Title}\" is {r.Status} ({r.Level}) and not accepted", [reference, .. r.Elements], r.Span);
                var f = findings[^1];
                f.Rating = new Rating(r.Level, "normal", ["c", "i", "a"]);
                f.Risk = r.Id;
            }
        }
    }
}
