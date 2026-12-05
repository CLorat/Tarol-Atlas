using System.Globalization;
using System.Text.RegularExpressions;
using Tarol.Atlas.Analysis.Model;

namespace Tarol.Atlas.Analysis;

/// <summary>
/// Protection needs (CIA), BSI-style maximum principle: process → systems it uses → components of those systems → servers
/// they run on. Lowering a value needs a written reason (cia.ts).
/// </summary>
public static partial class CiaRules
{
    public static readonly IReadOnlyList<string> Levels = ["normal", "high", "very-high"];
    public static readonly IReadOnlyList<char> Dims = ['c', 'i', 'a'];

    public static string DimLabel(char d) => d switch { 'c' => "Confidentiality", 'i' => "Integrity", _ => "Availability" };

    public static int Rank(string? level) => level is null ? -1 : Levels.IndexOf(level);

    private static int IndexOf(this IReadOnlyList<string> list, string value)
    {
        for (var i = 0; i < list.Count; i++)
        {
            if (list[i] == value)
            {
                return i;
            }
        }

        return -1;
    }

    /// <summary>"very-high" → "very high".</summary>
    public static string Label(string level) => level.Replace('-', ' ');

    [GeneratedRegex(@"^\s*(\d+(?:\.\d+)?)\s*(m|min|h|d|w)\s*$", RegexOptions.IgnoreCase)]
    private static partial Regex DurationRe();

    /// <summary>"15m", "4h", "1d", "2w" in minutes.</summary>
    public static double? DurationMinutes(string? s)
    {
        var m = s is null ? null : DurationRe().Match(s);
        if (m is null || !m.Success)
        {
            return null;
        }

        var f = m.Groups[2].Value.ToUpperInvariant() switch { "M" or "MIN" => 1, "H" => 60, "D" => 1440, _ => 10080 };
        return double.Parse(m.Groups[1].Value, CultureInfo.InvariantCulture) * f;
    }

    private static void Raise(Cia into, Func<char, string?> from, Func<char, List<string>> why)
    {
        foreach (var d in Dims)
        {
            var v = from(d);
            if (v is not null && Rank(v) > Rank(into[d]))
            {
                into[d] = v;
                into.Why[d] = why(d);
            }
        }
    }

    private static void Override(Cia cia, CiaSpec? spec, string? reason, string reference, Action<string> warn)
    {
        if (spec is null)
        {
            return;
        }

        foreach (var d in Dims)
        {
            var v = spec[d];
            if (v is null || v == cia[d])
            {
                continue;
            }

            if (Rank(v) > Rank(cia[d]))
            {
                cia[d] = v;
                cia.Why[d] = [reference];
            }
            else if (!string.IsNullOrEmpty(reason))
            {
                cia.Why[d] = [$"{reference} (lowered from {cia[d]}: {reason})"];
                cia[d] = v;
            }
            else
            {
                warn($"{reference} lowers {DimLabel(d).ToLowerInvariant()} from {cia[d]} to {v} without \"ciaReason\" – the inherited value is kept");
            }
        }
    }

    /// <summary>Fills in system and element CIA. Called by the resolver.</summary>
    internal static void Compute(Landscape l, FindingSink findings)
    {
        var sysById = l.Systems.ToDictionary(s => s.Id);
        foreach (var s in l.Systems)
        {
            s.Cia = new Cia();
            s.Processes = [];
        }

        foreach (var p in l.Processes)
        {
            foreach (var sid in p.Systems)
            {
                if (!sysById.TryGetValue(sid, out var s))
                {
                    continue;
                }

                s.Processes.Add(p.Id);
                Raise(s.Cia, d => p.Cia[d], _ => [$"process:{p.Id}"]);
                var rto = DurationMinutes(p.Rto);
                if (rto is not null && (DurationMinutes(s.Rto) is not { } cur || rto < cur))
                {
                    s.Rto = p.Rto;
                }

                var rpo = DurationMinutes(p.Rpo);
                if (rpo is not null && (DurationMinutes(s.Rpo) is not { } cur2 || rpo < cur2))
                {
                    s.Rpo = p.Rpo;
                }
            }
        }

        foreach (var s in l.Systems)
        {
            Override(s.Cia, s.CiaOverride, s.CiaReason, $"system:{s.Id}", m => findings.Add(Sev.Warning, "cia-lowered", m, [], s.Span));
        }

        var direct = new Dictionary<string, Cia>();
        foreach (var e in l.Elements)
        {
            if (e.Systems.Count == 0 && e.CiaOverride is null)
            {
                continue;
            }

            var cia = new Cia();
            foreach (var sid in e.Systems)
            {
                if (sysById.TryGetValue(sid, out var s))
                {
                    Raise(cia, d => s.Cia[d], d => [.. s.Cia.Why[d], $"system:{s.Id}"]);
                }
            }

            direct[e.Id] = cia;
        }

        var children = new Dictionary<string, List<Element>>();
        foreach (var e in l.Elements)
        {
            if (e.Parent is not null)
            {
                (children.TryGetValue(e.Parent, out var list) ? list : children[e.Parent] = []).Add(e);
            }
        }

        var done = new Dictionary<string, Cia?>();

        Cia? Effective(Element e, int depth)
        {
            if (done.TryGetValue(e.Id, out var known))
            {
                return known;
            }

            done[e.Id] = null; // cycle guard
            var cia = direct.TryGetValue(e.Id, out var d0) ? d0.Clone() : null;
            foreach (var ch in children.GetValueOrDefault(e.Id) ?? [])
            {
                var c = depth < 64 ? Effective(ch, depth + 1) : null;
                if (c is null)
                {
                    continue;
                }

                cia ??= new Cia();
                Raise(cia, d => c[d], d => [.. c.Why[d], $"runs:{ch.Id}"]);
            }

            if (e.CiaOverride is not null)
            {
                cia ??= new Cia();
                Override(cia, e.CiaOverride, e.CiaReason, $"element:{e.Id}", m => findings.Add(Sev.Warning, "cia-lowered", m, [e.Id], e.Span));
            }

            done[e.Id] = cia;
            return cia;
        }

        foreach (var e in l.Elements)
        {
            e.Cia = Effective(e, 0);
        }
    }

    /// <summary>CIA an element needs because of its own systems or override, not what is hosted on it.</summary>
    public static Cia? Own(Element e)
    {
        if (e.Cia is null || (e.Systems.Count == 0 && e.CiaOverride is null))
        {
            return null;
        }

        var result = new Cia();
        foreach (var d in Dims)
        {
            if (!e.Cia.Why[d].Exists(w => w.StartsWith("runs:", StringComparison.Ordinal)))
            {
                result[d] = e.Cia[d];
                result.Why[d] = e.Cia.Why[d];
            }
        }

        return result;
    }
}
