using Tarol.Audit;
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
    /// <summary>
    /// How many projection batches run at once (D-78): a feed NOTIFY woke every projection, and each borrowed a connection
    /// (upstream suggestion 74). Measured on an empty store with the seed: 8 builds all 105 projections as fast as 16 (15 s) and
    /// peaks at 15 connections of the pool's 50 (D-71), 16 at 24; the rest is for requests, reactions and jobs.
    /// </summary>
    public const int MaxConcurrentBatches = 8;

    /// <summary>The name of the connection string (<c>ConnectionStrings:Atlas</c>, or <c>ConnectionStrings__Atlas</c>).</summary>
    public const string ConnectionName = "Atlas";

    /// <summary>
    /// The search index versions an installation used up before <c>tarol generate</c> counted them: one, built with whatever
    /// was searchable at the time. The host adds it to the counted version (<c>AtlasSearch.Version</c>), once and for good.
    /// </summary>
    public const int SearchIndexesBeforeTheCount = 1;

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
}
