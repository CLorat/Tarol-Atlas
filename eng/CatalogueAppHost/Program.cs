// The catalogue as it runs in development (catalogue/README.md): Landscape.Host and the UI's dev server, started fresh on each
// run (the store is in memory; the example landscape is seeded before the host listens).
//   UI        http://localhost:5174   (Vite, /api proxied to the host; reloads on a change in catalogue/ui/src)
//   API       http://localhost:5081   (Development: every request is signed in as `dev`, roles viewer and editor)
// Port 5081, not the host's default 5080, so that the viewer's AppHost (eng/AppHost, Atlas on 5080) can run beside it.
// Before the first run: `pnpm install` in catalogue/ui (the @clorat packages need a read:packages token) and access to the
// Tarol NuGet feed of catalogue/net/nuget.config.
var builder = DistributedApplication.CreateBuilder(args);
var catalogue = Path.GetFullPath(Path.Combine(builder.AppHostDirectory, "..", "..", "catalogue"));

var api = builder.AddExecutable("landscape", "dotnet", Path.Combine(catalogue, "net"), "run", "--project", "Landscape.Host")
    .WithHttpEndpoint(port: 5081, name: "http", isProxied: false)
    .WithEnvironment("ASPNETCORE_ENVIRONMENT", "Development")
    .WithEnvironment("ASPNETCORE_URLS", "http://localhost:5081")
    .WithEnvironment("Catalogue__Seed", Path.Combine(catalogue, "seed", "example-landscape.json"))
    .WithHttpHealthCheck("/api/me");

builder.AddExecutable("catalogue-ui", "pnpm", Path.Combine(catalogue, "ui"), "dev")
    .WithHttpEndpoint(port: 5174, name: "http", isProxied: false)
    .WithEnvironment("CATALOGUE_API", "http://localhost:5081")
    .WaitFor(api);

builder.Build().Run();
