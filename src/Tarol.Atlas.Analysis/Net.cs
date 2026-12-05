using System.Globalization;
using System.Text.RegularExpressions;
using Tarol.Atlas.Analysis.Model;

namespace Tarol.Atlas.Analysis;

/// <summary>Ports and IPv4 CIDRs (IPv6 is accepted but only compared literally), as in the prototype's net.ts.</summary>
public static partial class Net
{
    [GeneratedRegex(@"^(\d+)\s*-\s*(\d+)$")]
    private static partial Regex RangeRe();

    [GeneratedRegex(@"^\d+$")]
    private static partial Regex NumberRe();

    [GeneratedRegex(@"^\d{1,3}(\.\d{1,3}){3}(/\d{1,2})?$")]
    private static partial Regex Ipv4Re();

    [GeneratedRegex(@"^[0-9a-fA-F:]+(/\d{1,3})?$")]
    private static partial Regex Ipv6Re();

    /// <summary>Parses ports: <c>443</c>, <c>8000-8100</c>, <c>80,443</c>; nothing, <c>any</c> or <c>*</c> is any port.</summary>
    /// <exception cref="FormatException">An invalid port or range.</exception>
    public static List<PortRange> ParsePorts(IReadOnlyList<string>? spec)
    {
        var result = new List<PortRange>();
        if (spec is null || (spec.Count == 1 && spec[0] is "any" or "*"))
        {
            return result;
        }

        foreach (var item in spec)
        {
            foreach (var part in item.Trim().Split(','))
            {
                var p = part.Trim();
                if (p.Length == 0)
                {
                    continue;
                }

                var m = RangeRe().Match(p);
                if (m.Success)
                {
                    var a = Number(m.Groups[1].Value);
                    var b = Number(m.Groups[2].Value);
                    if (a > b || b > 65535)
                    {
                        throw new FormatException($"invalid port range \"{p}\"");
                    }

                    result.Add(new PortRange((int)a, (int)b));
                }
                else if (NumberRe().IsMatch(p))
                {
                    var n = Number(p);
                    if (n > 65535)
                    {
                        throw new FormatException($"invalid port \"{p}\"");
                    }

                    result.Add(new PortRange((int)n, (int)n));
                }
                else
                {
                    throw new FormatException($"invalid port \"{p}\"");
                }
            }
        }

        return result;

        static long Number(string s) => long.TryParse(s, NumberStyles.None, CultureInfo.InvariantCulture, out var n) ? n : long.MaxValue;
    }

    /// <summary>Does a rule's port list cover every wanted port? Empty = any port.</summary>
    public static bool PortsCover(List<PortRange> rule, List<PortRange> wanted) =>
        rule.Count == 0 || (wanted.Count > 0 && wanted.TrueForAll(w => rule.Exists(r => r.From <= w.From && r.To >= w.To)));

    public static bool PortsOverlap(List<PortRange> a, List<PortRange> b) =>
        a.Count == 0 || b.Count == 0 || a.Exists(x => b.Exists(y => x.From <= y.To && y.From <= x.To));

    public static int PortCount(List<PortRange> r) => r.Count == 0 ? 65536 : r.Sum(p => p.To - p.From + 1);

    public static string FormatPorts(List<PortRange> r) =>
        r.Count == 0 ? "any" : string.Join(',', r.Select(p => p.From == p.To ? p.From.ToString(CultureInfo.InvariantCulture) : $"{p.From}-{p.To}"));

    public static bool IsCidrLike(string s) => Ipv4Re().IsMatch(s) || (s.Contains(':', StringComparison.Ordinal) && Ipv6Re().IsMatch(s));

    /// <summary>A parsed CIDR (IPv4 numerically; IPv6 as text).</summary>
    public readonly record struct Cidr(uint Base, int Bits, string? V6);

    /// <exception cref="FormatException">Not an IPv4 address or CIDR.</exception>
    public static Cidr ParseCidr(string s)
    {
        if (s.Contains(':', StringComparison.Ordinal))
        {
            return new Cidr(0, 0, s.ToLowerInvariant());
        }

        var slash = s.Split('/');
        var parts = slash[0].Split('.');
        var octets = new uint[parts.Length];
        for (var i = 0; i < parts.Length; i++)
        {
            if (!uint.TryParse(parts[i], NumberStyles.None, CultureInfo.InvariantCulture, out octets[i]) || octets[i] > 255)
            {
                throw new FormatException($"invalid IPv4 address \"{s}\"");
            }
        }

        if (parts.Length != 4 || slash.Length > 2)
        {
            throw new FormatException($"invalid IPv4 address \"{s}\"");
        }

        var bits = 32;
        if (slash.Length == 2 && (!int.TryParse(slash[1], NumberStyles.None, CultureInfo.InvariantCulture, out bits) || bits > 32))
        {
            throw new FormatException($"invalid prefix length in \"{s}\"");
        }

        var raw = (octets[0] << 24) | (octets[1] << 16) | (octets[2] << 8) | octets[3];
        return new Cidr(raw & Mask(bits), bits, null);
    }

    private static uint Mask(int bits) => bits == 0 ? 0 : uint.MaxValue << (32 - bits);

    /// <summary>Is <paramref name="inner"/> fully contained in <paramref name="outer"/>?</summary>
    /// <exception cref="FormatException">One of them is not a CIDR.</exception>
    public static bool CidrContains(string outer, string inner)
    {
        var o = ParseCidr(outer);
        var i = ParseCidr(inner);
        if (o.V6 is not null || i.V6 is not null)
        {
            return o.V6 == i.V6 || o.V6 == "::/0";
        }

        return o.Bits <= i.Bits && (i.Base & Mask(o.Bits)) == o.Base;
    }

    /// <summary><see cref="CidrContains"/>, false for anything that is not a CIDR.</summary>
    public static bool SafeContains(string outer, string inner)
    {
        try
        {
            return CidrContains(outer, inner);
        }
        catch (FormatException)
        {
            return false;
        }
    }
}
