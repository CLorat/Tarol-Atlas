using Atlas.Hosting.Glpi;
using Tarol.Jobs;
using Tarol.Kernel;
using Tarol.Messaging;
using Tarol.Persistence;
using Tarol.Results;
using Tarol.Sagas;
using Tarol.StronglyTypedId;

namespace Atlas.Hosting;

/// <summary>The GLPI sync's part of the host (D-47).</summary>
public static class AtlasGlpi
{
    /// <summary>
    /// Runs requested syncs: the reaction worker (which calls effects after the commit) and the effect for
    /// <see cref="GlpiSyncRun.Requested"/>, with an HTTP client for GLPI. Without <c>Atlas:Glpi</c> a requested run fails at
    /// once with "GLPI is not configured".
    /// </summary>
    public static TarolBuilder AddAtlasGlpi(this TarolBuilder tarol, IConfiguration configuration)
    {
        tarol.Services.AddHttpClient("glpi", client => client.Timeout = TimeSpan.FromSeconds(30));
        tarol.Services.AddSingleton<ITenantDirectory, AtlasTenants>();
        return tarol
            .AddReactionWorker()
            // Atlas neither consumes nor publishes; AddMessaging asks for a transport all the same (upstream suggestion
            // 63), and the in-memory one carries nothing here
            .AddMessaging("atlas", m => m
                .Effect<GlpiSyncRun.Requested, GlpiSyncEffect>("glpi-sync")
                .UseInMemoryTransport())
            // every 15 minutes a run (G-9, D-64): the model's ScheduleGlpiSync (D-78), only where GLPI is configured, as
            // elsewhere each would fail as "not configured"; Tarol:Jobs:ScheduleGlpiSync:Enabled still overrides it
            .AddJobs(jobs => jobs.AddModules()
                .Configure(GlpiSyncSchedule, o => o.Enabled = GlpiSyncEffect.Options(configuration) is not null));
    }

    /// <summary>The name of the model's job that requests a real GLPI sync every 15 minutes (D-78).</summary>
    public const string GlpiSyncSchedule = nameof(ScheduleGlpiSync);
}

/// <summary>Atlas's one tenant (the seed's) for the per-tenant jobs (D-64): Atlas has no tenant registry.</summary>
internal sealed class AtlasTenants(IServiceProvider services) : ITenantDirectory
{
    public ValueTask<IReadOnlyList<Id<ITenant>>> Tenants(CancellationToken cancellationToken) =>
        ValueTask.FromResult<IReadOnlyList<Id<ITenant>>>([(Id<ITenant>)AtlasSignIn.SeedTenant(services)]);
}
