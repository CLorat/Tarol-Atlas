using Landscape;
using Landscape.Host;
using Tarol.Audit;
using Tarol.Changes;
using Tarol.Changes.AspNetCore;
using Tarol.Messaging.SignalR;
using Tarol.Queries;
using Tarol.Search;
using Tarol.Security;

// The catalogue's host (hand-written). In memory for now: the store and the read models start empty on every start, and the
// example landscape is seeded when Catalogue:Seed names a file. Development signs every request in as Catalogue:Dev
// (no identity provider yet); other environments have no sign-in configured and refuse every call.
var builder = WebApplication.CreateSlimBuilder(args);
var tarol = builder.Services.AddTarol(Landscape.GeneratedModule.Module.With(new SecurityModule(LandscapeSecurity.Map)))
    .UseInMemoryStore()
    .UseInMemoryReadModels()
    .AddProjections(p => p.AddModules())
    // the history of every item: each event of the four aggregates, field by field (in memory like the store)
    .AddAudit(a => a.Add<SoftwareSystem>().Add<Component>().Add<Link>().Add<Framework>().Add<Account>().Add<Certificate>().Add<Vendor>())
    .UseInMemoryAudit()
    // the findings of the model (model/findings.tarol), read at query time; today is UTC, as the UI reads it
    .AddFindings(f => f.Add(LandscapeFindings.Rules))
    // one search box over the landscape: the model's searchable aggregates (LandscapeSearch), in memory like the store
    .AddSearch(s => s.AddLandscape())
    .UseInMemorySearch()
    .AddSecurity(roles => { })
    .AddEndpoints();
builder.Services.AddLandscapeRules();
// findings changed, pushed to the browser (landscape.findings-changed, at most once a second per tenant) when a list a
// finding reads was written: the app reads the landscape again without a reload. It carries no row data, so every signed-in
// user may subscribe.
builder.Services.AddUiEvents("landscape", LandscapeJson.Default, e =>
{
    e.FindingsChanged();
    e.Rules.Subscribe("landscape.findings-changed");
});
if (builder.Environment.IsDevelopment())
{
    builder.Services.AddOptions<DevelopmentSignInOptions>(DevelopmentSignIn.SchemeName).Bind(builder.Configuration.GetSection("Catalogue:Dev"));
    builder.Services.AddAuthentication(DevelopmentSignIn.SchemeName)
        .AddScheme<DevelopmentSignInOptions, DevelopmentSignIn>(DevelopmentSignIn.SchemeName, _ => { });
}
else
{
    builder.Services.AddAuthentication();
}
// the history: who may read the landscape may read how it came to be (the model's roles have no policy of their own yet)
builder.Services.AddAuthorization(o => o.AddPolicy("history", p => p.RequireRole("viewer", "editor")));
builder.Services.AddOpenApi(o => tarol.Modules.ConfigureOpenApi(o));

var app = builder.Build();
app.UseAuthentication();
app.UseAuthorization();
app.MapOpenApi();
app.MapModules();
app.MapTarolMe("/api/me");
app.MapTarolFindings("/api/findings");
app.MapTarolSearch("/api/search");
app.MapMessageHub();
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
    var tenant = app.Configuration["Catalogue:Dev:Tenant"] ?? DevelopmentSignInOptions.DefaultTenant;
    await LandscapeSeed.Run(app.Services, seed, Guid.Parse(tenant), app.Lifetime.ApplicationStopping);
}

app.Run();
