using Tarol.Audit;

namespace Atlas.Hosting;

/// <summary>
/// What the change log (<c>/api/history</c>) covers: every aggregate of the model, field by field, but the two the model only
/// keeps as empty shells for their stored events (Issue and Person, D-24). The aggregates come from the generated module
/// (Tarol's <c>AuditRegistry.AddModule</c>, upstream suggestion 57), so one added to the model is in the log from its first
/// build; <c>AuditTests</c> compares the registry with the event codec's stream types.
/// </summary>
public static class AtlasAudit
{
    /// <summary>The aggregates the shells stand for, left out of the log: their events carry no fields.</summary>
    public static readonly IReadOnlySet<string> Removed = new HashSet<string>(StringComparer.Ordinal) { Issue.StreamType, Person.StreamType };

    /// <summary>Registers every aggregate of the model but <see cref="Removed"/>.</summary>
    /// <param name="audit">The host's audit registry.</param>
    public static void Aggregates(AuditRegistry audit)
    {
        ArgumentNullException.ThrowIfNull(audit);
        // version 2: the log was rebuilt from the feed once, so the stored events of the aggregates added in D-37 are in it
        // too (reads and denials are kept); the set of aggregates is the same since
        // version 3: since Tarol 0.8.0-beta.16 an entry names the item it is about (a scope's interface, exclusion), and a
        // value is compared with that item's own, no longer with the item before it; stored entries are rebuilt so too
        audit.Version = 3;
        audit.AddModule(GeneratedModule.Module).Remove<Issue>().Remove<Person>();
    }
}
