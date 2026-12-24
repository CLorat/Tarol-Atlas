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
/// D-29, D-34: the Spaces and TechnicalSystems lists keep the highest protection the active needs on an item and on the
/// active items below it require (a max rollup within the hierarchy, Tarol-Language D-63), on the seeded company in memory:
/// a space or system with no such need has none, and the lists filter by it. On top of the seed, Dispatch needs the server room and hiring the TMS less than the others do, and Dispatch
/// needed the archive and inventory control the TMS more until those needs were dropped: the highest, and only of the active needs, counts.
/// </summary>
public sealed class ProtectionRollupTests
{
    private static readonly Guid Tenant = Guid.Parse("0193f3c2-5a00-7000-8000-0000000000ab");

    [Fact]
    public async Task A_space_keeps_the_highest_level_its_own_active_needs_and_those_inside_it_require()
    {
        var spaces = await Rows<SpacesRow>();
        Assert.Equal(ProtectionLevel.HighSecurity, spaces.Single(s => s.Name == "Server room").Protection);
        Assert.Equal(ProtectionLevel.Restricted, spaces.Single(s => s.Name == "Archive").Protection);
        // Hall B through the high-value cage inside it, the office building through its server room (D-34)
        Assert.Equal(ProtectionLevel.HighSecurity, spaces.Single(s => s.Name == "Hall B").Protection);
        Assert.Equal(ProtectionLevel.HighSecurity, spaces.Single(s => s.Name == "Office building").Protection);
        Assert.Equal(ProtectionLevel.Internal, spaces.Single(s => s.Name == "Hall A").Protection);
        // a cold store earns its level through its type at the process's sites: a second reference, which the list doesn't
        // follow (upstream suggestion 55)
        Assert.Null(spaces.Single(s => s.Name == "Cold store 1").Protection);
    }

    [Fact]
    public async Task A_technical_system_keeps_the_highest_of_each_its_own_active_needs_and_its_parts_require()
    {
        var systems = await Rows<TechnicalSystemsRow>();
        var tms = systems.Single(a => a.Name == "TMS");
        Assert.Equal((ProtectionNeed.High, ProtectionNeed.VeryHigh, ProtectionNeed.VeryHigh), (tms.Confidentiality, tms.Integrity, tms.Availability));
        // its own needs ask high integrity, its on-board units very high (D-34)
        var telematics = systems.Single(a => a.Name == "Telematics");
        Assert.Equal((ProtectionNeed.High, ProtectionNeed.VeryHigh, ProtectionNeed.VeryHigh), (telematics.Confidentiality, telematics.Integrity, telematics.Availability));
        var part = systems.Single(a => a.Name == "Compressor set 1");
        Assert.Null(part.Confidentiality);
        Assert.Null(part.Integrity);
        Assert.Null(part.Availability);
    }

    [Fact]
    public async Task The_spaces_filter_by_the_level_needed()
    {
        var spaces = await Rows<SpacesRow>(new RangeFilter("protection", RangeBound.AtLeast, ProtectionLevel.HighSecurity));
        Assert.Equal(["Hall B", "High-value cage", "Office building", "Server room"], spaces.Select(s => s.Name).Order(StringComparer.Ordinal));
    }

    [Fact]
    public async Task A_member_of_the_seeded_cluster_earns_what_the_machines_on_the_cluster_earn()
    {
        // D-70: the virtual machines run on ham-vsan-01, so the cluster earns theirs (D-41), and each ESX server its cluster's
        var cluster = (await Rows<HostProtectionRow>()).Single(h => h.Name == "ham-vsan-01");
        Assert.Equal(ProtectionNeed.VeryHigh, cluster.ApplicationIntegrity);
        var members = await Rows<ClusterMembersRow>();
        foreach (var name in new[] { "ham-esx-01", "ham-esx-02" })
        {
            var esx = members.Single(h => h.Name == name);
            Assert.Equal((cluster.ApplicationConfidentiality, cluster.ApplicationIntegrity, cluster.ApplicationAvailability),
                (esx.ApplicationConfidentiality, esx.ApplicationIntegrity, esx.ApplicationAvailability));
            Assert.Equal((cluster.StoreConfidentiality, cluster.StoreIntegrity, cluster.StoreAvailability),
                (esx.StoreConfidentiality, esx.StoreIntegrity, esx.StoreAvailability));
        }
        Assert.Null(members.Single(h => h.Name == "tms-app-01").ApplicationIntegrity);
    }

    [Fact]
    public async Task The_seeded_equipment_earns_what_the_cluster_members_that_depend_on_it_earn()
    {
        // D-74: the ESX servers depend on the core switches, the SAN and the PDUs, and earn their cluster's (D-70)
        var cluster = (await Rows<HostProtectionRow>()).Single(h => h.Name == "ham-vsan-01");
        var equipment = await Rows<EquipmentProtectionRow>();
        foreach (var name in new[] { "ham-core-sw-01", "ham-san-01", "ham-pdu-a" })
            Assert.Equal(cluster.ApplicationIntegrity, equipment.Single(e => e.Name == name).MemberApplicationIntegrity);
        // the UPS earns through the PDUs, a chain the protection needs page follows
        Assert.Null(equipment.Single(e => e.Name == "ham-ups-01").MemberApplicationIntegrity);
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
            .UseAtlasStore(null, TestEnvironment.Development)
            .AddProjections(p => p.AddModules())
            .AddAudit(a => a.Add<Organisation>())
            .AddSearch(s => s.AddAtlas())
            .UseAtlasIndexes()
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
