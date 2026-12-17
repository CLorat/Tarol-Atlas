using Atlas.Hosting;
using Tarol.Changes;
using Tarol.Jobs;
using Tarol.Kernel;
using Tarol.Primitives;
using Tarol.Validations;
using Tarol.StronglyTypedId;

namespace Atlas.Tests;

/// <summary>Every 15 minutes the job requests one real GLPI sync in Atlas's tenant (G-9, D-64), and nothing in between.</summary>
public sealed class GlpiSyncJobTests
{
    private static readonly System.Text.Json.JsonSerializerOptions Json = ValueObjectJson.Options(AtlasJson.Default);

    [Fact]
    public async Task Every_15_minutes_one_real_run_is_requested()
    {
        var tenant = Id<ITenant>.New();
        var test = JobTest.At(new DateTimeOffset(2026, 12, 17, 10, 1, 0, TimeSpan.Zero), JobSet.Empty, null, null, Json)
            .WithTenants(tenant)
            .Add(new GlpiSyncJob(), GlpiSyncJob.Schedule, o => o.PerTenant = true);

        await test.AdvanceTo(new DateTimeOffset(2026, 12, 17, 10, 14, 0, TimeSpan.Zero));
        Assert.Empty(Requested(test));

        await test.AdvanceTo(new DateTimeOffset(2026, 12, 17, 10, 31, 0, TimeSpan.Zero));
        var runs = Requested(test);
        Assert.Equal(2, runs.Count); // 10:15 and 10:30
        Assert.All(runs, r => Assert.False(r.DryRun));
    }

    private static List<GlpiSyncRun.Requested> Requested(JobTest test) =>
        [.. test.Store.Recorded.Select(r => r.Event.Event).OfType<GlpiSyncRun.Requested>()];
}
