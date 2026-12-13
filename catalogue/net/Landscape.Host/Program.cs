using Landscape;
using Landscape.Hosting;
using Tarol.Audit;
using Tarol.Changes;
using Tarol.Changes.AspNetCore;
using Tarol.Queries;
using Tarol.Sagas;
using Tarol.Search;
using Tarol.Security;

// The catalogue's host (hand-written). In memory for now: the store and the read models start empty on every start, and the
// example landscape is seeded when Catalogue:Seed names a file. Development signs every request in as Catalogue:Dev and Staging
// as the fixed test user Catalogue:TestUser (no identity provider yet, CatalogueSignIn); other environments have no sign-in
// configured and refuse every call. The built app, when it is in wwwroot (the container image), is served from the same origin.
var builder = WebApplication.CreateSlimBuilder(args);
var tarol = builder.Services.AddTarol(Landscape.GeneratedModule.Module.With(new SecurityModule(LandscapeSecurity.Map)))
    // reactions (D-56): a review campaign puts its systems under review when it starts and ends their reviews when it closes;
    // the outbox worker runs them shortly after the commit
    .WithReactions(Landscape.GeneratedReactions.Set)
    .UseInMemoryStore()
    .AddReactionWorker()
    .UseInMemoryReadModels()
    .AddProjections(p => p.AddModules())
    // the history of every item, field by field (in memory like the store): every aggregate, so My landscape (D-45) sees
    // the changes to a team's items and the landscape-wide activity feed (E-14, D-58) misses no kind of change
    .AddAudit(a => a
        .Add<Account>().Add<Certificate>().Add<ClientNetwork>().Add<Component>().Add<ComplianceRegime>()
        .Add<DataRetention>().Add<Device>().Add<DeviceConnection>().Add<Framework>().Add<HaGroup>().Add<Landscape.Host>()
        .Add<IdentityProvider>().Add<Interface>().Add<Link>().Add<MaintenanceWindow>().Add<NetworkDevice>().Add<Note>()
        .Add<Person>().Add<ReviewCampaign>().Add<Segment>().Add<SignIn>().Add<Site>().Add<SiteConnection>()
        .Add<SoftwareSystem>().Add<Subsystem>().Add<Team>().Add<Vendor>().Add<WirelessNetwork>())
    .UseInMemoryAudit()
    // one search box over the landscape: the model's searchable aggregates (LandscapeSearch), in memory like the store
    .AddSearch(s => s.AddLandscape())
    .UseInMemorySearch()
    .AddSecurity(roles => { })
    .AddEndpoints();
builder.Services.AddLandscapeRules();
builder.Services.AddCatalogueSignIn(builder.Environment, builder.Configuration);
// the history: who may read the landscape may read how it came to be (the model's roles have no policy of their own yet)
builder.Services.AddAuthorization(o => o.AddPolicy("history", p => p.RequireRole("viewer", "editor")));
builder.Services.AddOpenApi(o => tarol.Modules.ConfigureOpenApi(o));

var app = builder.Build();
if (Directory.Exists(app.Environment.WebRootPath))
{
    // the app's routes are hash routes (#/map) and its assets relative: index.html and the files are all it needs
    app.UseDefaultFiles();
    app.UseStaticFiles();
}
app.UseAuthentication();
app.UseAuthorization();
app.MapOpenApi();
app.MapModules();
app.MapTarolMe("/api/me");
app.MapTarolSearch("/api/search");
// not in the OpenAPI document (a RequestDelegate endpoint): the app reads it untyped, see ui/src/lib/history.ts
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

if (app.Configuration["Catalogue:Seed"] is { Length: > 0 } seed)
{
    await LandscapeSeed.Run(app.Services, seed, CatalogueSignIn.SeedTenant(app.Services), app.Lifetime.ApplicationStopping);
}

app.Run();
