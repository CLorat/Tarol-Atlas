using System.Text.Json;
using Microsoft.Extensions.Options;
using Tarol.Atlas.Server.Auth;
using Tarol.Atlas.Server.Drafts;

namespace Tarol.Atlas.Server.Api;

/// <summary>Edit sessions under <c>/api/drafts</c> (ADR-003 §7). Reading needs the viewer role, changing the editor role.</summary>
public static class DraftApi
{
    public static RouteGroupBuilder MapDraftApi(this RouteGroupBuilder api)
    {
        ArgumentNullException.ThrowIfNull(api);
        var drafts = api.MapGroup("/drafts");
        drafts.MapGet("", (DraftStore store, CancellationToken ct) =>
                Run(async () => TypedResults.Json(await store.ListAsync(ct).ConfigureAwait(false), DraftJson.Default.ListDraftInfo)))
            .Produces<List<DraftInfo>>(contentType: "application/json").WithSummary("The open edit sessions");
        drafts.MapPost("", (HttpContext http, DraftStore store, CreateDraft body, CancellationToken ct) =>
                Run(async () =>
                {
                    var draft = await store.CreateAsync(body.Title ?? "", body.Reason ?? "", User(http), ct).ConfigureAwait(false);
                    return TypedResults.Json(draft, DraftJson.Default.DraftInfo, statusCode: StatusCodes.Status201Created);
                }))
            .AddEndpointFilter(AuthSetup.RequireEditor)
            .Produces<DraftInfo>(StatusCodes.Status201Created, "application/json")
            .WithSummary("Open an edit session: a branch from main, with the title and the reason of the change");
        drafts.MapGet("/{id}", (string id, DraftStore store, CancellationToken ct) =>
                Run(async () => TypedResults.Json(await store.GetAsync(id, ct).ConfigureAwait(false), DraftJson.Default.DraftInfo)))
            .Produces<DraftInfo>(contentType: "application/json").WithSummary("An edit session: revision, changes, who is in it, its pull request");
        drafts.MapPatch("/{id}", (string id, DraftStore store, UpdateDraft body, CancellationToken ct) =>
                Run(async () => TypedResults.Json(await store.UpdateAsync(id, body, ct).ConfigureAwait(false), DraftJson.Default.DraftInfo)))
            .AddEndpointFilter(AuthSetup.RequireEditor)
            .Produces<DraftInfo>(contentType: "application/json").WithSummary("Change the title or the reason");
        drafts.MapDelete("/{id}", (HttpContext http, string id, DraftStore store, CancellationToken ct) =>
                Run(async () =>
                {
                    await store.DiscardAsync(id, User(http), ct).ConfigureAwait(false);
                    return TypedResults.NoContent();
                }))
            .AddEndpointFilter(AuthSetup.RequireEditor)
            .Produces(StatusCodes.Status204NoContent).WithSummary("Discard the session: its branch is deleted");
        drafts.MapPost("/{id}/edits", (HttpContext http, string id, DraftStore store, EditRequest body, CancellationToken ct) =>
                Run(async () => TypedResults.Json(await store.EditAsync(id, body, User(http), ct).ConfigureAwait(false), DraftJson.Default.EditResponse)))
            .AddEndpointFilter(AuthSetup.RequireEditor)
            .Produces<EditResponse>(contentType: "application/json")
            .WithSummary("Apply edit operations (set, add, remove, move); they are committed to the session's branch");
        drafts.MapGet("/{id}/item", (string id, string? path, string? file, int? line, DraftStore store, CancellationToken ct) =>
                Run(async () =>
                {
                    var s = await store.SnapshotAsync(id, ct).ConfigureAwait(false);
                    var files = s.Files.Select(f => (f.Key, f.Value));
                    Language.Editing.ItemDetails? item;
                    if (path is { Length: > 0 })
                    {
                        Language.Editing.ItemPath parsed;
                        try
                        {
                            parsed = Language.Editing.ItemPath.Parse(path);
                        }
                        catch (FormatException e)
                        {
                            return new Problem(StatusCodes.Status400BadRequest, "Item.InvalidPath", e.Message);
                        }

                        item = Language.Editing.ItemReader.Read(files, parsed);
                    }
                    else if (file is { Length: > 0 } && line is > 0)
                    {
                        item = Language.Editing.ItemReader.At(files, file, line.Value);
                    }
                    else
                    {
                        return new Problem(StatusCodes.Status400BadRequest, "Item.Missing", "Give path, or file and line.");
                    }

                    return item is null
                        ? new Problem(StatusCodes.Status404NotFound, "Item.NotFound", $"There is no single item {path ?? $"at {file}:{line}"}.")
                        : TypedResults.Json(item, DraftJson.Default.ItemDetails);
                }))
            .Produces<Language.Editing.ItemDetails>(contentType: "application/json")
            .WithSummary("An item as written (path, or file and line): its declared values and the properties an edit can set");
        drafts.MapGet("/{id}/files", (string id, DraftStore store, CancellationToken ct) =>
                Run(async () =>
                {
                    var s = await store.SnapshotAsync(id, ct).ConfigureAwait(false);
                    return TypedResults.Json(s.Files.Keys.Order(StringComparer.Ordinal).ToList(), DraftJson.Default.ListString);
                }))
            .Produces<List<string>>(contentType: "application/json").WithSummary("The landscape files of the session, sorted");
        drafts.MapGet("/{id}/files/{**path}", (HttpContext http, string id, string path, DraftStore store, CancellationToken ct) =>
                Run(async () =>
                {
                    var s = await store.SnapshotAsync(id, ct).ConfigureAwait(false);
                    if (!s.Files.TryGetValue(path, out var text))
                    {
                        return new Problem(StatusCodes.Status404NotFound, "Source.NotFound", $"{path} is not a landscape file.");
                    }

                    http.Response.Headers.ETag = $"\"{s.Revision}\"";
                    return TypedResults.Text(text, "text/plain; charset=utf-8");
                }))
            .Produces<string>(contentType: "text/plain").WithSummary("A file of the session; the ETag is the revision to save against");
        drafts.MapPut("/{id}/files/{**path}", (HttpContext http, string id, string path, DraftStore store, CancellationToken ct) =>
                Run(async () =>
                {
                    using var reader = new StreamReader(http.Request.Body);
                    var text = await reader.ReadToEndAsync(ct).ConfigureAwait(false);
                    var baseRevision = http.Request.Headers.IfMatch.ToString().Trim('"', ' ', 'W', '/') is { Length: > 0 } b ? b : null;
                    var result = await store.SaveFileAsync(id, path, text, baseRevision, User(http), ct).ConfigureAwait(false);
                    return TypedResults.Json(result, DraftJson.Default.EditResponse);
                }))
            .AddEndpointFilter(AuthSetup.RequireEditor)
            .Accepts<string>("text/plain")
            .Produces<EditResponse>(contentType: "application/json")
            .Produces<FileConflict>(StatusCodes.Status409Conflict, "application/json")
            .WithSummary("Save a file (If-Match: the revision it was loaded at; others' changes are merged)");
        drafts.MapGet("/{id}/impact", (string id, DraftStore store, CancellationToken ct) =>
                Run(async () => TypedResults.Json(await store.ImpactAsync(id, ct).ConfigureAwait(false), DraftJson.Default.ImpactResponse)))
            .Produces<ImpactResponse>(contentType: "application/json")
            .WithSummary("What the session changes compared with main: changes, findings, security, affected systems, change risk");
        drafts.MapPost("/{id}/pull-request/preview", (string id, PullRequests.PullRequestService prs, SubmitDraft body, CancellationToken ct) =>
                Run(async () => TypedResults.Json(await prs.PreviewAsync(id, body, ct).ConfigureAwait(false), DraftJson.Default.PullRequestPreview)))
            .AddEndpointFilter(AuthSetup.RequireEditor)
            .Produces<PullRequestPreview>(contentType: "application/json")
            .WithSummary("What Save / PR would send: the title, the description (reason, impact, rollback) and the change risk");
        drafts.MapPost("/{id}/pull-request", (HttpContext http, string id, PullRequests.PullRequestService prs, SubmitDraft body, CancellationToken ct) =>
                Run(async () => TypedResults.Json(await prs.SubmitAsync(id, body, User(http), ct).ConfigureAwait(false), DraftJson.Default.DraftInfo)))
            .AddEndpointFilter(AuthSetup.RequireEditor)
            .Produces<DraftInfo>(contentType: "application/json")
            .WithSummary("Save / PR: push the branch and open (or update) the pull request; the session is then submitted");
        MapLanguage(drafts);
        drafts.MapGet("/{id}/events", Events).ExcludeFromDescription();
        return api;
    }

    /// <summary>
    /// The code editor's language service on a session (ADR-003 §5): the editor's unsaved text of one file with the session's
    /// other files. Nothing is changed, so the viewer role is enough.
    /// </summary>
    private static void MapLanguage(RouteGroupBuilder drafts)
    {
        var language = drafts.MapGroup("/{id}/language");
        language.MapPost("/complete", (string id, DraftStore store, LanguageRequest body, CancellationToken ct) =>
                WithFiles(id, store, body, files => TypedResults.Json(
                    Analysis.CodeEditor.LanguageService.Complete(files, body.Path, body.Text, body.Offset), DraftJson.Default.CompletionList), ct))
            .Produces<Analysis.CodeEditor.CompletionList>(contentType: "application/json")
            .WithSummary("Completion at the cursor: properties, values and the ids of the landscape's items");
        language.MapPost("/hover", (string id, DraftStore store, LanguageRequest body, CancellationToken ct) =>
                WithFiles(id, store, body, files => Analysis.CodeEditor.LanguageService.Hover(files, body.Path, body.Text, body.Offset) is { } hover
                    ? TypedResults.Json(hover, DraftJson.Default.HoverInfo)
                    : TypedResults.NoContent(), ct))
            .Produces<Analysis.CodeEditor.HoverInfo>(contentType: "application/json").Produces(StatusCodes.Status204NoContent)
            .WithSummary("What the word at the cursor is: a property, or the item a reference names");
        language.MapPost("/definition", (string id, DraftStore store, LanguageRequest body, CancellationToken ct) =>
                WithFiles(id, store, body, files => Analysis.CodeEditor.LanguageService.Definition(files, body.Path, body.Text, body.Offset) is { } at
                    ? TypedResults.Json(at, DraftJson.Default.SourceLocation)
                    : TypedResults.NoContent(), ct))
            .Produces<Analysis.CodeEditor.SourceLocation>(contentType: "application/json").Produces(StatusCodes.Status204NoContent)
            .WithSummary("Where the item named at the cursor is declared");
        language.MapPost("/check", (string id, DraftStore store, TimeProvider time, LanguageRequest body, CancellationToken ct) =>
                WithFiles(id, store, body, files => TypedResults.Json(
                    Analysis.CodeEditor.LanguageService.Check(files, body.Path, body.Text, DateOnly.FromDateTime(time.GetUtcNow().UtcDateTime)),
                    DraftJson.Default.ListFileProblem), ct))
            .Produces<List<Analysis.CodeEditor.FileProblem>>(contentType: "application/json")
            .WithSummary("Syntax errors and findings of the unsaved file, checked with the whole landscape");
    }

    private static Task<IResult> WithFiles(string id, DraftStore store, LanguageRequest body,
        Func<IReadOnlyDictionary<string, string>, IResult> handler, CancellationToken ct) =>
        Run(async () =>
        {
            if (string.IsNullOrWhiteSpace(body.Path) || !Language.LandscapeLoader.IsLandscapeFile(body.Path) || body.Path.Contains("..", StringComparison.Ordinal))
            {
                return new Problem(StatusCodes.Status400BadRequest, "Source.InvalidPath", $"{body.Path} is not a landscape file name.");
            }

            var snapshot = await store.SnapshotAsync(id, ct).ConfigureAwait(false);
            return handler(snapshot.Files);
        });

    private static AtlasUser User(HttpContext http) =>
        AtlasUser.From(http.User) ?? throw new DraftException(StatusCodes.Status401Unauthorized, "Auth.LoginRequired", "Log in to edit.");

    /// <summary>Runs a handler; a refused draft operation becomes its problem (or its conflict body).</summary>
    internal static async Task<IResult> Run(Func<Task<IResult>> handler)
    {
        try
        {
            return await handler().ConfigureAwait(false);
        }
        catch (DraftException e)
        {
            return ProblemOf(e);
        }
        catch (Sources.SourceException e)
        {
            return new Problem(StatusCodes.Status502BadGateway, "Git.Failed", e.Message);
        }
    }

    internal static IResult ProblemOf(DraftException e) => e.Body switch
    {
        FileConflict c => TypedResults.Json(c, DraftJson.Default.FileConflict, statusCode: e.Status),
        EditConflict c => TypedResults.Json(c, DraftJson.Default.EditConflict, statusCode: e.Status),
        _ => new Problem(e.Status, e.Code, e.Message),
    };

    /// <summary>Server-sent events of one draft: <c>changed</c>, <c>presence</c>, <c>status</c>. Holding it open is presence.</summary>
    private static async Task Events(HttpContext http, string id, DraftStore store, DraftEvents events, CancellationToken ct)
    {
        try
        {
            await store.GetAsync(id, ct).ConfigureAwait(false);
        }
        catch (DraftException e)
        {
            await ProblemOf(e).ExecuteAsync(http).ConfigureAwait(false);
            return;
        }

        http.Response.ContentType = "text/event-stream";
        http.Response.Headers.CacheControl = "no-cache";
        http.Response.Headers["X-Accel-Buffering"] = "no";
        var channel = System.Threading.Channels.Channel.CreateUnbounded<DraftEvent>();
        using var subscription = events.Subscribe(id, AtlasUser.From(http.User), e => channel.Writer.TryWrite(e));
        try
        {
            await http.Response.WriteAsync(": connected\n\n", ct).ConfigureAwait(false);
            await http.Response.Body.FlushAsync(ct).ConfigureAwait(false);
            while (!ct.IsCancellationRequested)
            {
                using var keepAlive = CancellationTokenSource.CreateLinkedTokenSource(ct);
                keepAlive.CancelAfter(TimeSpan.FromSeconds(25));
                try
                {
                    var e = await channel.Reader.ReadAsync(keepAlive.Token).ConfigureAwait(false);
                    var data = JsonSerializer.Serialize(e, DraftJson.Default.DraftEvent);
                    await http.Response.WriteAsync($"event: {e.Type}\ndata: {data}\n\n", ct).ConfigureAwait(false);
                }
                catch (OperationCanceledException) when (!ct.IsCancellationRequested)
                {
                    await http.Response.WriteAsync(": keep-alive\n\n", ct).ConfigureAwait(false);
                }

                await http.Response.Body.FlushAsync(ct).ConfigureAwait(false);
            }
        }
        catch (OperationCanceledException)
        {
        }
    }

    /// <summary><c>GET /api/auth</c>: the provider's settings for the web app's login, and who is logged in.</summary>
    internal static IResult Auth(HttpContext http, IOptions<AuthOptions> options, DraftStore drafts)
    {
        var o = options.Value;
        return TypedResults.Json(new AuthInfo
        {
            Provider = o.Provider,
            Authority = o.Enabled ? o.Authority : null,
            ClientId = o.Enabled ? o.ClientId : null,
            Scopes = o.Enabled ? o.Scopes : [],
            ProjectId = o.Provider == "zitadel" ? AuthSetup.Audience(o) : null,
            AllowHttp = o.Enabled && o.AllowHttp,
            User = AtlasUser.From(http.User),
            Roles = o.Enabled || http.User.Identity?.IsAuthenticated == true ? AtlasPolicies.RolesOf(http.User, o) : ["viewer"],
            Editing = drafts.Available,
            PullRequests = http.RequestServices.GetRequiredService<PullRequests.IPullRequestHost>().Name,
        }, DraftJson.Default.AuthInfo);
    }
}
