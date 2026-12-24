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
/// Where Atlas keeps its data (D-15, D-129): in PostgreSQL when the connection string <c>ConnectionStrings:Atlas</c> is set (the
/// event store, the read models, the history and the search index, all in the schema <c>tarol</c>, created or upgraded at
/// start), else in memory, where every start begins empty: in Development (as the end-to-end tests run), or where
/// <c>Atlas:InMemory</c> says so. Anywhere else a host without its connection string refuses to start.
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

    /// <summary>
    /// The setting that lets a host outside Development run in memory (<c>Atlas:InMemory</c>, or <c>Atlas__InMemory=true</c>):
    /// for an installation that may start empty at every start, as the image shown without a database. Without it, a host
    /// outside Development that finds no connection string refuses to start (D-129).
    /// </summary>
    public const string InMemorySetting = "Atlas:InMemory";

    /// <summary>
    /// The store and the read models: PostgreSQL with <paramref name="connectionString"/>, else in memory, which Tarol's
    /// <c>UseNpgsqlOrInMemoryStore</c> registers only in Development or with <paramref name="allowInMemory"/>.
    /// </summary>
    /// <param name="tarol">The Tarol builder.</param>
    /// <param name="connectionString">The PostgreSQL connection string, or <see langword="null"/>.</param>
    /// <param name="environment">The host's environment.</param>
    /// <param name="allowInMemory">In memory without a connection string outside Development too (<see cref="InMemorySetting"/>).</param>
    /// <returns>The builder.</returns>
    /// <exception cref="InvalidOperationException">No connection string outside Development, and in memory is not allowed.</exception>
    public static TarolBuilder UseAtlasStore(this TarolBuilder tarol, string? connectionString, IHostEnvironment environment,
        bool allowInMemory = false)
    {
        ArgumentNullException.ThrowIfNull(tarol);
        // the feed notifies the read models, and they push their checkpoints, so a list reads its own write at once
        _ = tarol.UseNpgsqlOrInMemoryStore(connectionString, environment, new NpgsqlStoreOptions { NotifyFeed = true },
            allowInMemory, setting: "ConnectionStrings:" + ConnectionName);
        return tarol.UsesInMemoryStore
            ? tarol.UseInMemoryReadModels()
            : tarol.UseNpgsqlReadModels(new NpgsqlReadModelOptions { PushCheckpoints = true });
    }

    /// <summary>
    /// The history and the search index, where <see cref="UseAtlasStore"/> put the store (<c>TarolBuilder.UsesInMemoryStore</c>);
    /// call after it, <c>AddAudit</c> and <c>AddSearch</c>.
    /// </summary>
    /// <param name="tarol">The Tarol builder.</param>
    /// <returns>The builder.</returns>
    public static TarolBuilder UseAtlasIndexes(this TarolBuilder tarol)
    {
        ArgumentNullException.ThrowIfNull(tarol);
        return tarol.UsesInMemoryStore
            ? tarol.UseInMemoryAudit().UseInMemorySearch()
            : tarol.UseNpgsqlAudit().UseNpgsqlSearch();
    }
}
