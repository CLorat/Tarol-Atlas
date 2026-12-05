using System.Globalization;
using Tarol.Atlas.Analysis.Model;

namespace Tarol.Atlas.Analysis;

/// <summary>
/// The checks on vendors (Atlas only, not in the prototype): contracts that end or must be cancelled soon, and vendors that
/// handle confidential data without a data processing agreement.
/// </summary>
internal static class VendorRules
{
    /// <summary>How far ahead a contract's notice date or end is reported.</summary>
    public const int NoticeDays = 90;

    private static readonly string[] DataRoles = ["saas-provider", "hosting", "support", "contractor"];

    public static void Check(Landscape l, DateOnly now, FindingSink sink)
    {
        var elements = l.Elements.ToDictionary(e => e.Id, StringComparer.Ordinal);
        var systems = l.Systems.ToDictionary(s => s.Id, StringComparer.Ordinal);
        foreach (var v in l.Vendors)
        {
            Contract(v, now, sink);

            // makers and suppliers do not see the data; providers, hosters, support and contractors do
            if (v.Dpa == true || (v.Roles.Count > 0 && !v.Roles.Exists(DataRoles.Contains)))
            {
                continue;
            }

            // confidential data: the vendor's own elements and the members of its systems, confidentiality high or more
            // the vendor first: one key per vendor, and a risk can cover it with `refs <vendor>`
            var refs = new[] { v.Id }.Concat(v.Elements.Where(id => Confidential(elements[id].Cia))
                .Concat(v.Systems.Where(id => Confidential(systems[id].Cia)).SelectMany(id => systems[id].Members))
                .Distinct(StringComparer.Ordinal)).ToList();
            var what = v.Systems.Where(id => Confidential(systems[id].Cia))
                .Select(id => $"system {id}")
                .Concat(v.Elements.Where(id => Confidential(elements[id].Cia)).Select(id => $"element {id}"))
                .ToList();
            if (what.Count > 0)
            {
                sink.Warn("vendor-without-dpa", $"vendor {v.Id} handles confidential data ({string.Join(", ", what)}) but has no data processing agreement (dpa)", refs, v.Span);
            }
        }
    }

    private static bool Confidential(Cia? cia) => CiaRules.Rank(cia?.C) >= CiaRules.Rank("high");

    private static void Contract(Vendor v, DateOnly now, FindingSink sink)
    {
        if (v.Contract is not { Ends: { } ends } c)
        {
            return;
        }

        var end = DateOnly.ParseExact(ends, "yyyy-MM-dd", CultureInfo.InvariantCulture);
        var name = c.Id is null ? "the contract" : $"contract {c.Id}";
        if (end < now)
        {
            sink.Warn("contract-expired", $"vendor {v.Id}: {name} ended on {ends}", [v.Id], v.Span);
            return;
        }

        var by = c.NoticeBy is null ? end : DateOnly.ParseExact(c.NoticeBy, "yyyy-MM-dd", CultureInfo.InvariantCulture);
        var days = by.DayNumber - now.DayNumber;
        if (days is >= 0 and <= NoticeDays)
        {
            var when = days == 0 ? "today" : days == 1 ? "tomorrow" : $"in {days} days";
            sink.Warn("contract-notice", c.NoticeBy is null
                ? $"vendor {v.Id}: {name} ends on {ends} ({when})"
                : $"vendor {v.Id}: notice for {name} must be given by {c.NoticeBy} ({when}); it ends on {ends}", [v.Id], v.Span);
        }
    }
}
