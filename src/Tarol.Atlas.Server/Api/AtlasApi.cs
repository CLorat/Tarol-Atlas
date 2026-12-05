using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.Extensions.Options;
using Microsoft.Net.Http.Headers;
using Tarol.Atlas.Analysis;
using Tarol.Atlas.Analysis.Model;
using Tarol.Atlas.Server.Sources;

namespace Tarol.Atlas.Server.Api;

/// <summary>The REST API under <c>/api</c> (ADR-002). Every GET of landscape data carries an ETag and answers 304 when unchanged.</summary>
public static class AtlasApi
{
    private const string Json = "application/json; charset=utf-8";
    private const int MaxWebhookBody = 1024 * 1024;

    public static IEndpointRouteBuilder MapAtlasApi(this IEndpointRouteBuilder app)
    {
        ArgumentNullException.ThrowIfNull(app);
        var api = app.MapGroup("/api");
        api.AddEndpointFilter(Auth.AuthSetup.RequireViewer);
        api.MapGet("/auth", DraftApi.Auth).Produces<Auth.AuthInfo>(contentType: "application/json")
            .WithSummary("Login settings for the web app and who is logged in, with the roles");
        api.MapDraftApi();

        api.MapGet("/landscape", Landscape).Produces<LandscapeInfo>(contentType: "application/json")
            .WithSummary("What is loaded, from where, counts and the problems summary");
        api.MapGet("/model", (HttpContext http, LandscapeStore store) =>
                Cached(http, store, s => JsonSerializer.SerializeToUtf8Bytes(s.Analysis, AtlasJson.Default.AnalysisResult)))
            .Produces<AnalysisResult>(contentType: "application/json").Produces(StatusCodes.Status503ServiceUnavailable)
            .WithSummary("The resolved model with the analysis (findings, rules per connection, exposure, reachability)");
        api.MapGet("/findings", Findings).Produces<CheckReport>(contentType: "application/json")
            .WithSummary("Findings and the risk register; filter with severity=error,warning, code=…, accepted=true|false");
        api.MapGet("/views/{kind}", View).Produces<AnalysisResult>(contentType: "application/json")
            .WithSummary("A view: network, systems (open=<system id> to open one system) or servers");
        api.MapGet("/flows", (HttpContext http, LandscapeStore store, bool? missing) =>
                Cached(http, store, s => JsonSerializer.SerializeToUtf8Bytes(Flows(s, missing == true), AtlasJson.Default.ListRequiredFlow)))
            .Produces<List<RequiredFlow>>(contentType: "application/json")
            .WithSummary("The server-to-server flows that cross a firewall; missing=true for those not allowed yet");
        api.MapGet("/flows.csv", (HttpContext http, LandscapeStore store, bool? missing) =>
                Cached(http, store, s => Encoding.UTF8.GetBytes(Views.FlowsCsv(s.Analysis, Flows(s, missing == true))), "text/csv; charset=utf-8"))
            .Produces<string>(contentType: "text/csv")
            .WithSummary("The same flows as CSV, e.g. for a firewall change request");
        api.MapGet("/search", Find).Produces<List<SearchHit>>(contentType: "application/json")
            .WithSummary("Search ids, names, tags, technology, owners, IP addresses and networks");
        api.MapGet("/sources/{**path}", SourceFile).Produces<string>(contentType: "text/plain")
            .WithSummary("The text of a landscape file, to show a finding in context");
        api.MapGet("/events", Events).ExcludeFromDescription();
        api.MapPost("/webhook", Webhook).Produces(StatusCodes.Status202Accepted)
            .WithSummary("Re-read the source now (GitHub signature, GitLab token or bearer secret)");
        api.MapPost("/example", Example).Produces<LandscapeInfo>(contentType: "application/json")
            .WithSummary("Load the bundled example landscape; only while no source is configured");
        api.Map("/{**rest}", () => new Problem(StatusCodes.Status404NotFound, "Api.NotFound")).ExcludeFromDescription();

        app.MapGet("/health/live", () => TypedResults.Ok()).ExcludeFromDescription();
        app.MapGet("/health/ready", (LandscapeStore store) => store.Current is null ? (IResult)Problem.NotLoaded(store) : TypedResults.Ok()).ExcludeFromDescription();
        return app;
    }

    /// <summary>The landscape's JSON for a snapshot, cached on it per request path and query, with an ETag.</summary>
    // Tarol.Results (a namespace) shadows ASP.NET's Results class inside Tarol.*; TypedResults has no such clash
    private static async Task<IResult> Cached(HttpContext http, LandscapeStore store, Func<Snapshot, byte[]> body, string contentType = Json)
    {
        var (s, problem) = await ResolveAsync(http, store).ConfigureAwait(false);
        if (s is null)
        {
            return problem!;
        }

        var key = http.Request.Path + http.Request.QueryString;
        var etag = $"\"{s.Revision}-{s.AsOf:yyyyMMdd}-{Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(key)))[..8]}\"";
        http.Response.Headers.ETag = etag;
        http.Response.Headers.CacheControl = "no-cache";
        if (http.Request.Headers.IfNoneMatch.Any(v => v is not null && v.Split(',').Any(t => t.Trim() == etag || t.Trim() == "*")))
        {
            return TypedResults.StatusCode(StatusCodes.Status304NotModified);
        }

        return TypedResults.Bytes(s.Response(key, () => body(s)), contentType);
    }

    /// <summary>The snapshot a read is about: main, or a draft with <c>?draft=&lt;id&gt;</c>.</summary>
    private static async Task<(Snapshot? Snapshot, IResult? Problem)> ResolveAsync(HttpContext http, LandscapeStore store)
    {
        if (http.Request.Query["draft"].ToString() is { Length: > 0 } draft)
        {
            try
            {
                return (await http.RequestServices.GetRequiredService<Drafts.DraftStore>().SnapshotAsync(draft, http.RequestAborted).ConfigureAwait(false), null);
            }
            catch (Drafts.DraftException e)
            {
                return (null, DraftApi.ProblemOf(e));
            }
        }

        return store.Current is { } s ? (s, null) : (null, Problem.NotLoaded(store));
    }

    internal static LandscapeInfo Info(LandscapeStore store, AtlasOptions options)
    {
        var s = store.Current;
        var l = s?.Analysis.Landscape;
        return new LandscapeInfo
        {
            Configured = store.Source is not null,
            ExampleAvailable = store.Source is null && Directory.Exists(ExamplePath(options)),
            Webhook = !string.IsNullOrEmpty(options.WebhookSecret),
            Source = store.Source?.Description,
            Revision = s?.Revision,
            LoadedAt = s?.LoadedAt,
            LastAttempt = store.LastAttempt,
            LoadError = store.LoadError,
            AsOf = s?.Analysis.AsOf,
            Title = l?.Title,
            Files = s is null ? [] : [.. s.Files.Keys],
            Counts = l is null ? null : new Counts
            {
                Zones = l.Zones.Count,
                Elements = l.Elements.Count,
                Connections = l.Connections.Count,
                Rules = l.Firewall.Count,
                Systems = l.Systems.Count,
                Risks = l.Risks.Count,
            },
            Summary = s is null ? null : CheckReport.Of(s.Analysis).Summary,
            Diagram = l?.Diagram,
        };
    }

    // not cached by ETag: it also reports reload attempts and errors, which change without a new snapshot
    private static JsonHttpResult<LandscapeInfo> Landscape(LandscapeStore store, IOptions<AtlasOptions> options) =>
        TypedResults.Json(Info(store, options.Value), ServerJson.Default.LandscapeInfo);

    private static Task<IResult> Findings(HttpContext http, LandscapeStore store, string? severity, string? code, bool? accepted) =>
        Cached(http, store, s =>
        {
            var report = CheckReport.Of(s.Analysis);
            var severities = severity?.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
            var codes = code?.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
            report.Findings = [.. report.Findings.Where(f =>
                (severities is null || severities.Contains(f.Severity))
                && (codes is null || codes.Contains(f.Code))
                && (accepted is null || (f.Accepted == true) == accepted))];
            return JsonSerializer.SerializeToUtf8Bytes(report, AtlasJson.Default.CheckReport);
        });

    private static Task<IResult> View(HttpContext http, LandscapeStore store, string kind, string? open)
    {
        if (kind is not ("network" or "systems" or "servers"))
        {
            return Task.FromResult<IResult>(new Problem(StatusCodes.Status404NotFound, "View.Unknown", "Views are network, systems and servers."));
        }

        return Cached(http, store, s =>
        {
            var view = kind switch
            {
                "systems" => Views.SystemView(s.Analysis, open),
                "servers" => Views.ServerView(s.Analysis),
                _ => s.Analysis,
            };
            return JsonSerializer.SerializeToUtf8Bytes(view, AtlasJson.Default.AnalysisResult);
        });
    }

    private static List<RequiredFlow> Flows(Snapshot s, bool missing) =>
        [.. Views.RequiredFlows(s.Analysis).List.Where(f => f.Filtered && (!missing || f.Status != "allowed"))];

    private static Task<IResult> Find(HttpContext http, LandscapeStore store, string? q, int? limit)
    {
        if (string.IsNullOrWhiteSpace(q))
        {
            return Task.FromResult<IResult>(new Problem(StatusCodes.Status400BadRequest, "Search.QueryMissing", "Give a search text: /api/search?q=…"));
        }

        return Cached(http, store, s => JsonSerializer.SerializeToUtf8Bytes(Search.Find(s.Analysis, q, Math.Clamp(limit ?? 50, 1, 500)), AtlasJson.Default.ListSearchHit));
    }

    private static async Task<IResult> SourceFile(HttpContext http, LandscapeStore store, string path)
    {
        // only the files of the snapshot are served – never a path built from the request
        var (s, problem) = await ResolveAsync(http, store).ConfigureAwait(false);
        if (s is null)
        {
            return problem!;
        }

        if (!s.Files.ContainsKey(path))
        {
            return new Problem(StatusCodes.Status404NotFound, "Source.NotFound", $"{path} is not a landscape file.");
        }

        return await Cached(http, store, s => Encoding.UTF8.GetBytes(s.Files[path]), "text/plain; charset=utf-8").ConfigureAwait(false);
    }

    private static async Task Events(HttpContext http, LandscapeStore store, CancellationToken cancellationToken)
    {
        http.Response.ContentType = "text/event-stream";
        http.Response.Headers.CacheControl = "no-cache";
        http.Response.Headers["X-Accel-Buffering"] = "no";   // nginx: do not buffer the stream
        var revisions = System.Threading.Channels.Channel.CreateBounded<Snapshot>(new System.Threading.Channels.BoundedChannelOptions(1)
        {
            FullMode = System.Threading.Channels.BoundedChannelFullMode.DropOldest,
        });
        using var subscription = store.Subscribe(s => revisions.Writer.TryWrite(s));
        if (store.Current is { } current)
        {
            revisions.Writer.TryWrite(current);
        }

        try
        {
            while (!cancellationToken.IsCancellationRequested)
            {
                using var keepAlive = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
                keepAlive.CancelAfter(TimeSpan.FromSeconds(25));
                try
                {
                    var s = await revisions.Reader.ReadAsync(keepAlive.Token).ConfigureAwait(false);
                    var data = JsonSerializer.Serialize(new RevisionEvent(s.Revision, s.LoadedAt), ServerJson.Default.RevisionEvent);
                    await http.Response.WriteAsync($"event: revision\ndata: {data}\n\n", cancellationToken).ConfigureAwait(false);
                }
                catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
                {
                    await http.Response.WriteAsync(": keep-alive\n\n", cancellationToken).ConfigureAwait(false);
                }

                await http.Response.Body.FlushAsync(cancellationToken).ConfigureAwait(false);
            }
        }
        catch (OperationCanceledException)
        {
        }
    }

    private static async Task<IResult> Webhook(HttpContext http, SourceMonitor monitor, IOptions<AtlasOptions> options)
    {
        var secret = options.Value.WebhookSecret;
        if (string.IsNullOrEmpty(secret))
        {
            return new Problem(StatusCodes.Status404NotFound, "Webhook.Disabled", "Set Atlas:WebhookSecret to enable the webhook.");
        }

        if (http.Request.ContentLength > MaxWebhookBody)
        {
            return new Problem(StatusCodes.Status413PayloadTooLarge, "Webhook.TooLarge");
        }

        using var buffer = new MemoryStream();
        await http.Request.Body.CopyToAsync(buffer, http.RequestAborted).ConfigureAwait(false);
        if (buffer.Length > MaxWebhookBody)
        {
            return new Problem(StatusCodes.Status413PayloadTooLarge, "Webhook.TooLarge");
        }

        if (!Authentic(http.Request.Headers, buffer.ToArray(), secret))
        {
            return new Problem(StatusCodes.Status401Unauthorized, "Webhook.Unauthorized", "Signature or token does not match Atlas:WebhookSecret.");
        }

        monitor.Request("webhook");
        return TypedResults.Accepted((string?)null);
    }

    /// <summary>A GitHub HMAC signature of the body, a GitLab token, or a bearer token equal to the secret (constant-time).</summary>
    internal static bool Authentic(IHeaderDictionary headers, byte[] body, string secret)
    {
        static bool Same(string a, string b) =>
            CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(a), Encoding.UTF8.GetBytes(b));

        if (headers["X-Hub-Signature-256"].ToString() is { Length: > 0 } signature)
        {
            var expected = "sha256=" + Convert.ToHexStringLower(HMACSHA256.HashData(Encoding.UTF8.GetBytes(secret), body));
            return Same(signature, expected);
        }

        if (headers["X-Gitlab-Token"].ToString() is { Length: > 0 } token)
        {
            return Same(token, secret);
        }

        var auth = headers[HeaderNames.Authorization].ToString();
        return auth.StartsWith("Bearer ", StringComparison.Ordinal) && Same(auth["Bearer ".Length..], secret);
    }

    internal static string ExamplePath(AtlasOptions options) => options.ExamplePath ?? Path.Combine(AppContext.BaseDirectory, "example");

    private static async Task<IResult> Example(LandscapeStore store, IOptions<AtlasOptions> options, CancellationToken cancellationToken)
    {
        var path = ExamplePath(options.Value);
        if (store.Source is not null && store.Source.Description != Path.GetFullPath(path))
        {
            return new Problem(StatusCodes.Status409Conflict, "Example.SourceConfigured", "A landscape source is configured; the example is only offered without one.");
        }

        if (!Directory.Exists(path))
        {
            return new Problem(StatusCodes.Status404NotFound, "Example.Missing", $"The example is not installed ({path}).");
        }

        store.UseSource(new FolderSource(path));
        await store.ReloadAsync("example", cancellationToken).ConfigureAwait(false);
        return TypedResults.Json(Info(store, options.Value), ServerJson.Default.LandscapeInfo);
    }
}
