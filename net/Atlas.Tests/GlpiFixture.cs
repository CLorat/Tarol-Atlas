using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text.RegularExpressions;
using DotNet.Testcontainers.Builders;
using DotNet.Testcontainers.Containers;
using DotNet.Testcontainers.Networks;
using Testcontainers.MariaDb;

namespace Atlas.Tests;

/// <summary>
/// A GLPI 12 with MariaDB in containers, set up without a browser as <c>deploy/glpi/README.md</c> describes (D-44): the
/// image's entrypoint installs the database, <c>deploy/glpi/provision.php</c> turns the high-level API on and creates the API
/// user and the OAuth client, and <see cref="Api"/> signs in with them (password grant) and pins API version 3.0. The images
/// are the ones <c>deploy/glpi/compose.yml</c> pins, read from that file. Every secret is made up for this run.
/// </summary>
public sealed partial class GlpiFixture : IAsyncLifetime
{
    private const string ApiUser = "atlas-sync";
    private readonly string apiPassword = Secret();
    private readonly string clientSecret = Secret();
    private INetwork? network;
    private MariaDbContainer? database;
    private IContainer? glpi;
    private HttpClient? api;

    /// <summary>The OAuth client's id for Atlas.</summary>
    public string ClientId { get; } = "atlas-" + Secret();

    /// <summary>GLPI's high-level API, version 3.0, signed in as the API user.</summary>
    public HttpClient Api => api ?? throw new InvalidOperationException("GLPI has not started");

    /// <summary>The root of GLPI's high-level API (<c>…/api.php/</c>), for requests without a version or a token.</summary>
    public Uri ApiRoot { get; private set; } = new("http://localhost/");

    public async ValueTask InitializeAsync()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var images = Images();
        var databasePassword = Secret();
        network = new NetworkBuilder().Build();
        database = new MariaDbBuilder(images["mariadb"])
            .WithNetwork(network)
            .WithNetworkAliases("mariadb")
            .WithDatabase("glpi")
            .WithUsername("glpi")
            .WithPassword(databasePassword)
            .Build();
        glpi = new ContainerBuilder(images["glpi"])
            .WithNetwork(network)
            .WithEnvironment("GLPI_DB_HOST", "mariadb")
            .WithEnvironment("GLPI_DB_PORT", "3306")
            .WithEnvironment("GLPI_DB_NAME", "glpi")
            .WithEnvironment("GLPI_DB_USER", "glpi")
            .WithEnvironment("GLPI_DB_PASSWORD", databasePassword)
            .WithResourceMapping(FilePath.Of(Path.Combine(Root(), "deploy", "glpi", "provision.php")), DirectoryPath.Of("/opt/atlas/"))
            .WithPortBinding(80, assignRandomHostPort: true)
            // the entrypoint installs the database before Apache starts: the start page answers once GLPI is installed
            .WithWaitStrategy(Wait.ForUnixContainer().UntilHttpRequestIsSucceeded(r => r.ForPort(80).ForPath("/")))
            .Build();

        await network.CreateAsync(cancellationToken);
        await database.StartAsync(cancellationToken);
        await glpi.StartAsync(cancellationToken);

        var provision = await glpi.ExecAsync(
            [
                "env",
                "GLPI_ADMIN_PASSWORD=" + Secret(),
                "ATLAS_API_USER=" + ApiUser,
                "ATLAS_API_PASSWORD=" + apiPassword,
                "ATLAS_API_CLIENT_ID=" + ClientId,
                "ATLAS_API_CLIENT_SECRET=" + clientSecret,
                "php", "/opt/atlas/provision.php",
            ],
            cancellationToken);
        if (provision.ExitCode != 0)
            throw new InvalidOperationException($"provision.php failed ({provision.ExitCode}): {provision.Stdout}{provision.Stderr}");

        ApiRoot = new Uri($"http://{glpi.Hostname}:{glpi.GetMappedPublicPort(80)}/api.php/");
        var token = await Token(clientSecret, cancellationToken)
            ?? throw new InvalidOperationException("GLPI refused the API user's token");
        api = new HttpClient { BaseAddress = new Uri(ApiRoot, "v3.0/") };
        api.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
    }

    /// <summary>Asks for a token with the API user and the given client secret; null when GLPI refuses it.</summary>
    public async Task<string?> Token(string secret, CancellationToken cancellationToken)
    {
        using var client = new HttpClient();
        using var form = new FormUrlEncodedContent(new Dictionary<string, string>
        {
            ["grant_type"] = "password",
            ["client_id"] = ClientId,
            ["client_secret"] = secret,
            ["username"] = ApiUser,
            ["password"] = apiPassword,
            ["scope"] = "api",
        });
        using var response = await client.PostAsync(new Uri(ApiRoot, "token"), form, cancellationToken);
        if (!response.IsSuccessStatusCode)
            return null;
        var answer = await response.Content.ReadFromJsonAsync(GlpiJson.Default.GlpiToken, cancellationToken);
        return answer?.AccessToken;
    }

    public async ValueTask DisposeAsync()
    {
        api?.Dispose();
        if (glpi is not null)
            await glpi.DisposeAsync();
        if (database is not null)
            await database.DisposeAsync();
        if (network is not null)
            await network.DisposeAsync();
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
