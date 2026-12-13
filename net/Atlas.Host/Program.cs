using Atlas;
using Atlas.Hosting;
using Tarol.Audit;
using Tarol.Changes;
using Tarol.Changes.AspNetCore;
using Tarol.Queries;
using Tarol.Search;
using Tarol.Security;

// Atlas's host (hand-written). In memory for now: the store and the read models start empty on every start, and the seed
// (seed/organisation.json) is loaded when Atlas:Seed names a file. Development signs every request in as Atlas:Dev and Staging
// as the fixed test user Atlas:TestUser (no identity provider yet, AtlasSignIn); other environments have no sign-in configured
// and refuse every call. The built app, when it is in wwwroot (the container image), is served from the same origin.
var builder = WebApplication.CreateSlimBuilder(args);
var tarol = builder.Services.AddTarol(Atlas.GeneratedModule.Module.With(new SecurityModule(AtlasSecurity.Map)))
    .UseInMemoryStore()
    .UseInMemoryReadModels()
    .AddProjections(p => p.AddModules())
    // the history of every item, field by field (in memory like the store)
    .AddAudit(a => a.Add<Organisation>().Add<Person>().Add<Site>().Add<Team>().Add<BusinessArea>().Add<BusinessProcess>().Add<Issue>().Add<InterestedParty>().Add<Requirement>().Add<Scope>().Add<Policy>().Add<ManagementRole>())
    .UseInMemoryAudit()
    // one search box over the organisation: the model's searchable aggregates (AtlasSearch), in memory like the store
    .AddSearch(s => s.AddAtlas())
    .UseInMemorySearch()
    // what is due (a policy past its review day): the model's findings, shown by the app as due, never as findings (D-13)
    .AddFindings(f => f.Add(AtlasFindings.Rules))
    .AddSecurity(roles => { })
    .AddEndpoints();
builder.Services.AddAtlasSignIn(builder.Environment, builder.Configuration);
// the history: who may read the organisation may read how it came to be (the model's roles have no policy of their own yet)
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
app.MapTarolSearch("/api/search");
// what is due, at /api/due (the app says "due", never "findings")
app.MapTarolFindings("/api/due");
// not in the OpenAPI document (a RequestDelegate endpoint): the app reads it untyped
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

if (app.Configuration["Atlas:Seed"] is { Length: > 0 } seed)
{
    await AtlasSeed.Run(app.Services, seed, AtlasSignIn.SeedTenant(app.Services), app.Lifetime.ApplicationStopping);
}

app.Run();
