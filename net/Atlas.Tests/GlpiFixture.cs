using System.Security.Cryptography;
using System.Text.RegularExpressions;
using Atlas.Hosting.Glpi;
using DotNet.Testcontainers.Builders;
using DotNet.Testcontainers.Containers;
using DotNet.Testcontainers.Networks;
using Testcontainers.MariaDb;

namespace Atlas.Tests;

/// <summary>
/// A GLPI 12 with MariaDB in containers, set up without a browser as <c>deploy/glpi/README.md</c> describes (D-44 … D-46):
/// the image's entrypoint installs the database, <c>install-fields.sh</c> installs the Fields plugin from the archive
/// <c>fields.version</c> pins (downloaded here and checked, as <c>fetch-fields.sh</c> does), and <c>provision.php</c> turns
/// both APIs on and creates the API user, its profile, the OAuth and API clients and the Atlas id field.
/// <see cref="Client"/> signs in as Atlas does. The images are the ones <c>deploy/glpi/compose.yml</c> pins, read from that
/// file. Every secret is made up for this run.
/// </summary>
public sealed partial class GlpiFixture : IAsyncLifetime
{
    private const string ApiUser = "atlas-sync";
    private readonly string apiPassword = Secret();
    private readonly string clientSecret = Secret();
    private readonly string clientId = "atlas-" + Secret();
    private readonly List<HttpClient> https = [];
    private readonly List<GlpiClient> clients = [];
    private INetwork? network;
    private MariaDbContainer? database;
    private IContainer? glpi;
    private Uri? url;

    /// <summary>The Super-Admin <c>glpi</c>'s password (it may set up Fields, but not write the Atlas id).</summary>
    public string AdminPassword { get; } = Secret();

    /// <summary>Atlas's client: the API user <c>atlas-sync</c> with Atlas's OAuth client.</summary>
    public GlpiClient Client { get; private set; } = null!;

    /// <summary>How Atlas signs in; tests change a part (another user, a wrong secret) for a client of their own.</summary>
    public GlpiOptions Options => new(url ?? throw new InvalidOperationException("GLPI has not started"), clientId, clientSecret, ApiUser, apiPassword);

    /// <summary>A client of its own for <paramref name="options"/>, ended with the fixture.</summary>
    public GlpiClient Connect(GlpiOptions options)
    {
        var http = new HttpClient();
        https.Add(http);
        var client = new GlpiClient(http, options);
        clients.Add(client);
        return client;
    }

    public async ValueTask InitializeAsync()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        TestImages.UseMirror();
        var images = Images();
        var archive = await FieldsArchive(cancellationToken);
        var databasePassword = Secret();
        var glpiFolder = Path.Combine(Root(), "deploy", "glpi");
        network = new NetworkBuilder().Build();
        database = new MariaDbBuilder(images["mariadb"])
            .WithNetwork(network)
            .WithNetworkAliases("mariadb")
            .WithDatabase("glpi")
            .WithUsername("glpi")
            .WithPassword(databasePassword)
            .Build();
        var builder = new ContainerBuilder(images["glpi"])
            .WithNetwork(network)
            .WithEnvironment("GLPI_DB_HOST", "mariadb")
            .WithEnvironment("GLPI_DB_PORT", "3306")
            .WithEnvironment("GLPI_DB_NAME", "glpi")
            .WithEnvironment("GLPI_DB_USER", "glpi")
            .WithEnvironment("GLPI_DB_PASSWORD", databasePassword)
            .WithResourceMapping(File.ReadAllBytes(archive), FilePath.Of("/opt/atlas/fields.tar.bz2"))
            .WithPortBinding(80, assignRandomHostPort: true)
            // the entrypoint installs the database before Apache starts: the start page answers once GLPI is installed
            .WithWaitStrategy(Wait.ForUnixContainer().UntilHttpRequestIsSucceeded(r => r.ForPort(80).ForPath("/")));
        foreach (var file in new[] { "provision.php", "install-fields.sh", "fields.version" })
            builder = builder.WithResourceMapping(FilePath.Of(Path.Combine(glpiFolder, file)), DirectoryPath.Of("/opt/atlas/"));
        glpi = builder.Build();

        await network.CreateAsync(cancellationToken);
        await database.StartAsync(cancellationToken);
        await glpi.StartAsync(cancellationToken);

        await Run(["bash", "/opt/atlas/install-fields.sh"], cancellationToken);
        await Run(
            [
                "env",
                "GLPI_ADMIN_PASSWORD=" + AdminPassword,
                "ATLAS_API_USER=" + ApiUser,
                "ATLAS_API_PASSWORD=" + apiPassword,
                "ATLAS_API_CLIENT_ID=" + clientId,
                "ATLAS_API_CLIENT_SECRET=" + clientSecret,
                "php", "/opt/atlas/provision.php",
            ],
            cancellationToken);

        url = new Uri($"http://{glpi.Hostname}:{glpi.GetMappedPublicPort(80)}/");
        Client = Connect(Options);
    }

    public async ValueTask DisposeAsync()
    {
        foreach (var client in clients)
        {
            try
            {
                await client.DisposeAsync();
            }
            catch (HttpRequestException)
            {
                // GLPI is going away with the fixture: a session left open dies with it
            }
        }
        foreach (var http in https)
            http.Dispose();
        if (glpi is not null)
            await glpi.DisposeAsync();
        if (database is not null)
            await database.DisposeAsync();
        if (network is not null)
            await network.DisposeAsync();
    }

    private async Task Run(IList<string> command, CancellationToken cancellationToken)
    {
        var result = await glpi!.ExecAsync(command, cancellationToken);
        if (result.ExitCode != 0)
            throw new InvalidOperationException($"{command[^1]} failed ({result.ExitCode}): {result.Stdout}{result.Stderr}");
    }

    // the test classes that use the fixture start it in parallel; one of them downloads, the others wait and find the file
    private static readonly SemaphoreSlim Download = new(1, 1);

    /// <summary>The Fields archive <c>fields.version</c> pins, downloaded once per machine and checked like fetch-fields.sh.</summary>
    private static async Task<string> FieldsArchive(CancellationToken cancellationToken)
    {
        await Download.WaitAsync(cancellationToken);
        try
        {
            return await FieldsArchiveAlone(cancellationToken);
        }
        finally
        {
            Download.Release();
        }
    }

    private static async Task<string> FieldsArchiveAlone(CancellationToken cancellationToken)
    {
        var pin = File.ReadAllLines(Path.Combine(Root(), "deploy", "glpi", "fields.version"))
            .Where(line => line.Contains('=', StringComparison.Ordinal) && !line.StartsWith('#'))
            .Select(line => line.Split('=', 2))
            .ToDictionary(parts => parts[0], parts => parts[1]);
        var file = Path.Combine(Path.GetTempPath(), $"atlas-glpi-fields-{pin["FIELDS_VERSION"]}.tar.bz2");
        if (!File.Exists(file) || Sha256(file) != pin["FIELDS_SHA256"])
        {
            using var http = new HttpClient();
            var bytes = await http.GetByteArrayAsync(new Uri(pin["FIELDS_URL"]), cancellationToken);
            await File.WriteAllBytesAsync(file + ".part", bytes, cancellationToken);
            File.Move(file + ".part", file, overwrite: true);
        }
        return Sha256(file) == pin["FIELDS_SHA256"]
            ? file
            : throw new InvalidOperationException($"{pin["FIELDS_URL"]} is not the archive deploy/glpi/fields.version pins");
    }

    private static string Sha256(string file)
    {
        using var stream = File.OpenRead(file);
        return Convert.ToHexStringLower(SHA256.HashData(stream));
    }

    private static string Secret() => Convert.ToHexStringLower(RandomNumberGenerator.GetBytes(16));

    /// <summary>The images deploy/glpi/compose.yml pins, by service name.</summary>
    private static Dictionary<string, string> Images()
    {
        var compose = File.ReadAllText(Path.Combine(Root(), "deploy", "glpi", "compose.yml"));
        var images = ImageLine().Matches(compose).ToDictionary(m => m.Groups["service"].Value, m => m.Groups["image"].Value);
        if (!images.ContainsKey("glpi") || !images.ContainsKey("mariadb"))
            throw new InvalidOperationException("deploy/glpi/compose.yml names no image for glpi or mariadb");
        return images;
    }

    [GeneratedRegex(@"^  (?<service>[a-z]+):\r?\n    image: (?<image>\S+)", RegexOptions.Multiline)]
    private static partial Regex ImageLine();

    private static string Root()
    {
        var directory = new DirectoryInfo(AppContext.BaseDirectory);
        while (directory is not null && !File.Exists(Path.Combine(directory.FullName, "tarol.json")))
            directory = directory.Parent;
        return directory?.FullName ?? throw new InvalidOperationException("tarol.json not found above " + AppContext.BaseDirectory);
    }
}
