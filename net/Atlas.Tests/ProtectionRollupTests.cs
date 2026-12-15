using Atlas.Hosting;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Abstractions;
using Tarol.Kernel;
using Tarol.Options;
using Tarol.Primitives;
using Tarol.StronglyTypedId;
using Tarol.Audit;
using Tarol.Changes;
using Tarol.Persistence;
using Tarol.Queries;
using Tarol.Search;
using Tarol.Security;

namespace Atlas.Tests;

/// <summary>
/// D-29: the Spaces and TechnicalSystems lists keep the highest protection their own active needs require (a max rollup,
/// Tarol-Language 36), on the seeded company in memory: a space or system with no active need of its own has none, and the
/// lists filter by it. On top of the seed, Dispatch needs the server room and hiring the TMS less than the others do, and Dispatch
/// needed the archive and inventory control the TMS more until those needs were dropped: the highest, and only of the active needs, counts.
/// </summary>
public sealed class ProtectionRollupTests
{
    private static readonly Guid Tenant = Guid.Parse("0193f3c2-5a00-7000-8000-0000000000ab");

    [Fact]
    public async Task A_space_keeps_the_highest_level_its_own_active_needs_require()
    {
        var spaces = await Rows<SpacesRow>();
        Assert.Equal(ProtectionLevel.HighSecurity, spaces.Single(s => s.Name == "Server room").Protection);
        Assert.Equal(ProtectionLevel.Restricted, spaces.Single(s => s.Name == "Archive").Protection);
        // a cold store earns its level through its type at the process's sites, Hall B through the spaces inside it: neither is
        // a need of its own, so the list doesn't keep it (Tarol-Language 45)
        Assert.Null(spaces.Single(s => s.Name == "Cold store 1").Protection);
        Assert.Null(spaces.Single(s => s.Name == "Hall B").Protection);
    }

    [Fact]
    public async Task A_technical_system_keeps_the_highest_of_each_its_own_active_needs_require()
    {
        var systems = await Rows<TechnicalSystemsRow>();
        var tms = systems.Single(a => a.Name == "TMS");
        Assert.Equal((ProtectionNeed.High, ProtectionNeed.VeryHigh, ProtectionNeed.VeryHigh), (tms.Confidentiality, tms.Integrity, tms.Availability));
        var part = systems.Single(a => a.Name == "Compressor set 1");
        Assert.Null(part.Confidentiality);
        Assert.Null(part.Integrity);
        Assert.Null(part.Availability);
    }

    [Fact]
    public async Task The_spaces_filter_by_the_level_needed()
    {
        var spaces = await Rows<SpacesRow>(new RangeFilter("protection", RangeBound.AtLeast, ProtectionLevel.HighSecurity));
        Assert.Equal(["High-value cage", "Server room"], spaces.Select(s => s.Name).Order(StringComparer.Ordinal));
    }

    private static async Task<IReadOnlyList<TRow>> Rows<TRow>(params RangeFilter[] ranges) where TRow : class, IProjection<TRow>
    {
        await using var services = Services();
        var cancellationToken = TestContext.Current.CancellationToken;
        await AtlasSeed.Run(services, Seed, (Id<ITenant>)Tenant, cancellationToken);
        await NeedsBeyondTheSeed(services, cancellationToken);
        var test = ProjectionTest<TRow>.Over(services.GetRequiredService<IEventFeed>());
        await test.CatchUp();
        var result = await test.Search(new ListQuery(Tenant) { Ranges = ranges, Limit = 200 });
        Assert.True(result.TryGetValue(out Page<TRow>? page));
        return page!.Items;
    }

    private static async Task NeedsBeyondTheSeed(ServiceProvider services, CancellationToken cancellationToken)
    {
        var spaces = await Search<SpacesRow>(services);
        var systems = await Search<TechnicalSystemsRow>(services);
        var processes = await Search<BusinessProcessesRow>(services);
        Id<Space> Space(string name) => (Id<Space>)spaces.Single(s => s.Name == name).Id;
        var tms = (Id<TechnicalSystem>)systems.Single(a => a.Name == "TMS").Id;
        var dispatch = (Id<BusinessProcess>)processes.Single(p => p.Name == "Dispatch").Id;
        var inventory = (Id<BusinessProcess>)processes.Single(p => p.Name == "Inventory control").Id;
        var hiring = (Id<BusinessProcess>)processes.Single(p => p.Name == "Hiring and qualification").Id;

        using var scope = services.CreateScope();
        var pipeline = scope.ServiceProvider.GetRequiredService<ChangePipeline>();
        var context = OperationContext.Start(Actor.System("Test"), (Id<ITenant>)Tenant, TimeProvider.System);
        async Task<Guid> Run<T>(IChange<T> change) where T : AggregateRoot<T>, IAggregateRoot<T>
            => (await pipeline.Run(change, context, cancellationToken: cancellationToken)).TryGetValue(out ChangeOutcome outcome)
                ? outcome.StreamId : throw new InvalidOperationException(change.ToString());
        async Task<Guid> Create<T>(ICreation<T> creation) where T : AggregateRoot<T>, IAggregateRoot<T>
            => (await pipeline.Run(creation, context, cancellationToken: cancellationToken)).TryGetValue(out ChangeOutcome outcome)
                ? outcome.StreamId : throw new InvalidOperationException(creation.ToString());

        await Create(new RecordNeed(dispatch, Space("Server room"), NeedImportance.Helpful, ProtectionLevel.Internal, Option.None));
        var archive = await Create(new RecordNeed(dispatch, Space("Archive"), NeedImportance.Needed, ProtectionLevel.HighSecurity, Option.None));
        await Run(new DropNeed((Id<Need>)archive));
        await Create(new RecordSystemNeed(hiring, tms, NeedImportance.Helpful, ProtectionNeed.Normal, ProtectionNeed.Normal, ProtectionNeed.Normal, Option.None));
        var dropped = await Create(new RecordSystemNeed(inventory, tms, NeedImportance.Needed, ProtectionNeed.VeryHigh, ProtectionNeed.VeryHigh, ProtectionNeed.VeryHigh, Option.None));
        await Run(new DropSystemNeed((Id<SystemNeed>)dropped));
    }

    private static async Task<IReadOnlyList<TRow>> Search<TRow>(ServiceProvider services) where TRow : class, IProjection<TRow>
    {
        var test = ProjectionTest<TRow>.Over(services.GetRequiredService<IEventFeed>());
        await test.CatchUp();
        var result = await test.Search(new ListQuery(Tenant) { Limit = 200 });
        Assert.True(result.TryGetValue(out Page<TRow>? page));
        return page!.Items;
    }

    private static readonly string Seed = Path.Combine(Root(), "seed", "organisation.json");

    private static ServiceProvider Services()
    {
        var services = new ServiceCollection();
        services.AddSingleton<ILoggerFactory>(NullLoggerFactory.Instance);
        services.AddSingleton(typeof(ILogger<>), typeof(NullLogger<>));
        services.AddTarol(GeneratedModule.Module.With(new SecurityModule(AtlasSecurity.Map)))
            .UseAtlasStore(null)
            .AddProjections(p => p.AddModules())
            .AddAudit(a => a.Add<Organisation>())
            .AddSearch(s => s.AddAtlas())
            .UseAtlasIndexes(null)
            .AddSecurity(roles => { });
        return services.BuildServiceProvider();
    }

    private static string Root()
    {
        var directory = new DirectoryInfo(AppContext.BaseDirectory);
        while (directory is not null && !File.Exists(Path.Combine(directory.FullName, "tarol.json")))
            directory = directory.Parent;
        return directory?.FullName ?? throw new InvalidOperationException("tarol.json not found above " + AppContext.BaseDirectory);
    }
}
