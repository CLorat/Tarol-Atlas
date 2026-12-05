using Landscape;
using Landscape.Host;
using Tarol.Changes;
using Tarol.Changes.AspNetCore;
using Tarol.Queries;
using Tarol.Security;

// The catalogue's host (hand-written). In memory for now: the store and the read models start empty on every start, and the
// example landscape is seeded when Catalogue:Seed names a file. Development signs every request in as Catalogue:Dev
// (no identity provider yet); other environments have no sign-in configured and refuse every call.
var builder = WebApplication.CreateSlimBuilder(args);
var tarol = builder.Services.AddTarol(Landscape.GeneratedModule.Module.With(new SecurityModule(LandscapeSecurity.Map)))
    .UseInMemoryStore()
    .UseInMemoryReadModels()
    .AddProjections(p => p.AddModules())
    .AddSecurity(roles => { })
    .AddEndpoints();
builder.Services.AddLandscapeRules();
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
builder.Services.AddAuthorization();
builder.Services.AddOpenApi(o => tarol.Modules.ConfigureOpenApi(o));

var app = builder.Build();
app.UseAuthentication();
app.UseAuthorization();
app.MapOpenApi();
app.MapModules();
app.MapTarolMe("/api/me");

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
