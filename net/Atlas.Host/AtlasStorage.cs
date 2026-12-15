using Tarol.Audit;
using Tarol.Kernel;
using Tarol.Audit.Npgsql;
using Tarol.Persistence;
using Tarol.Persistence.Npgsql;
using Tarol.Queries;
using Tarol.Queries.Npgsql;
using Tarol.Search;
using Tarol.Search.Npgsql;
using Tarol.StronglyTypedId;

namespace Atlas.Hosting;

/// <summary>
/// Where Atlas keeps its data (D-15): in PostgreSQL when the connection string <c>ConnectionStrings:Atlas</c> is set (the
/// event store, the read models, the history and the search index, all in the schema <c>tarol</c>, created or upgraded at
/// start), else in memory, as in development and the end-to-end tests, where every start begins empty.
/// </summary>
public static class AtlasStorage
{
    /// <summary>The name of the connection string (<c>ConnectionStrings:Atlas</c>, or <c>ConnectionStrings__Atlas</c>).</summary>
    public const string ConnectionName = "Atlas";

    /// <summary>The store and the read models: PostgreSQL with <paramref name="connectionString"/>, else in memory.</summary>
    /// <param name="tarol">The Tarol builder.</param>
    /// <param name="connectionString">The PostgreSQL connection string, or <see langword="null"/>.</param>
    /// <returns>The builder.</returns>
    public static TarolBuilder UseAtlasStore(this TarolBuilder tarol, string? connectionString)
        => string.IsNullOrEmpty(connectionString)
            ? tarol.UseInMemoryStore().UseInMemoryReadModels()
            // the feed notifies the read models, and they push their checkpoints, so a list reads its own write at once
            : tarol.UseNpgsqlStore(connectionString, new NpgsqlStoreOptions { NotifyFeed = true })
                .UseNpgsqlReadModels(new NpgsqlReadModelOptions { PushCheckpoints = true });

    /// <summary>The history and the search index, where the store is; call after <c>AddAudit</c> and <c>AddSearch</c>.</summary>
    /// <param name="tarol">The Tarol builder.</param>
    /// <param name="connectionString">The PostgreSQL connection string, or <see langword="null"/>.</param>
    /// <returns>The builder.</returns>
    public static TarolBuilder UseAtlasIndexes(this TarolBuilder tarol, string? connectionString)
        => string.IsNullOrEmpty(connectionString)
            ? tarol.UseInMemoryAudit().UseInMemorySearch()
            : tarol.UseNpgsqlAudit().UseNpgsqlSearch();

    /// <summary>
    /// Loads the seed file (seed/organisation.json) through the generated loader <see cref="AtlasSeed"/> (Tarol-Language D-62)
    /// if the store holds no event yet, never into data in use. The store is asked by <see cref="IsEmpty"/>, not by the
    /// loader's own <c>RunIfEmpty</c>: that reads the event feed before the PostgreSQL schema exists, and the seed runs before
    /// the host starts (Tarol-Language N-40, upstream suggestion 54).
    /// </summary>
    /// <param name="services">The host's services.</param>
    /// <param name="path">The seed file.</param>
    /// <param name="tenant">The tenant to fill.</param>
    /// <param name="cancellationToken">Cancels the run.</param>
    /// <returns><see langword="true"/> when the seed was loaded, <see langword="false"/> when the store held data.</returns>
    public static async Task<bool> SeedIfEmpty(IServiceProvider services, string path, Guid tenant, CancellationToken cancellationToken)
    {
        if (!await IsEmpty(services, cancellationToken))
            return false;
        await AtlasSeed.Run(services, path, (Id<ITenant>)tenant, cancellationToken);
        return true;
    }

    /// <summary>
    /// Whether the store holds no event yet: the seed fills an empty store only, never one in use. Creates or upgrades the
    /// PostgreSQL schema first (the store does it again when the host starts, then with nothing to do), so the seed can run
    /// before the host listens.
    /// </summary>
    /// <param name="services">The host's services.</param>
    /// <param name="cancellationToken">Cancels the read.</param>
    /// <returns><see langword="true"/> when the store is empty.</returns>
    public static async Task<bool> IsEmpty(IServiceProvider services, CancellationToken cancellationToken)
    {
        if (services.GetService<NpgsqlAggregateStore>() is { } store)
            await store.EnsureSchema(cancellationToken);
        await foreach (var _ in services.GetRequiredService<IEventFeed>().ReadAll(GlobalPosition.Start, 1, cancellationToken))
            return false;
        return true;
    }
}
