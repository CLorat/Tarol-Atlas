using System.Diagnostics;

// Atlas on one machine (docs/development.md). Start it with `dotnet run --project eng/AppHost` (or F5, or `aspire run`);
// the Aspire dashboard (http://localhost:18888) shows every resource and its logs.
//
//   --login true (default)  login and editing as in production (ADR-003): PostgreSQL and Zitadel as containers (needs Docker),
//                           the Zitadel setup (project, roles viewer and editor, the web app, test users), a local git repository
//                           seeded with the landscape, and Atlas with Zitadel and editing on.
//   --login false           no containers and no Docker: Atlas reads the landscape folder itself and reloads on every change;
//                           no login, read-only.
//   --landscape <folder>    the landscape to show (default: examples/webshop-fra1; relative to the repository). With login it is copied into the repository;
//                           without, Atlas reads it in place, so editing the files there updates the viewer.
//   (the profile no-login sets the variable login=false, not an argument: `dotnet run -- …` replaces a profile's arguments)
//   --ui false              no Vite dev server (the automated check, eng/apphost.sh, uses the built web app).
//
//   web app    http://localhost:5173        (Vite with hot reload, proxies /api and /tarol to Atlas)
//   Atlas      http://localhost:5080        (the API, and the web app as `pnpm build` wrote it, if it did)
//   Zitadel    http://localhost:8080        (users and passwords in <temp>/tarol-atlas-dev/zitadel/users.txt)
//   repository <temp>/tarol-atlas-dev/landscape.git  (clone it to see the session branches)
// Everything starts fresh on each run; nothing is kept between runs.
var builder = DistributedApplication.CreateBuilder(args);
var login = !string.Equals(builder.Configuration["login"], "false", StringComparison.OrdinalIgnoreCase);
var withUi = !string.Equals(builder.Configuration["ui"], "false", StringComparison.OrdinalIgnoreCase);
var repoRoot = Path.GetFullPath(Path.Combine(builder.AppHostDirectory, "..", ".."));
// a relative folder is relative to the repository: `dotnet run` and F5 start the AppHost in eng/AppHost
var landscape = Path.GetFullPath(builder.Configuration["landscape"] is { Length: > 0 } l ? l : Path.Combine("examples", "webshop-fra1"), repoRoot);
if (!Directory.Exists(landscape))
{
    throw new DirectoryNotFoundException(
        $"--landscape: {landscape} does not exist. Give a folder with .atlas files, absolute or relative to {repoRoot}, " +
        "or leave --landscape out for the example (examples/webshop-fra1).");
}

var root = Path.Combine(Path.GetTempPath(), "tarol-atlas-dev");
DeleteTree(root);

var atlas = builder.AddProject<Projects.Tarol_Atlas_Server>("atlas", launchProfileName: null)
    .WithHttpEndpoint(port: 5080, name: "http", isProxied: false)
    // the web app as `pnpm build` writes it (src/Tarol.Atlas.Server/wwwroot); a build copies it next to the binary only on publish
    .WithArgs("--contentRoot", Path.Combine(repoRoot, "src", "Tarol.Atlas.Server"))
    .WithEnvironment("Atlas__DataDirectory", Path.Combine(root, "data"));

if (login)
{
    var zitadelDir = Directory.CreateDirectory(Path.Combine(root, "zitadel")).FullName;
    if (!OperatingSystem.IsWindows())
    {
        File.SetUnixFileMode(zitadelDir, (UnixFileMode)0x1FF);   // the container's user writes the admin token here
    }

    var repository = SeedRepository(root, landscape);
    var pg = builder.AddPostgres("postgres");
    var zitadel = builder.AddContainer("zitadel", "ghcr.io/zitadel/zitadel", "v4.20.3")
        .WithArgs("start-from-init", "--masterkey", "MasterkeyNeedsToHave32Characters", "--tlsMode", "disabled")
        .WithHttpEndpoint(port: 8080, targetPort: 8080, name: "http", isProxied: false)   // the issuer is http://localhost:8080
        .WithHttpHealthCheck("/debug/ready")
        .WithBindMount(zitadelDir, "/out")
        .WithEnvironment("ZITADEL_DATABASE_POSTGRES_HOST", pg.Resource.Name)
        .WithEnvironment("ZITADEL_DATABASE_POSTGRES_PORT", "5432")
        .WithEnvironment("ZITADEL_DATABASE_POSTGRES_DATABASE", "zitadel")
        .WithEnvironment("ZITADEL_DATABASE_POSTGRES_USER_USERNAME", "zitadel")
        .WithEnvironment("ZITADEL_DATABASE_POSTGRES_USER_PASSWORD", "zitadel")
        .WithEnvironment("ZITADEL_DATABASE_POSTGRES_USER_SSL_MODE", "disable")
        .WithEnvironment("ZITADEL_DATABASE_POSTGRES_ADMIN_USERNAME", "postgres")
        .WithEnvironment("ZITADEL_DATABASE_POSTGRES_ADMIN_PASSWORD", pg.Resource.PasswordParameter)
        .WithEnvironment("ZITADEL_DATABASE_POSTGRES_ADMIN_SSL_MODE", "disable")
        .WithEnvironment("ZITADEL_EXTERNALSECURE", "false")
        .WithEnvironment("ZITADEL_EXTERNALDOMAIN", "localhost")
        .WithEnvironment("ZITADEL_EXTERNALPORT", "8080")
        .WithEnvironment("ZITADEL_FIRSTINSTANCE_ORG_MACHINE_MACHINE_USERNAME", "admin-sa")
        .WithEnvironment("ZITADEL_FIRSTINSTANCE_ORG_MACHINE_MACHINE_NAME", "admin-sa")
        .WithEnvironment("ZITADEL_FIRSTINSTANCE_ORG_MACHINE_PAT_EXPIRATIONDATE", "2030-01-01T00:00:00Z")
        .WithEnvironment("ZITADEL_FIRSTINSTANCE_PATPATH", "/out/admin.pat")
        .WaitFor(pg);

    // the web app's origins become the login's redirect URIs: the server's and Vite's
    var setup = builder.AddProject<Projects.Tarol_Atlas_ZitadelSetup>("zitadel-setup")
        .WithArgs("http://localhost:8080", zitadelDir, "http://localhost:5080", "http://localhost:5173")
        .WaitFor(zitadel);

    atlas
        .WithEnvironment("Atlas__Source__Repository", repository)
        .WithEnvironment("Atlas__Source__PollInterval", "00:00:10")
        .WithEnvironment("Atlas__Auth__Provider", "zitadel")
        .WithEnvironment("Atlas__Auth__Authority", "http://localhost:8080")
        .WithEnvironment("Atlas__Auth__AllowHttp", "true")
        .WithEnvironment("Atlas__Auth__ProjectFile", Path.Combine(zitadelDir, "project.txt"))
        // read when the server starts, that is after the setup has completed and written the client id
        .WithEnvironment(ctx => ctx.EnvironmentVariables["Atlas__Auth__ClientId"] = File.ReadAllText(Path.Combine(zitadelDir, "web.txt")).Trim())
        .WaitForCompletion(setup);
}
else
{
    atlas.WithEnvironment("Atlas__Source__Path", landscape);
}

if (withUi)
{
    // `pnpm install` once in ui/ (it needs NODE_AUTH_TOKEN for GitHub Packages, docs/development.md); then `pnpm dev`. The
    // port is fixed: it is a redirect URI of the login, and vite.config.ts proxies /api and /tarol to Atlas on 5080.
    builder.AddViteApp("ui", Path.Combine(repoRoot, "ui"))
        .WithPnpm(install: false)
        .WithEndpoint("http", e =>
        {
            e.Port = 5173;
            e.IsProxied = false;
        })
        .WithEnvironment("ATLAS_API", "http://localhost:5080")
        .WaitFor(atlas);
}

builder.Build().Run();

// A bare repository with the landscape as its first commit on main: the server clones it and edit sessions push branches to it.
static string SeedRepository(string root, string landscape)
{
    var work = Directory.CreateDirectory(Path.Combine(root, "seed")).FullName;
    // with its folders (apps/, servers/, vendors/ …: docs/language/layout.md); not a .git folder of its own
    foreach (var file in Directory.GetFiles(landscape, "*", SearchOption.AllDirectories)
        .Where(f => !Path.GetRelativePath(landscape, f).Split(Path.DirectorySeparatorChar).Contains(".git")))
    {
        var target = Path.Combine(work, Path.GetRelativePath(landscape, file));
        Directory.CreateDirectory(Path.GetDirectoryName(target)!);
        File.Copy(file, target);
    }

    var bare = Path.Combine(root, "landscape.git");
    Git(work, "init", "-q", "-b", "main");
    Git(work, "-c", "user.name=Atlas", "-c", "user.email=atlas@localhost", "add", "-A");
    Git(work, "-c", "user.name=Atlas", "-c", "user.email=atlas@localhost", "commit", "-q", "-m", "The example landscape");
    Git(root, "clone", "-q", "--bare", work, bare);
    DeleteTree(work);
    return bare;
}

// git marks its object files read-only, and on Windows Directory.Delete refuses read-only files
static void DeleteTree(string dir)
{
    if (!Directory.Exists(dir))
    {
        return;
    }

    try
    {
        foreach (var file in Directory.EnumerateFiles(dir, "*", SearchOption.AllDirectories))
        {
            File.SetAttributes(file, FileAttributes.Normal);
        }

        Directory.Delete(dir, recursive: true);
    }
    catch (Exception e) when (e is IOException or UnauthorizedAccessException)
    {
        throw new InvalidOperationException(
            $"Cannot delete {dir} from the last run: a process of it still uses a file there (Atlas, or the zitadel container). " +
            "Stop it and run again.", e);
    }
}

static void Git(string dir, params string[] args)
{
    var start = new ProcessStartInfo("git") { WorkingDirectory = dir, RedirectStandardError = true };
    foreach (var a in args)
    {
        start.ArgumentList.Add(a);
    }

    using var p = Process.Start(start)!;
    var error = p.StandardError.ReadToEnd();
    p.WaitForExit();
    if (p.ExitCode != 0)
    {
        throw new InvalidOperationException($"git {string.Join(' ', args)}: {error}");
    }
}
