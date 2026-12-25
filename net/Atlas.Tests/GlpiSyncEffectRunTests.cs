using System.Net;
using System.Text;
using Atlas.Hosting;
using Atlas.Hosting.Glpi;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Tarol.Changes;
using Tarol.Kernel;
using Tarol.Messaging;
using Tarol.Options;
using Tarol.Persistence;
using Tarol.Primitives;
using Tarol.Queries;
using Tarol.Security;
using Tarol.StronglyTypedId;

namespace Atlas.Tests;

/// <summary>
/// What the sync's effect does when the reaction worker calls it more than once or takes its row away (D-131), on Atlas's
/// services with an in-memory store and a GLPI that only counts its requests. No reaction worker runs here: the test calls
/// the effect as the worker would, with the run's event and a token of its own, so it decides when the lease is "lost".
/// </summary>
public sealed class GlpiSyncEffectRunTests
{
    private static CancellationToken Cancel => TestContext.Current.CancellationToken;

    [Fact]
    public async Task A_run_that_is_over_is_not_carried_out_again()
    {
        await using var atlas = await Host.Start();
        await atlas.Site("Hamburg Hub");
        var run = await atlas.Request(dryRun: false);

        await atlas.Effect(run, Cancel);
        Assert.Equal(GlpiSyncRunState.Finished, (await atlas.Load(run)).State);
        var requests = atlas.Glpi.Requests;
        var events = await atlas.Events();
        Assert.True(requests > 0, "the first call did not ask GLPI");

        // the worker's second call for the same row (its first one's verdict was lost)
        await atlas.Effect(run, Cancel);

        Assert.Equal(requests, atlas.Glpi.Requests);
        Assert.Equal(events, await atlas.Events());
    }

    [Fact]
    public async Task A_run_whose_lease_is_lost_stops_and_records_nothing_more()
    {
        await using var atlas = await Host.Start();
        await atlas.Site("Hamburg Hub");
        var run = await atlas.Request(dryRun: false);
        using var lease = CancellationTokenSource.CreateLinkedTokenSource(Cancel);
        // the lease is lost while GLPI answers the first write; GLPI answers all the same
        atlas.Glpi.OnFirstWrite = lease.Cancel;
        var events = await atlas.Events();

        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => atlas.Effect(run, lease.Token));

        Assert.True(atlas.Glpi.Writes > 0, "the run did not get as far as a write");
        var writes = atlas.Glpi.Writes;
        Assert.Equal(GlpiSyncRunState.Requested, (await atlas.Load(run)).State);
        Assert.Equal(events, await atlas.Events());

        // the row is claimed again: the run is still requested, so it is carried out, from the first item
        atlas.Glpi.OnFirstWrite = null;
        await atlas.Effect(run, Cancel);

        Assert.Equal(GlpiSyncRunState.Finished, (await atlas.Load(run)).State);
        Assert.True(atlas.Glpi.Writes > writes, "the second call did not write");
    }

    // D-133: the event store refuses U+0000 (Text.Nul); GLPI, or a proxy in front of it, may answer with it
    [Fact]
    public async Task A_run_GLPI_answers_with_a_NUL_ends_as_failed()
    {
        await using var atlas = await Host.Start();
        await atlas.Site("Hamburg Hub");
        var run = await atlas.Request(dryRun: false);
        atlas.Glpi.OnToken = (HttpStatusCode.BadGateway, "bad\0gateway");

        await atlas.Effect(run, Cancel);

        var over = await atlas.Load(run);
        Assert.Equal(GlpiSyncRunState.Failed, over.State);
        Assert.Contains("bad\uFFFDgateway", over.Note.ToNullable()?.Value, StringComparison.Ordinal);
    }

    [Fact]
    public async Task An_item_GLPI_refuses_with_a_NUL_is_recorded_as_refused()
    {
        await using var atlas = await Host.Start();
        await atlas.Site("Hamburg Hub");
        var run = await atlas.Request(dryRun: false);
        atlas.Glpi.OnWrite = (HttpStatusCode.BadRequest, "no\0such field");

        await atlas.Effect(run, Cancel);

        var link = await atlas.Link("Site:");
        Assert.Equal(GlpiStatus.Refused, link.Status);
        Assert.Contains("no\uFFFDsuch field", link.Note.ToNullable()?.Value, StringComparison.Ordinal);
    }

    [Fact]
    public async Task The_sync_reads_a_list_past_its_first_page()
    {
        await using var atlas = await Host.Start();
        // a page of a list is at most 200 rows
        await atlas.Sites(ListQuery.MaxLimit + 5);

        var (items, _) = await atlas.Read();

        Assert.Equal(ListQuery.MaxLimit + 5, items.Count(i => i.Key.StartsWith("Site:", StringComparison.Ordinal)));
    }

    private sealed class Host : IAsyncDisposable
    {
        private readonly Id<ITenant> tenant = Id<ITenant>.New();
        private ServiceProvider services = null!;
        private List<IHostedService> hosted = [];

        public CountingGlpi Glpi { get; } = new();

        public static async Task<Host> Start()
        {
            var host = new Host();
            var collection = new ServiceCollection();
            var configuration = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Atlas:Glpi:Url"] = "http://glpi",
                ["Atlas:Glpi:ClientId"] = "client",
                ["Atlas:Glpi:ClientSecret"] = "secret",
                ["Atlas:Glpi:Password"] = "password",
            }).Build();
            collection.AddSingleton<IConfiguration>(configuration);
            collection.AddLogging();
            collection.AddHttpClient("glpi").ConfigurePrimaryHttpMessageHandler(() => host.Glpi);
            // Atlas's services without AtlasGlpi: no reaction worker, so no one but the test calls the effect
            collection.AddTarol(GeneratedModule.Module.With(new SecurityModule(AtlasSecurity.Map)))
                .UseAtlasStore(null, TestEnvironment.Development)
                .AddProjections(p => p.AddModules())
                .AddSecurity(roles => { });
            host.services = collection.BuildServiceProvider();
            host.hosted = [.. host.services.GetServices<IHostedService>()];
            foreach (var service in host.hosted)
                await service.StartAsync(Cancel);
            return host;
        }

        /// <summary>A site and the team that owns it, in the lists the sync reads.</summary>
        public async Task Site(string name)
        {
            var formed = await Change(new FormTeam(TeamName.Create("IT").GetValueOrThrow(),
                Option.None, Option.None, Option.None, Option.None, Option.None, Option.None, Option.None));
            var opened = await Change(new OpenSite(Id<Team>.From(formed.StreamId), SiteName.Create(name).GetValueOrThrow(), [], Option.None, Option.None));
            var positions = services.GetRequiredService<IProjectionPositions>();
            Assert.True(await positions.WaitFor<GlpiTeamsRow>(formed.Position, TimeSpan.FromSeconds(30), Cancel), "GlpiTeams did not take in the team");
            Assert.True(await positions.WaitFor<GlpiSitesRow>(opened.Position, TimeSpan.FromSeconds(30), Cancel), "GlpiSites did not take in the site");
        }

        /// <summary>That many sites of one team, in the list the sync reads.</summary>
        public async Task Sites(int count)
        {
            var formed = await Change(new FormTeam(TeamName.Create("IT").GetValueOrThrow(),
                Option.None, Option.None, Option.None, Option.None, Option.None, Option.None, Option.None));
            var last = formed.Position;
            for (var i = 0; i < count; i++)
                last = (await Change(new OpenSite(Id<Team>.From(formed.StreamId), SiteName.Create($"Site {i}").GetValueOrThrow(), [], Option.None, Option.None))).Position;
            Assert.True(await services.GetRequiredService<IProjectionPositions>().WaitFor<GlpiSitesRow>(last, TimeSpan.FromSeconds(30), Cancel),
                "GlpiSites did not take in the sites");
        }

        /// <summary>What the sync reads from Atlas's lists, as the effect and the clean-up read it.</summary>
        public Task<(IReadOnlyList<GlpiItem> Items, IReadOnlyList<GlpiLinksRow> Links)> Read() =>
            GlpiSyncEffect.Read(GlpiSyncEffect.Rows(services.GetRequiredService<IReadModels>(),
                services.GetRequiredService<IProjectionPositions>(), tenant), Cancel);

        public async Task<RecordedEvent> Request(bool dryRun)
        {
            var requested = await Change(new RequestGlpiSync(dryRun));
            await foreach (var positioned in services.GetRequiredService<IEventFeed>().ReadAll(GlobalPosition.Start, 1000, Cancel))
            {
                if (positioned.Event.StreamId == requested.StreamId)
                    return positioned.Event;
            }
            throw new InvalidOperationException("the request is not in the feed");
        }

        /// <summary>Calls the effect as the reaction worker does: a new instance, the event, its row's facts and the row's token.</summary>
        public async Task Effect(RecordedEvent run, CancellationToken lease)
        {
            var effect = ActivatorUtilities.CreateInstance<GlpiSyncEffect>(services);
            var result = await effect.Run((GlpiSyncRun.Requested)run.Event.Event, new EffectContext("glpi-sync", run, run.EventId.ToString("N")), lease);
            Assert.True(result.IsSuccess, "the effect did not succeed");
        }

        public async Task<GlpiSyncRun> Load(RecordedEvent run) =>
            (await services.GetRequiredService<IAggregateReader>().Load(Id<GlpiSyncRun>.From(run.StreamId), Context, Cancel)).ToNullable()
            ?? throw new InvalidOperationException("the run is not in the store");

        /// <summary>The link of the one item whose key starts so, from the events' stream.</summary>
        public async Task<GlpiLink> Link(string prefix)
        {
            await foreach (var positioned in services.GetRequiredService<IEventFeed>().ReadAll(GlobalPosition.Start, 1000, Cancel))
            {
                if (positioned.Event.Event.Event is GlpiLink.Started started && started.Item.Value.StartsWith(prefix, StringComparison.Ordinal))
                    return (await services.GetRequiredService<IAggregateReader>().Load(Id<GlpiLink>.From(positioned.Event.StreamId), Context, Cancel)).ToNullable()!;
            }
            throw new InvalidOperationException($"no link of {prefix} was recorded");
        }

        public async Task<int> Events()
        {
            var count = 0;
            await foreach (var _ in services.GetRequiredService<IEventFeed>().ReadAll(GlobalPosition.Start, 100_000, Cancel))
                count++;
            return count;
        }

        public async ValueTask DisposeAsync()
        {
            foreach (var service in hosted)
                await service.StopAsync(CancellationToken.None);
            await services.DisposeAsync();
        }

        private async Task<ChangeOutcome> Change<T>(ICreation<T> creation) where T : AggregateRoot<T>, IAggregateRoot<T> =>
            (await services.GetRequiredService<ChangePipeline>().Run(creation, Context, cancellationToken: Cancel)).GetValueOrThrow();

        private OperationContext Context => OperationContext.Start(Actor.User("ada"), tenant, TimeProvider.System);
    }

    /// <summary>
    /// A GLPI that gives a token and a session, finds nothing and creates what it is asked to, counting its requests and the
    /// writes among them. It does not look at the request's token: an answer still comes after the lease is lost.
    /// </summary>
    private sealed class CountingGlpi : HttpMessageHandler
    {
        private int requests;
        private int writes;

        public int Requests => Volatile.Read(ref requests);

        public int Writes => Volatile.Read(ref writes);

        public Action? OnFirstWrite { get; set; }

        /// <summary>Answers the sign-in in place of a token.</summary>
        public (HttpStatusCode Status, string Body)? OnToken { get; set; }

        /// <summary>Answers every write in place of "created".</summary>
        public (HttpStatusCode Status, string Body)? OnWrite { get; set; }

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Interlocked.Increment(ref requests);
            var path = request.RequestUri!.AbsolutePath;
            var (status, body) = path switch
            {
                _ when path.EndsWith("/token", StringComparison.Ordinal) => OnToken ?? (HttpStatusCode.OK, """{"access_token":"t","expires_in":3600}"""),
                _ when path.EndsWith("/initSession", StringComparison.Ordinal) => (HttpStatusCode.OK, """{"session_token":"s"}"""),
                _ when path.Contains("/listSearchOptions/", StringComparison.Ordinal) => (HttpStatusCode.OK, """{"76666":{"name":"Atlas - Atlas id"}}"""),
                _ when path.Contains("/apirest.php/search/", StringComparison.Ordinal) => (HttpStatusCode.OK, """{"totalcount":0}"""),
                _ when request.Method == HttpMethod.Get => (HttpStatusCode.OK, "[]"),
                _ => Write(),
            };
            var response = new HttpResponseMessage(status) { Content = new StringContent(body, Encoding.UTF8, "application/json") };
            // a count is the total of a one-item page
            if (request.Method == HttpMethod.Get)
                response.Content.Headers.TryAddWithoutValidation("Content-Range", "0-0/0");
            return Task.FromResult(response);
        }

        private (HttpStatusCode Status, string Body) Write()
        {
            if (Interlocked.Increment(ref writes) == 1)
                OnFirstWrite?.Invoke();
            return OnWrite ?? (HttpStatusCode.Created, """{"id":1}""");
        }
    }
}
