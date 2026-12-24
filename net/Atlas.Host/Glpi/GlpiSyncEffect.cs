using Tarol.Changes;
using Tarol.Kernel;
using Tarol.Messaging;
using Tarol.Options;
using Tarol.Persistence;
using Tarol.Primitives;
using Tarol.Queries;
using Tarol.Results;
using Tarol.StronglyTypedId;

namespace Atlas.Hosting.Glpi;

/// <summary>
/// Runs a requested sync (D-47): Tarol's effect for <see cref="GlpiSyncRun.Requested"/>, called by the reaction worker at
/// least once after the request's commit. Reads Atlas's items (the lists GlpiSites … GlpiProcesses, and the systems' needs),
/// compares them with GLPI through <see cref="GlpiSync"/>, records each item's outcome as the system actor <c>Glpi.Sync</c>, and ends the
/// run with its counts, or as failed when GLPI is not configured or cannot be reached.
/// </summary>
/// <remarks>
/// <para>A second call for the same run (after a crash, or after a lost lease) loads the run first and does nothing once it
/// is over (D-131): GLPI is not asked again. While the run is still requested the sync starts again from the first item,
/// which is safe because it is idempotent by the Atlas key.</para>
/// <para>The reaction worker keeps the row's lease while the effect runs and cancels <c>cancellationToken</c> when the lease
/// is lost (Tarol 0.8.0-beta.2): the effect then stops with <see cref="OperationCanceledException"/> and records nothing
/// more, neither an item's outcome nor the run's end, since another worker may be carrying the run out by then.</para>
/// </remarks>
public sealed class GlpiSyncEffect(
    IAggregateReader aggregates, IReadModels reads, IProjectionPositions positions, ChangePipeline pipeline, IHttpClientFactory http,
    IConfiguration configuration, TimeProvider time, ILogger<GlpiSyncEffect> log) : IEffect<GlpiSyncRun.Requested>
{
    /// <summary>The configuration section with GLPI's address and Atlas's sign-in (<see cref="GlpiOptions"/>).</summary>
    public const string Section = "Atlas:Glpi";

    public async ValueTask<Result> Run(GlpiSyncRun.Requested domainEvent, EffectContext context, CancellationToken cancellationToken)
    {
        var tenant = context.Recorded.Context.Tenant;
        var run = Id<GlpiSyncRun>.From(context.Recorded.StreamId);
        var operation = OperationContext.Start(Actor.System("Glpi.Sync"), tenant, time);
        async ValueTask Record<T>(IChange<T> change, CancellationToken ct) where T : AggregateRoot<T>, IAggregateRoot<T>
        {
            var result = await pipeline.Run(change, operation, cancellationToken: ct);
            if (result.TryGetValue(out Violation? refused))
                log.LogWarning("GLPI sync: {Change} was refused: {Violation}", change.GetType().Name, refused);
        }

        // the run first: one that is over (this is a second call) is left alone, and GLPI is not asked
        if (!(await aggregates.Load(run, operation, cancellationToken)).TryGetValue(out GlpiSyncRun? requested)
            || requested.State != GlpiSyncRunState.Requested)
        {
            log.LogInformation("GLPI sync {Run} is not requested any more; nothing is done", run);
            return Result.Success();
        }
        var options = Options(configuration);
        if (options is null)
        {
            await Record(new FailGlpiSync(run, time.GetUtcNow(), GlpiNote.Create($"GLPI is not configured ({Section}).").GetValueOrThrow()), cancellationToken);
            return Result.Success();
        }
        try
        {
            var (items, links) = await Read(Rows(reads, positions, tenant), cancellationToken);
            // D-77: the impact relations the sync wrote, by item
            var impactsWritten = links.Where(l => l.Impacts.Length > 0)
                .ToDictionary(l => l.Item, l => (IReadOnlyList<string>)l.Impacts, StringComparer.Ordinal);
            await using var glpi = new GlpiClient(http.CreateClient("glpi"), options, time);
            var counts = await new GlpiSync(glpi, time).Run(
                items, domainEvent.DryRun, (change, ct) => Record(change, ct), cancellationToken,
                (role, count, ct) => Record(new RecordRoleHolders(Id<ManagementRole>.From(role), HolderCount.Create(count).GetValueOrThrow(), time.GetUtcNow()), ct),
                (key, count, ct) => Record(new RecordGlpiTickets(AtlasItem.Create(key).GetValueOrThrow(), TicketCount.Create(count).GetValueOrThrow()), ct),
                (key, change, ct) => change is { } c
                    ? Record(new RecordGlpiChange(AtlasItem.Create(key).GetValueOrThrow(), GlpiId.Create((int)c.Id).GetValueOrThrow(),
                        GlpiChangeStatus.Create(c.Status).GetValueOrThrow(), c.Done), ct)
                    : Record(new EndGlpiChangeWait(AtlasItem.Create(key).GetValueOrThrow()), ct),
                impactsWritten,
                (key, refs, ct) => Record(new RecordGlpiImpacts(AtlasItem.Create(key).GetValueOrThrow(),
                    [.. refs.Select(r => GlpiImpactRef.Create(r).GetValueOrThrow())]), ct));
            await Record(new FinishGlpiSync(run, time.GetUtcNow(), SyncCount.Create(counts.InSync).GetValueOrThrow(), SyncCount.Create(counts.Differs).GetValueOrThrow(),
                SyncCount.Create(counts.Refused).GetValueOrThrow()), cancellationToken);
            log.LogInformation("GLPI sync {Run}: {InSync} in GLPI, {Differs} differ, {Refused} refused (dry run {DryRun})",
                run, counts.InSync, counts.Differs, counts.Refused, domainEvent.DryRun);
        }
        catch (Exception failure) when (failure is HttpRequestException or GlpiException or TaskCanceledException && !cancellationToken.IsCancellationRequested)
        {
            log.LogWarning(failure, "GLPI sync {Run} failed", run);
            var note = failure.Message.Length <= 1900 ? failure.Message : failure.Message[..1900] + "…";
            await Record(new FailGlpiSync(run, time.GetUtcNow(), GlpiNote.Create("GLPI could not be reached: " + note).GetValueOrThrow()), cancellationToken);
        }
        return Result.Success();
    }

    /// <summary>GLPI's address and Atlas's sign-in from <c>Atlas:Glpi</c>, or none when it is not configured.</summary>
    public static GlpiOptions? Options(IConfiguration configuration)
    {
        var section = configuration.GetSection(Section);
        string? Value(string key) => section[key] is { Length: > 0 } value ? value : null;
        return Value("Url") is { } url && Value("ClientId") is { } clientId && Value("ClientSecret") is { } secret
            && Value("Password") is { } password
            ? new GlpiOptions(new Uri(url.EndsWith('/') ? url : url + "/"), clientId, secret, Value("User") ?? "atlas-sync", password)
            : null;
    }


    /// <summary>
    /// The rows of <paramref name="tenant"/>'s lists as they are now: Tarol's <see cref="QueryRows"/>, which reads a list to
    /// its end. It does not wait for the projections, since an effect is not told its event's position (upstream suggestion 95).
    /// </summary>
    public static QueryRows Rows(IReadModels reads, IProjectionPositions positions, Option<Id<ITenant>> tenant) =>
        new(reads, positions, tenant, GlobalPosition.Start, TimeSpan.Zero);

    /// <summary>
    /// What Atlas holds for GLPI (D-47): the items the sync writes, read from the lists GlpiSites … GlpiProcesses and the
    /// systems' needs, and every item's link. Also the current items of the GLPI clean-up (D-94).
    /// </summary>
    public static async Task<(IReadOnlyList<GlpiItem> Items, IReadOnlyList<GlpiLinksRow> Links)> Read(QueryRows rows, CancellationToken cancellationToken)
    {
        ValueTask<List<TRow>> All<TRow>() where TRow : class, IProjection<TRow> => rows.Rows<TRow>(cancellationToken: cancellationToken).ToListAsync(cancellationToken);

        var sites = await All<GlpiSitesRow>();
        var spaces = await All<GlpiSpacesRow>();
        var teams = await All<GlpiTeamsRow>();
        var roles = await All<GlpiRolesRow>();
        var hosts = await All<GlpiHostsRow>();
        var devices = await All<GlpiDevicesRow>();
        var applications = await All<GlpiApplicationsRow>();
        var dataStores = await All<GlpiDataStoresRow>();
        var vendors = await All<GlpiVendorsRow>();
        var vendorKinds = (await All<VendorKindsRow>()).ToDictionary(k => k.Id, k => k.Name);
        var contracts = await All<GlpiContractsRow>();
        var systems = await All<GlpiSystemsRow>();
        var systemTypes = (await All<SystemTypesRow>()).ToDictionary(t => t.Id, t => t.Name);
        var criticality = (await All<TechnicalSystemsRow>())
            .Select(t => (t.Id, Level: GlpiMappings.Criticality(t))).Where(t => t.Level is not null).ToDictionary(t => t.Id, t => t.Level!);
        var processes = await All<GlpiProcessesRow>();
        var areas = (await All<BusinessAreasRow>()).ToDictionary(a => a.Id, a => a.Name);
        var systemNeeds = await All<SystemNeedsRow>();
        var frameworks = (await All<FrameworksRow>()).ToDictionary(f => f.Id, f => f.Name);
        var equipment = await All<GlpiEquipmentRow>();
        var accounts = await All<GlpiAccountsRow>();
        var interfaces = await All<GlpiInterfacesRow>();
        var dataCategories = (await All<DataCategoriesRow>()).ToDictionary(c => c.Id, c => c.Name);
        // D-83: the names of the hosts', equipment's and accounts' types
        var typeNames = (await All<HostTypesRow>()).Select(t => (t.Id, t.Name))
            .Concat((await All<EquipmentTypesRow>()).Select(t => (t.Id, t.Name)))
            .Concat((await All<AccountTypesRow>()).Select(t => (t.Id, t.Name)))
            .ToDictionary(t => t.Id, t => t.Name);
        // D-91: the manufacturers' names
        var makerNames = (await All<MakersRow>()).ToDictionary(m => m.Id, m => m.Name);
        // D-97: the segments with their zones' names and trust, and the network links
        var segments = await All<GlpiSegmentsRow>();
        var zones = (await All<NetworkZonesRow>()).ToDictionary(z => z.Id, GlpiMappings.ZoneName);
        var networkLinks = await All<GlpiNetworkLinksRow>();
        var links = await All<GlpiLinksRow>();
        return (GlpiMappings.Items(sites, spaces, teams, hosts, devices, applications, dataStores, vendors, vendorKinds, contracts, systems, systemTypes, criticality, roles,
            processes, areas, systemNeeds, frameworks, equipment, accounts, interfaces, dataCategories, typeNames, makerNames, segments, zones, networkLinks), links);
    }
}
