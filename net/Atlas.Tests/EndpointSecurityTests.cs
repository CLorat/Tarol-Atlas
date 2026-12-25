using System.Net;
using System.Text;
using System.Text.Json.Nodes;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Testcontainers.PostgreSql;

namespace Atlas.Tests;

/// <summary>
/// What the host refuses, over HTTP (D-133): everything to a caller without a role, one item by its id
/// included, every change to a viewer, and text the store cannot keep with a 400 on its member, after which the lists go on.
/// </summary>
public sealed class EndpointSecurityTests
{
    private static CancellationToken Cancel => TestContext.Current.CancellationToken;

    [Fact]
    public async Task A_caller_without_a_role_reads_nothing_and_changes_nothing()
    {
        await using var host = Host(seed: StorageTests.Seed);
        using var viewer = Client(host, "viewer");
        using var stranger = Client(host, "stranger");
        var api = Api(host);
        var views = api.Where(e => e.Method == "GET" && e.Route.Contains('{', StringComparison.Ordinal)).ToList();
        Assert.True(views.Count >= 58, $"{views.Count} views by id are among the endpoints");

        // what is due answers everybody, with what the caller may read: here nothing (the viewer has some)
        const string due = "/api/due";
        Assert.NotEmpty(await Items(viewer, due));
        Assert.Empty(await Items(stranger, due));

        var answers = await Ask(stranger, api.Except(views).Where(e => e.Route != due));
        Assert.DoesNotContain(answers, a => a.Status != HttpStatusCode.Forbidden);

        // every view with an item that exists: a view answers 404 before it asks who the caller is, so a made-up id proves nothing
        var unseeded = new List<string>();
        foreach (var (_, route) in views)
        {
            // the list of the same address; equipment's is named apart, as its plural is no other word
            var list = route[..route.IndexOf("/{", StringComparison.Ordinal)];
            if ((string?)(await Items(viewer, list == "/api/equipments" ? "/api/equipment-list" : list)).FirstOrDefault()?["id"] is not { } id)
            {
                unseeded.Add(list);
                continue;
            }
            var item = new Uri(route[..route.IndexOf('{', StringComparison.Ordinal)] + id, UriKind.Relative);
            using var read = await viewer.GetAsync(item, Cancel);
            Assert.True(read.StatusCode == HttpStatusCode.OK, $"{item}: {read.StatusCode} for a viewer");
            using var refused = await stranger.GetAsync(item, Cancel);
            Assert.True(refused.StatusCode == HttpStatusCode.Forbidden, $"{item}: {refused.StatusCode} for a caller without a role");
        }
        // all but the kinds the seed has none of
        Assert.Equal(["/api/glpi-links", "/api/glpi-sync-runs", "/api/role-conflicts"], unseeded.Order(StringComparer.Ordinal));
    }

    [Fact]
    public async Task A_viewer_changes_nothing()
    {
        await using var host = Host();
        using var viewer = Client(host, "viewer");
        var answers = await Ask(viewer, Api(host).Where(e => e.Method != "GET"));

        Assert.True(answers.Count > 200, "the changes are not among the endpoints");
        Assert.DoesNotContain(answers, a => a.Status != HttpStatusCode.Forbidden);
    }

    [Fact]
    public async Task An_item_by_its_id_is_read_by_a_viewer_only()
    {
        await using var host = Host();
        using var editor = Client(host, "editor");
        using var viewer = Client(host, "viewer");
        using var stranger = Client(host, "stranger");
        var team = await Team(editor, "Facility");
        var uri = new Uri($"/api/teams/{team}", UriKind.Relative);

        using var read = await viewer.GetAsync(uri, Cancel);
        Assert.Equal(HttpStatusCode.OK, read.StatusCode);

        // with the ETag of a reader too: a refusal, never "not modified"
        using var request = new HttpRequestMessage(HttpMethod.Get, uri);
        request.Headers.IfNoneMatch.Add(read.Headers.ETag!);
        using var refused = await stranger.SendAsync(request, Cancel);
        Assert.Equal(HttpStatusCode.Forbidden, refused.StatusCode);
        Assert.DoesNotContain("Facility", await refused.Content.ReadAsStringAsync(Cancel), StringComparison.Ordinal);
        Assert.Equal(HttpStatusCode.NotFound, (await viewer.GetAsync(new Uri($"/api/teams/{Guid.CreateVersion7()}", UriKind.Relative), Cancel)).StatusCode);
    }

    // on PostgreSQL, where U+0000 was a 500 and a stored "tdp1." stopped every list (Tarol 0.8.0-beta.2)
    [Theory]
    [Trait("Category", "Integration")]
    [InlineData("Night\0shift", "Text.Nul")]
    [InlineData("tdp1.night shift", "Text.Reserved")]
    public async Task Text_the_store_cannot_keep_is_a_400_on_its_member_and_the_lists_go_on(string name, string code)
    {
        TestImages.UseMirror();
        await using var database = new PostgreSqlBuilder(TestImages.Postgres).Build();
        await database.StartAsync(Cancel);
        await using var host = Host(database: database.GetConnectionString());
        using var editor = Client(host, "viewer,editor");
        using var refused = await editor.PostAsync(new Uri("/api/teams", UriKind.Relative), NewTeam(name), Cancel);

        Assert.Equal(HttpStatusCode.BadRequest, refused.StatusCode);
        var problem = JsonNode.Parse(await refused.Content.ReadAsStringAsync(Cancel))!;
        Assert.Equal(code, (string?)problem["errors"]?["name"]?[0]);

        // a change of an item that exists
        var team = await Team(editor, "Day shift");
        using var changed = await editor.PostAsync(new Uri($"/api/teams/{team}/rename-team", UriKind.Relative), Name(name), Cancel);
        Assert.Equal(HttpStatusCode.BadRequest, changed.StatusCode);

        for (var i = 0; ; i++)
        {
            using var list = await editor.GetAsync(new Uri("/api/teams?limit=200", UriKind.Relative), Cancel);
            if (list.IsSuccessStatusCode && (JsonNode.Parse(await list.Content.ReadAsStringAsync(Cancel))!["items"]!.AsArray() is [var only]))
            {
                Assert.Equal("Day shift", (string?)only!["name"]);
                return;
            }
            Assert.True(i < 150, $"the list of teams did not take in the team: {list.StatusCode}");
            await Task.Delay(200, Cancel);
        }
    }

    private static StringContent Json(JsonObject body) => new(body.ToJsonString(), Encoding.UTF8, "application/json");

    private static StringContent Name(string name) => Json(new JsonObject { ["name"] = name });

    private static StringContent NewTeam(string name) => Json(new JsonObject
    {
        ["name"] = name, ["description"] = null, ["lead"] = null, ["mail"] = null, ["chat"] = null, ["phone"] = null,
        ["onCall"] = null, ["onCallSchedule"] = null,
    });

    private static WebApplicationFactory<Program> Host(string seed = "", string? database = null) => new WebApplicationFactory<Program>().WithWebHostBuilder(b =>
    {
        b.UseEnvironment("Development");
        b.UseSetting("Atlas:Seed", seed);
        // some 1,000 requests: their log would hide a failure
        b.ConfigureLogging(l => l.ClearProviders());
        if (database is not null)
            b.UseSetting("ConnectionStrings:Atlas", database);
    });

    /// <summary>The first rows of a list, once its projection has caught up.</summary>
    private static async Task<JsonArray> Items(HttpClient client, string list)
    {
        for (var i = 0; ; i++)
        {
            using var page = await client.GetAsync(new Uri(list + "?limit=5", UriKind.Relative), Cancel);
            if (page.IsSuccessStatusCode)
                return JsonNode.Parse(await page.Content.ReadAsStringAsync(Cancel))!["items"]!.AsArray();
            Assert.True(i < 150 && page.StatusCode == HttpStatusCode.ServiceUnavailable, $"{list}: {page.StatusCode}");
            await Task.Delay(200, Cancel);
        }
    }

    private static HttpClient Client(WebApplicationFactory<Program> host, string roles)
    {
        var client = host.CreateClient();
        client.DefaultRequestHeaders.Add("X-Dev-Roles", roles);
        return client;
    }

    private static async Task<Guid> Team(HttpClient editor, string name)
    {
        using var formed = await editor.PostAsync(new Uri("/api/teams", UriKind.Relative), NewTeam(name), Cancel);
        Assert.True(formed.IsSuccessStatusCode, await formed.Content.ReadAsStringAsync(Cancel));
        return Guid.Parse(formed.Headers.Location!.OriginalString.Split('/')[^1]);
    }

    /// <summary>Every endpoint under <c>/api</c> but the two that answer anybody: who the caller is and how the app signs in.</summary>
    private static List<(string Method, string Route)> Api(WebApplicationFactory<Program> host)
    {
        using var started = host.CreateClient();
        return [.. host.Services.GetRequiredService<EndpointDataSource>().Endpoints.OfType<RouteEndpoint>()
            .SelectMany(e => (e.Metadata.GetMetadata<IHttpMethodMetadata>()?.HttpMethods ?? []).Select(m => (Method: m, Route: "/" + e.RoutePattern.RawText!.TrimStart('/'))))
            .Where(e => e.Route.StartsWith("/api/", StringComparison.Ordinal) && e.Route is not "/api/me" and not "/api/sign-in")];
    }

    private static async Task<List<(string Method, string Route, HttpStatusCode Status)>> Ask(HttpClient client, IEnumerable<(string Method, string Route)> endpoints)
    {
        var answers = new List<(string, string, HttpStatusCode)>();
        foreach (var (method, route) in endpoints)
        {
            var path = System.Text.RegularExpressions.Regex.Replace(route, @"\{[^}]+\}", Guid.CreateVersion7().ToString());
            if (route == "/api/search")
                path += "?q=team";
            using var request = new HttpRequestMessage(new HttpMethod(method), new Uri(path, UriKind.Relative));
            if (method != "GET")
                request.Content = Json(new JsonObject());
            using var answer = await client.SendAsync(request, Cancel);
            answers.Add((method, route, answer.StatusCode));
        }
        return answers;
    }
}
