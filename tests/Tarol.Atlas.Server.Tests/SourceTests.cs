using System.Net;
using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json.Nodes;
using Tarol.Atlas.Server.Sources;

namespace Tarol.Atlas.Server.Tests;

/// <summary>Where the landscape comes from: nothing (onboarding), a watched folder, a git repository with webhook.</summary>
public sealed class SourceTests
{
    private const string Net = """
        zone dmz { trust low; cidrs 10.0.1.0/24 }
        zone app { trust medium; cidrs 10.0.2.0/24 }
        element web { zone dmz; ip 10.0.1.10 }
        element api { zone app; ip 10.0.2.10; interface http { port 8080 } }
        web -> api:http { encrypted }
        """;

    private static int Errors(JsonNode info) => info["summary"]!["errors"]!.GetValue<int>();

    [Fact]
    public void A_Clone_With_Read_Only_Files_Is_Deleted()
    {
        // git writes its objects read-only; Directory.Delete alone refuses them on Windows
        var dir = Directory.CreateTempSubdirectory("atlas-delete-").FullName;
        var objects = Directory.CreateDirectory(Path.Combine(dir, ".git", "objects", "55")).FullName;
        var file = Path.Combine(objects, "16d5672cbc3738d352870cde8013891ec2c1");
        File.WriteAllText(file, "x");
        File.SetAttributes(file, FileAttributes.ReadOnly);

        GitSource.DeleteTree(dir);

        Assert.False(Directory.Exists(dir));
    }

    [Fact]
    public async Task Without_A_Source_The_Example_Can_Be_Loaded()
    {
        await using var host = await AtlasHost.StartAsync($"--Atlas:ExamplePath={AtlasHost.Example}");
        var info = await host.LandscapeAsync();
        info["configured"]!.GetValue<bool>().ShouldBeFalse();
        info["exampleAvailable"]!.GetValue<bool>().ShouldBeTrue();

        var model = await host.Client.Get("/api/model");
        model.StatusCode.ShouldBe(HttpStatusCode.ServiceUnavailable);
        JsonNode.Parse(await model.Body())!["code"]!.GetValue<string>().ShouldBe("Landscape.NotLoaded");
        (await host.Client.Get("/health/ready")).StatusCode.ShouldBe(HttpStatusCode.ServiceUnavailable);

        var loaded = JsonNode.Parse(await (await host.Client.Post("/api/example")).Body())!;
        loaded["counts"]!["elements"]!.GetValue<int>().ShouldBe(54);
        (await host.Client.Get("/health/ready")).StatusCode.ShouldBe(HttpStatusCode.OK);
    }

    [Fact]
    public async Task The_Example_Is_Refused_When_A_Source_Is_Configured()
    {
        using var dir = new TempDir();
        dir.Write("net.atlas", Net);
        await using var host = await AtlasHost.StartAsync($"--Atlas:Source:Path={dir.Path}", $"--Atlas:ExamplePath={AtlasHost.Example}");
        (await host.Client.Post("/api/example")).StatusCode.ShouldBe(HttpStatusCode.Conflict);
    }

    [Fact]
    public async Task A_Folder_Is_Watched_And_Reanalysed()
    {
        using var dir = new TempDir();
        dir.Write("net.atlas", Net);
        await using var host = await AtlasHost.StartAsync($"--Atlas:Source:Path={dir.Path}", "--Atlas:Source:Debounce=00:00:00.100");
        var first = await host.WaitAsync(i => i["revision"] is not null, "first load");
        Errors(first).ShouldBe(1); // connection-not-allowed

        dir.Write("firewall.atlas", "rule r1 { from web; to api; ports 8080 }\n");
        var fixedInfo = await host.WaitAsync(i => i["revision"]!.GetValue<string>() != first["revision"]!.GetValue<string>(), "reload after a new file");
        Errors(fixedInfo).ShouldBe(0);
        fixedInfo["files"]!.AsArray().Count.ShouldBe(2);
    }

    [Fact]
    public async Task A_Broken_File_Is_A_Finding_Not_A_Failed_Load()
    {
        using var dir = new TempDir();
        dir.Write("net.atlas", "zone a { trust }\n");
        await using var host = await AtlasHost.StartAsync($"--Atlas:Source:Path={dir.Path}");
        var info = await host.WaitAsync(i => i["revision"] is not null, "load");
        info["loadError"].ShouldBeNull();
        var findings = await host.JsonAsync("/api/findings?severity=error");
        findings["findings"]![0]!["file"]!.GetValue<string>().ShouldBe("net.atlas");
        findings["findings"]![0]!["line"]!.GetValue<int>().ShouldBe(1);
    }

    [Fact]
    public async Task A_Missing_Folder_Is_A_Load_Error()
    {
        await using var host = await AtlasHost.StartAsync("--Atlas:Source:Path=/no/such/landscape");
        var info = await host.WaitAsync(i => i["loadError"] is not null, "load error");
        info["loadError"]!.GetValue<string>().ShouldContain("folder not found");
        (await host.Client.Get("/api/model")).StatusCode.ShouldBe(HttpStatusCode.ServiceUnavailable);
    }

    [Fact]
    public async Task A_Git_Repository_Is_Cloned_And_Updated_By_The_Webhook()
    {
        using var repo = new TempDir();
        using var data = new TempDir();
        repo.Write("landscape/net.atlas", Net);
        repo.Write("README.md", "not part of the landscape\n");
        var commit = Git.Init(repo.Path);
        const string secret = "s3cret-for-tests";
        await using var host = await AtlasHost.StartAsync(
            $"--Atlas:Source:Repository={repo.Path}", "--Atlas:Source:Branch=main", "--Atlas:Source:SubPath=landscape",
            $"--Atlas:DataDirectory={data.Path}", "--Atlas:Source:PollInterval=00:00:00", $"--Atlas:WebhookSecret={secret}");

        var first = await host.WaitAsync(i => i["revision"] is not null, "clone");
        first["revision"]!.GetValue<string>().ShouldBe(commit[..12]);
        first["source"]!.GetValue<string>().ShouldBe($"{repo.Path}#main /landscape");
        first["files"]!.AsArray().Select(f => f!.GetValue<string>()).ShouldBe(["net.atlas"]);
        Errors(first).ShouldBe(1);

        repo.Write("landscape/firewall.atlas", "rule r1 { from web; to api; ports 8080 }\n");
        var second = Git.Commit(repo.Path, "allow web to api");

        // wrong or missing credentials change nothing
        (await host.Client.Post("/api/webhook")).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
        using (var wrong = new HttpRequestMessage(HttpMethod.Post, "/api/webhook"))
        {
            wrong.Headers.Add("X-Hub-Signature-256", "sha256=" + new string('0', 64));
            wrong.Content = new StringContent("{}");
            (await host.Client.Request(wrong)).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
        }

        // a GitHub push delivery, signed with the secret
        var body = """{"ref":"refs/heads/main"}""";
        using var push = new HttpRequestMessage(HttpMethod.Post, "/api/webhook") { Content = new StringContent(body, Encoding.UTF8, "application/json") };
        push.Headers.Add("X-Hub-Signature-256", "sha256=" + Convert.ToHexStringLower(HMACSHA256.HashData(Encoding.UTF8.GetBytes(secret), Encoding.UTF8.GetBytes(body))));
        (await host.Client.Request(push)).StatusCode.ShouldBe(HttpStatusCode.Accepted);

        var updated = await host.WaitAsync(i => i["revision"]!.GetValue<string>() == second[..12], "pull after webhook");
        Errors(updated).ShouldBe(0);

        // GitLab token and bearer secret are accepted too
        using var gitlab = new HttpRequestMessage(HttpMethod.Post, "/api/webhook") { Content = new StringContent("{}") };
        gitlab.Headers.Add("X-Gitlab-Token", secret);
        (await host.Client.Request(gitlab)).StatusCode.ShouldBe(HttpStatusCode.Accepted);
        using var bearer = new HttpRequestMessage(HttpMethod.Post, "/api/webhook") { Content = new StringContent("{}") };
        bearer.Headers.Authorization = new AuthenticationHeaderValue("Bearer", secret);
        (await host.Client.Request(bearer)).StatusCode.ShouldBe(HttpStatusCode.Accepted);
    }

    [Fact]
    public async Task The_Webhook_Is_Off_Without_A_Secret()
    {
        using var dir = new TempDir();
        dir.Write("net.atlas", Net);
        await using var host = await AtlasHost.StartAsync($"--Atlas:Source:Path={dir.Path}");
        (await host.Client.Post("/api/webhook")).StatusCode.ShouldBe(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task A_Repository_That_Cannot_Be_Read_Keeps_The_Error_Without_Credentials()
    {
        using var data = new TempDir();
        await using var host = await AtlasHost.StartAsync("--Atlas:Source:Repository=https://atlas:t0ken@127.0.0.1:9/landscape.git", $"--Atlas:DataDirectory={data.Path}");
        var info = await host.WaitAsync(i => i["loadError"] is not null, "clone error", seconds: 60);
        info["source"]!.GetValue<string>().ShouldBe("https://127.0.0.1:9/landscape.git");
        info.ToJsonString().ShouldNotContain("t0ken");
    }

    [Theory]
    [InlineData("https://user:token@git.example.com/org/repo.git", "https://git.example.com/org/repo.git")]
    [InlineData("git@git.example.com:org/repo.git", "git@git.example.com:org/repo.git")]
    [InlineData("/srv/landscape", "/srv/landscape")]
    public void Urls_Are_Shown_Without_Credentials(string url, string shown) => GitSource.Redact(url).ShouldBe(shown);
}
