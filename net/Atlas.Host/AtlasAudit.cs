using Tarol.Audit;

namespace Atlas.Hosting;

/// <summary>
/// What the change log (<c>/api/history</c>) covers: every aggregate of the model, field by field, but the two the model only
/// keeps as empty shells for their stored events (Issue and Person, D-24). Tarol-Net has no "every aggregate of the module",
/// so the list is written here and <c>AuditTests</c> fails when an aggregate is missing (upstream suggestion 57).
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
        // version 2: the log is rebuilt from the feed once, so the stored events of the aggregates added in D-37 are in it
        // too (reads and denials are kept)
        audit.Version = 2;
        // organisation, business domain and context (steps 1 … 5′)
        audit.Add<Organisation>().Add<Site>().Add<Team>().Add<BusinessDomain>().Add<BusinessArea>().Add<BusinessProcess>()
            .Add<InterestedParty>().Add<Requirement>().Add<Scope>().Add<Regime>().Add<Clause>()
            // leadership and steering (D-13, D-18)
            .Add<Policy>().Add<ManagementRole>().Add<Objective>().Add<ManagementReview>().Add<Communication>()
            // the catalogues and the assets (D-20 … D-28)
            .Add<SiteCategory>().Add<SpaceType>().Add<Space>().Add<Need>().Add<SpaceTypeNeed>()
            .Add<SystemType>().Add<TechnicalSystem>().Add<SystemNeed>()
            .Add<DataCategory>().Add<Device>().Add<Application>().Add<DataStore>().Add<Interface>()
            .Add<OperatingSystem>().Add<Host>();
    }
}
