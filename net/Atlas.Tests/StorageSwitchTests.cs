using Atlas.Hosting;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Tarol.Audit;
using Tarol.Changes;
using Tarol.Kernel;
using Tarol.Persistence;
using Tarol.Queries;
using Tarol.Search;
using Tarol.Security;

namespace Atlas.Tests;

/// <summary>
/// Where the host keeps its data is decided once (D-129, Tarol's <c>UseNpgsqlOrInMemoryStore</c> in <see cref="AtlasStorage"/>):
/// PostgreSQL with <c>ConnectionStrings:Atlas</c>; in memory without it in Development or where <c>Atlas:InMemory</c> says
/// so; anywhere else no start. The read models, the history and the search index follow that one decision.
/// </summary>
public sealed class StorageSwitchTests
{
    // D-129: the container whose connection string is missing or misspelt must not answer healthy on an empty store
    [Theory]
    [InlineData("Production")]
    [InlineData("Staging")]
    public async Task Outside_Development_the_host_refuses_to_start_without_a_connection_string(string environment)
    {
        await using var host = Host(environment, inMemory: null);

        var refusal = Assert.Throws<InvalidOperationException>(() => host.Services);
        Assert.Contains("ConnectionStrings:Atlas", refusal.Message, StringComparison.Ordinal);
        Assert.Contains(environment, refusal.Message, StringComparison.Ordinal);
    }

    [Theory]
    [InlineData("Development", null)]
    [InlineData("Production", "true")]
    public async Task In_Development_or_when_the_settings_say_so_the_host_runs_in_memory(string environment, string? inMemory)
    {
        await using var host = Host(environment, inMemory);

        // the history and the search index are where the store is: none of the three asks for a database
        Assert.IsType<InMemoryAggregateStore>(host.Services.GetRequiredService<IAggregateStore>());
        Assert.True(await TarolStore.IsEmpty(host.Services, TestContext.Current.CancellationToken));
    }

    [Fact]
    public void The_history_and_the_search_index_follow_the_store()
    {
        var memory = Builder(null, TestEnvironment.Development);
        Assert.True(memory.UsesInMemoryStore);
        var postgres = Builder("Host=nowhere.invalid;Database=atlas", new TestEnvironment("Production"));
        Assert.False(postgres.UsesInMemoryStore);

        Assert.DoesNotContain(memory.Services, d => Npgsql(d));
        // the store, the read models, the history and the search index: each registered from its Npgsql package
        foreach (var package in new[] { "Tarol.Persistence.Npgsql", "Tarol.Queries.Npgsql", "Tarol.Audit.Npgsql", "Tarol.Search.Npgsql" })
            Assert.Contains(postgres.Services, d => Assemblies(d).Contains(package));

        static bool Npgsql(ServiceDescriptor d) => Assemblies(d).Any(a => a is not null && a.EndsWith(".Npgsql", StringComparison.Ordinal));
        static IEnumerable<string?> Assemblies(ServiceDescriptor d) =>
            new[] { d.ServiceType, d.ImplementationType, d.ImplementationInstance?.GetType() }
                .Select(t => t?.Assembly.GetName().Name);
    }

    // the host as Program builds it, without the seed
    private static WebApplicationFactory<Program> Host(string environment, string? inMemory) =>
        new WebApplicationFactory<Program>().WithWebHostBuilder(b =>
        {
            b.UseEnvironment(environment);
            b.UseSetting("Atlas:Seed", "");
            b.UseSetting("ConnectionStrings:Atlas", "");
            b.UseSetting("Atlas:TestUser:User", "test");
            if (inMemory is not null)
                b.UseSetting(AtlasStorage.InMemorySetting, inMemory);
        });

    private static TarolBuilder Builder(string? connectionString, IHostEnvironment environment)
    {
        var services = new ServiceCollection();
        return services.AddTarol(GeneratedModule.Module.With(new SecurityModule(AtlasSecurity.Map)))
            .UseAtlasStore(connectionString, environment)
            .AddProjections(p => p.AddModules())
            .AddAudit(a => a.Add<Organisation>())
            .AddSearch(s => s.AddAtlas())
            .UseAtlasIndexes()
            .AddSecurity(roles => { });
    }
}
