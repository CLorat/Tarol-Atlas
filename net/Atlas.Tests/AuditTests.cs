using Atlas.Hosting;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Abstractions;
using Tarol.Audit;
using Tarol.Changes;
using Tarol.Persistence;
using Tarol.Queries;
using Tarol.Search;
using Tarol.Security;

namespace Atlas.Tests;

/// <summary>The change log covers every aggregate the module stores, but the empty shells of the removed ones (AtlasAudit).</summary>
public sealed class AuditTests
{
    [Fact]
    public void The_history_covers_every_aggregate_of_the_model()
    {
        var services = new ServiceCollection();
        services.AddSingleton<ILoggerFactory>(NullLoggerFactory.Instance);
        services.AddSingleton(typeof(ILogger<>), typeof(NullLogger<>));
        services.AddTarol(GeneratedModule.Module.With(new SecurityModule(AtlasSecurity.Map)))
            .UseAtlasStore(null, TestEnvironment.Development)
            .AddProjections(p => p.AddModules())
            .AddAudit(AtlasAudit.Aggregates)
            .AddSearch(s => s.AddAtlas())
            .UseAtlasIndexes()
            .AddSecurity(roles => { });
        using var provider = services.BuildServiceProvider();
        var stored = provider.GetRequiredService<EventCodec>().StreamTypes.Except(AtlasAudit.Removed).Order(StringComparer.Ordinal);

        var audit = new AuditRegistry();
        AtlasAudit.Aggregates(audit);

        Assert.Equal(59, audit.StreamTypes.Count); // 34, the GLPI sync's GlpiLink and GlpiSyncRun (D-47), ApplicationAccess and SpaceAccess (D-58), RoleConflict (D-66), Framework (D-73), Equipment (D-74), DataStorage and DataProcessing (D-80), Account (D-81), HostType, EquipmentType, DataStoreType, AccountType and Characteristic (D-83), Risk (D-84), Fulfilment (D-86), ProcessFlow (D-90), Maker (D-91), NetworkZone and Segment (D-95), NetworkLink (D-96), FirewallRule (D-100), Vpn (D-101), WanLink (D-102)
        Assert.Equal(2, audit.Version);
        Assert.Equal(stored, audit.StreamTypes.Order(StringComparer.Ordinal));
    }
}
