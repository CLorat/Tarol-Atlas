using Atlas.Hosting.Glpi;
using Tarol.Messaging;
using Tarol.Persistence;
using Tarol.Sagas;

namespace Atlas.Hosting;

/// <summary>The GLPI sync's part of the host (D-47).</summary>
public static class AtlasGlpi
{
    /// <summary>
    /// Runs requested syncs: the reaction worker (which calls effects after the commit) and the effect for
    /// <see cref="GlpiSyncRun.Requested"/>, with an HTTP client for GLPI. Without <c>Atlas:Glpi</c> a requested run fails at
    /// once with "GLPI is not configured".
    /// </summary>
    public static TarolBuilder AddAtlasGlpi(this TarolBuilder tarol)
    {
        tarol.Services.AddHttpClient("glpi", client => client.Timeout = TimeSpan.FromSeconds(30));
        return tarol
            .AddReactionWorker()
            // Atlas neither consumes nor publishes; AddMessaging asks for a transport all the same (upstream suggestion
            // 63), and the in-memory one carries nothing here
            .AddMessaging("atlas", m => m
                .Effect<GlpiSyncRun.Requested, GlpiSyncEffect>("glpi-sync")
                .UseInMemoryTransport());
    }
}
