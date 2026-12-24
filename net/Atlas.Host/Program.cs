using Atlas;
using Atlas.Hosting;
using Atlas.Hosting.Glpi;
using Tarol.Audit;
using Tarol.Changes;
using Tarol.Changes.AspNetCore;
using Tarol.Queries;
using Tarol.Search;
using Tarol.Kernel;
using Tarol.Operations;
using Tarol.Security;
using Tarol.StronglyTypedId;

// Atlas's host (hand-written). With ConnectionStrings:Atlas the data is kept in PostgreSQL; without it in memory in Development
// or with Atlas:InMemory, and anywhere else the host refuses to start (AtlasStorage, D-15, D-129);
// the seed (seed/organisation.json, through the generated AtlasSeed) is loaded when Atlas:Seed names a file and the store is still empty. Development signs every request in as Atlas:Dev and Staging
// as the fixed test user Atlas:TestUser (no identity provider yet, AtlasSignIn); other environments have no sign-in configured
// and refuse every call. The built app, when it is in wwwroot (the container image), is served from the same origin.
var builder = WebApplication.CreateSlimBuilder(args);
var database = builder.Configuration.GetConnectionString(AtlasStorage.ConnectionName);
// D-129: in memory outside Development only when the installation says so, or for the OpenAPI document, which is written
// from a host that keeps nothing (`pnpm api:generate` runs it without an environment). The GLPI clean-up is not excepted:
// it compares GLPI with what Atlas holds, and an empty in-memory Atlas holds nothing
var inMemory = builder.Configuration.GetValue(AtlasStorage.InMemorySetting, false) || args is ["openapi", _];
var tarol = builder.Services.AddTarol(Atlas.GeneratedModule.Module.With(new SecurityModule(AtlasSecurity.Map)))
    .UseAtlasStore(database, builder.Environment, inMemory)
    // D-78: at most this many projection batches at once, so a feed NOTIFY waking all projections borrows this many of the
    // pool's 50 connections (D-71), not one each (upstream suggestion 74); the number can be set for a measurement
    .AddProjections(p => p.AddModules().MaxConcurrentBatches(
        builder.Configuration.GetValue("Atlas:Projections:MaxConcurrentBatches", AtlasStorage.MaxConcurrentBatches)))
    // the history of every item, field by field (AtlasAudit)
    .AddAudit(AtlasAudit.Aggregates)
    // one search box over the organisation: the model's searchable aggregates (AtlasSearch)
    // AddAtlas counts the index version from tarol.lock.json (Tarol 0.8.0-beta.2). The one step by hand: the index of an
    // installation older than that count was built as version 1 with other searchable members than the lock's first entry,
    // so the host's index starts one above it and is built anew once. Never set the version (=): that drops the counted steps
    .AddSearch(s => s.AddAtlas().Version += AtlasStorage.SearchIndexesBeforeTheCount)
    // the history and the search index where the store is
    .UseAtlasIndexes()
    // what is due (a policy past its review day): the model's findings, shown by the app as due, never as findings (D-13)
    .AddFindings(f => f.Add(AtlasFindings.Rules))
    .AddSecurity(roles => { })
    // the sync to GLPI: a requested run is carried out by an effect after its commit (AtlasGlpi, D-47)
    .AddAtlasGlpi(builder.Configuration)
    // /health/live and /health/ready (MapTarolHealth), anonymous whatever the sign-in: the image's health check (D-119)
    .AddOperations()
    .AddEndpoints()
    // Entra ID where Atlas:EntraId is configured (D-78), else the sign-in by environment as before; after AddEndpoints, as
    // Entra sets the HTTP entries' actor rule
    .AddAtlasSignIn(builder.Environment, builder.Configuration);
// the history: who may read the organisation may read how it came to be (the model's roles have no policy of their own yet);
// the app offers the history to the same roles (ui/src/lib/history.ts, historyReaders: change both together, D-132)
builder.Services.AddAuthorization(o => o.AddPolicy("history", p => p.RequireRole("viewer", "editor")));
builder.Services.AddOpenApi(o => tarol.Modules.ConfigureOpenApi(o));

var app = builder.Build();
if (Directory.Exists(app.Environment.WebRootPath))
{
    // the app's routes are hash routes (#/sites) and its assets relative: index.html and the files are all it needs
    app.UseDefaultFiles();
    app.UseStaticFiles();
}
app.UseAuthentication();
app.UseAuthorization();
app.MapOpenApi();
app.MapModules();
app.MapTarolMe("/api/me");
// D-119: anonymous, so the image's health check passes with Entra ID on and off; the host listens only once the seed is in
app.MapTarolHealth();
// how the app signs in: Entra ID's ids when configured (D-78), else nothing (the app calls the API as before)
app.MapAtlasSignIn();
app.MapTarolSearch("/api/search");
// what is due, at /api/due (the app says "due", never "findings")
app.MapTarolFindings("/api/due");
// the change log of every item, in the OpenAPI document as the list TarolAudit: the detail pages show it (D-132)
app.MapAudit("/api/history", "history");

if (args is ["openapi", var file])
{
    app.Urls.Add("http://127.0.0.1:0");
    await app.StartAsync();
    using var http = new HttpClient { BaseAddress = new Uri(app.Urls.First()) };
    // the listening port is random: without the servers entry the document is the same on every run
    var document = System.Text.Json.Nodes.JsonNode.Parse(await http.GetStringAsync("/openapi/v1.json"))!.AsObject();
    document.Remove("servers");
    await File.WriteAllTextAsync(file, document.ToJsonString(new System.Text.Json.JsonSerializerOptions { WriteIndented = true }) + "\n");
    await app.StopAsync();
    return;
}

if (args is [GlpiCleanupCommand.Name, ..])
{
    // D-94: GLPI cleared of what an earlier Atlas wrote, run beside the running host (tarol-deploy's
    // stacks/atlas/glpi-cleanup.sh); nothing is started, the seed is not looked at
    Environment.ExitCode = await GlpiCleanupCommand.Run(app.Services, args, Console.Out, CancellationToken.None);
    return;
}

if (app.Configuration["Atlas:Seed"] is { Length: > 0 } seed)
{
    // before the host listens, so /health/ready (and /api/me) answering means the data is in; into an empty store only, so a restart or a new
    // image keeps what was entered
    if (!await AtlasSeed.RunIfEmpty(app.Services, seed, (Id<ITenant>)AtlasSignIn.SeedTenant(app.Services), app.Lifetime.ApplicationStopping))
        app.Logger.LogInformation("The store holds data; the seed {Seed} is not loaded", seed);
}

app.Run();
