using Tarol.Audit;
using Tarol.Audit.Npgsql;
using Tarol.Persistence;
using Tarol.Persistence.Npgsql;
using Tarol.Queries;
using Tarol.Queries.Npgsql;
using Tarol.Search;
using Tarol.Search.Npgsql;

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
