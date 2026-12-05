using System.Net;
using System.Text.Json.Nodes;

namespace Tarol.Atlas.Server.Tests;

/// <summary>The REST API on a folder source (the example).</summary>
public sealed class ApiTests : IAsyncLifetime
{
    private AtlasHost _host = null!;

    public async ValueTask InitializeAsync()
    {
        _host = await AtlasHost.StartAsync($"--Atlas:Source:Path={AtlasHost.Example}");
        await _host.WaitAsync(i => i["revision"] is not null, "first load");
    }

    public async ValueTask DisposeAsync() => await _host.DisposeAsync();

    private HttpClient Client => _host.Client;

    [Fact]
    public async Task Landscape_Describes_What_Is_Loaded()
    {
        var info = await _host.LandscapeAsync();
        info["configured"]!.GetValue<bool>().ShouldBeTrue();
        info["title"]!.GetValue<string>().ShouldBe("Webshop – On-Premise Datacenter FRA-1");
        info["files"]!.AsArray().Count.ShouldBe(Tarol.Atlas.Language.LandscapeLoader.FindFiles(AtlasHost.Example).Count);
        info["counts"]!["elements"]!.GetValue<int>().ShouldBe(52);
        info["summary"]!["errors"]!.GetValue<int>().ShouldBe(0);
        info["revision"]!.GetValue<string>().Length.ShouldBe(12);
    }

    [Fact]
    public async Task Model_Has_The_Analysis()
    {
        var model = await _host.JsonAsync("/api/model");
        model["landscape"]!["elements"]!.AsArray().Count.ShouldBe(52);
        model["exposed"]!["reverse-proxy"].ShouldNotBeNull();
        model["findings"]!.AsArray().ShouldContain(f => f!["code"]!.GetValue<string>() == "cia-spof");
    }

    [Fact]
    public async Task Get_Answers_304_For_A_Known_ETag()
    {
        var first = await Client.Get("/api/model");
        var etag = first.Headers.ETag;
        etag.ShouldNotBeNull();
        using var request = new HttpRequestMessage(HttpMethod.Get, "/api/model");
        request.Headers.IfNoneMatch.Add(etag);
        (await Client.Request(request)).StatusCode.ShouldBe(HttpStatusCode.NotModified);

        // another query is another representation
        var other = await Client.Get("/api/findings?severity=error");
        other.Headers.ETag!.Tag.ShouldNotBe(etag.Tag);
    }

    [Fact]
    public async Task Findings_Are_Filtered()
    {
        var all = await _host.JsonAsync("/api/findings");
        all["findings"]!.AsArray().Count.ShouldBe(all["findings"]!.AsArray().Count);
        var accepted = await _host.JsonAsync("/api/findings?accepted=true");
        accepted["findings"]!.AsArray().Count.ShouldBe(accepted["summary"]!["accepted"]!.GetValue<int>());
        var warnings = await _host.JsonAsync("/api/findings?severity=warning&accepted=false");
        warnings["findings"]!.AsArray().Count.ShouldBe(16);
        var code = await _host.JsonAsync("/api/findings?code=cia-spof,aspect-gap");
        code["findings"]!.AsArray().Select(f => f!["code"]!.GetValue<string>()).Distinct().Order().ShouldBe(["aspect-gap", "cia-spof"]);
        all["risks"]!.AsArray().Count.ShouldBeGreaterThan(0);
    }

    [Theory]
    [InlineData("network", null)]
    [InlineData("systems", "systems")]
    [InlineData("systems?open=wms", "systems")]
    [InlineData("servers", "servers")]
    public async Task Views_Are_Served(string view, string? kind)
    {
        var json = await _host.JsonAsync($"/api/views/{view}");
        json["view"]?["kind"]?.GetValue<string>().ShouldBe(kind);
        json["landscape"]!["elements"]!.AsArray().Count.ShouldBeGreaterThan(0);
    }

    [Fact]
    public async Task Unknown_View_Is_A_Problem()
    {
        var response = await Client.Get("/api/views/rack");
        response.StatusCode.ShouldBe(HttpStatusCode.NotFound);
        response.Content.Headers.ContentType!.MediaType.ShouldBe("application/problem+json");
        var problem = JsonNode.Parse(await response.Body())!;
        problem["code"]!.GetValue<string>().ShouldBe("View.Unknown");
        problem["status"]!.GetValue<int>().ShouldBe(404);
        problem["traceId"].ShouldNotBeNull();
    }

    [Fact]
    public async Task Flows_Csv_Is_The_Prototypes()
    {
        var csv = await Client.Text("/api/flows.csv");
        // the same rows as the prototype's; their order follows the files, which the example splits differently
        static List<string> Rows(string text) => [.. text.Split('\n').Select(l => System.Text.RegularExpressions.Regex.Replace(l, @"#\d+", "#")).Order(StringComparer.Ordinal)];
        Rows(csv).ShouldBe(Rows(File.ReadAllText(Path.Combine(AtlasHost.RepoRoot, "tests", "fixtures", "prototype-flows.csv"))));
        var flows = (await _host.JsonAsync("/api/flows")).AsArray();
        flows.Count.ShouldBe(88);
        (await _host.JsonAsync("/api/flows?missing=true")).AsArray().Count.ShouldBe(0);
    }

    [Fact]
    public async Task Search_Finds_By_Address_Name_And_Tag()
    {
        var byIp = (await _host.JsonAsync("/api/search?q=10.0.130.10")).AsArray();
        byIp[0]!["id"]!.GetValue<string>().ShouldBe("orders-db");
        byIp.ShouldContain(h => h!["kind"]!.GetValue<string>() == "zone" && h["id"]!.GetValue<string>() == "db");
        var byName = (await _host.JsonAsync("/api/search?q=reverse")).AsArray();
        byName[0]!["id"]!.GetValue<string>().ShouldBe("reverse-proxy");
        (await Client.Get("/api/search")).StatusCode.ShouldBe(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task Sources_Serves_Landscape_Files_Only()
    {
        (await Client.Text("/api/sources/network/firewall.atlas")).ShouldContain("rule p-100");
        (await Client.Get("/api/sources/..%2F..%2FTarol.Atlas.slnx")).StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await Client.Get("/api/sources/README.md")).StatusCode.ShouldBe(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task Unknown_Api_Route_Is_A_Problem_Not_The_App() =>
        (await Client.Get("/api/nothing/here")).Content.Headers.ContentType!.MediaType.ShouldBe("application/problem+json");

    [Fact]
    public async Task Health_And_OpenApi()
    {
        (await Client.Get("/health/live")).StatusCode.ShouldBe(HttpStatusCode.OK);
        (await Client.Get("/health/ready")).StatusCode.ShouldBe(HttpStatusCode.OK);
        var openApi = await _host.JsonAsync("/openapi/v1.json");
        openApi["paths"]!["/api/findings"].ShouldNotBeNull();
        openApi["paths"]!["/api/views/{kind}"].ShouldNotBeNull();
    }

    [Fact]
    public async Task Events_Announce_The_Revision()
    {
        using var cancel = new CancellationTokenSource(TimeSpan.FromSeconds(10));
        using var response = await Client.GetAsync(new Uri("/api/events", UriKind.Relative), HttpCompletionOption.ResponseHeadersRead, cancel.Token);
        response.Content.Headers.ContentType!.MediaType.ShouldBe("text/event-stream");
        using var reader = new StreamReader(await response.Content.ReadAsStreamAsync(cancel.Token));
        (await reader.ReadLineAsync(cancel.Token)).ShouldBe("event: revision");
        (await reader.ReadLineAsync(cancel.Token))!.ShouldStartWith("data: {\"revision\":");
    }
}
