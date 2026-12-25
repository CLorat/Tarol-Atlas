using Atlas.Hosting;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Abstractions;
using Tarol.Audit;
using Tarol.Changes;
using Tarol.Kernel;
using Tarol.Persistence;
using Tarol.Queries;
using Tarol.Search;
using Tarol.Security;
using Tarol.StronglyTypedId;
using Testcontainers.PostgreSql;

namespace Atlas.Tests;

/// <summary>
/// Atlas on PostgreSQL (D-15), as the host wires it (AtlasStorage): the generated seed's <c>RunIfEmpty</c> fills a new database
/// before the host starts (Tarol's <c>TarolStore.IsEmpty</c> creates the schema first, upstream suggestion 54), and a second
/// start on the same database keeps the data and does not load the seed again (it would be refused: the names are taken).
/// </summary>
[Trait("Category", "Integration")]
public sealed class StorageTests : IAsyncLifetime
{
    private static readonly Id<ITenant> Tenant = Id<ITenant>.From(Guid.Parse("0193f3c2-5a00-7000-8000-0000000000aa"));
    internal static readonly string Seed = Path.Combine(Root(), "seed", "organisation.json");
    private readonly PostgreSqlContainer database = new PostgreSqlBuilder(TestImages.Postgres).Build();

    public async ValueTask InitializeAsync()
    {
        TestImages.UseMirror();
        await database.StartAsync(TestContext.Current.CancellationToken);
    }

    public async ValueTask DisposeAsync() => await database.DisposeAsync();

    [Fact]
    public async Task The_seed_fills_an_empty_store_once()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        // a new database: the seed runs before the schema exists, as in the host before it starts
        await using (var first = Services(database.GetConnectionString()))
            Assert.True(await AtlasSeed.RunIfEmpty(first, Seed, Tenant, cancellationToken));

        // a restart: new services on the same database
        await using var second = Services(database.GetConnectionString());
        Assert.False(await TarolStore.IsEmpty(second, cancellationToken));
        Assert.False(await AtlasSeed.RunIfEmpty(second, Seed, Tenant, cancellationToken));
    }

    [Fact]
    public async Task Without_a_connection_string_every_start_is_empty()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        await using (var first = Services(null))
            Assert.True(await AtlasSeed.RunIfEmpty(first, Seed, Tenant, cancellationToken));
        await using var second = Services(null);
        Assert.True(await TarolStore.IsEmpty(second, cancellationToken));
    }

    private static ServiceProvider Services(string? connectionString)
    {
        var services = new ServiceCollection();
        services.AddSingleton<ILoggerFactory>(NullLoggerFactory.Instance);
        services.AddSingleton(typeof(ILogger<>), typeof(NullLogger<>));
        services.AddTarol(GeneratedModule.Module.With(new SecurityModule(AtlasSecurity.Map)))
            .UseAtlasStore(connectionString, TestEnvironment.Development)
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
