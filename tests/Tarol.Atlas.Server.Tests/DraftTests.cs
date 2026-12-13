using System.Net;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Threading.Channels;
using Microsoft.AspNetCore.SignalR;
using Tarol.Atlas.Server.Drafts;
using Tarol.Messaging.SignalR;

namespace Tarol.Atlas.Server.Tests;

/// <summary>Edit sessions on git branches (ADR-003 §2, §7), against a real local repository.</summary>
public sealed class DraftTests : IAsyncDisposable
{
    private const string Zones = "zone dmz { trust low; cidrs 10.0.1.0/24 }\nzone app { trust medium; cidrs 10.0.2.0/24 }\n";

    private const string Elements = """
        element web {
          kind service
          zone dmz
          ip 10.0.1.10
          owner team-web
          interface https { port 443 }
        }

        element api {
          kind service
          zone app
          ip 10.0.2.10
          interface http { port 8080 }
        }

        """;

    private readonly TempDir _repo = new();
    private readonly TempDir _data = new();
    private AtlasHost? _host;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    public async ValueTask DisposeAsync()
    {
        if (_host is not null)
        {
            await _host.DisposeAsync();
        }

        _repo.Dispose();
        _data.Dispose();
    }

    private async Task<AtlasHost> StartAsync(params string[] more)
    {
        _repo.Write("zones.atlas", Zones);
        _repo.Write("elements.atlas", Elements.Replace("\r\n", "\n", StringComparison.Ordinal));
        Git.Init(_repo.Path);
        return await RestartAsync(more);
    }

    private async Task<AtlasHost> RestartAsync(params string[] more)
    {
        if (_host is not null)
        {
            await _host.DisposeAsync();
        }

        _host = await AtlasHost.StartAsync(users: true,
        [
            $"--Atlas:Source:Repository={_repo.Path}", $"--Atlas:DataDirectory={_data.Path}", "--Atlas:Source:PollInterval=00:00:00",
            "--Atlas:Editing:BatchWindow=00:00:00.300", "--Atlas:Editing:TicketPattern=[A-Z]+-[0-9]+", .. more,
        ]);
        await _host.WaitAsync(i => i["revision"] is not null, "the repository is loaded");
        return _host;
    }

    private static async Task<HttpResponseMessage> Send(AtlasHost host, HttpMethod method, string url, string? user, string? json = null,
        string? text = null, string? ifMatch = null)
    {
        using var request = new HttpRequestMessage(method, new Uri(url, UriKind.Relative));
        if (user is not null)
        {
            request.Headers.Add("X-Test-User", user);
        }

        if (json is not null)
        {
            request.Content = new StringContent(json, Encoding.UTF8, "application/json");
        }

        if (text is not null)
        {
            request.Content = new StringContent(text, Encoding.UTF8, "text/plain");
        }

        if (ifMatch is not null)
        {
            request.Headers.TryAddWithoutValidation("If-Match", $"\"{ifMatch}\"");
        }

        return await host.Client.Request(request);
    }

    private static async Task<JsonNode> Ok(HttpResponseMessage response)
    {
        var body = await response.Body();
        response.IsSuccessStatusCode.ShouldBeTrue($"{(int)response.StatusCode}: {body}");
        return body.Length == 0 ? new JsonObject() : JsonNode.Parse(body)!;
    }

    private static async Task<JsonNode> OpenAsync(AtlasHost host, string user = "", string title = "Move web to app", string reason = "OPS-42 the DMZ is retired")
    {
        var json = new JsonObject { ["title"] = title, ["reason"] = reason }.ToJsonString();
        var response = await Send(host, HttpMethod.Post, "/api/drafts", user.Length == 0 ? TestUsers.Jane : user, json);
        response.StatusCode.ShouldBe(HttpStatusCode.Created, await response.Body());
        return JsonNode.Parse(await response.Body())!;
    }

    private static string Set(string item, string property, string? value, string[]? expected = null) =>
        new JsonObject
        {
            ["operations"] = new JsonArray(new JsonObject
            {
                ["op"] = "set",
                ["item"] = item,
                ["property"] = property,
                ["value"] = value is null ? null : new JsonArray(value),
                ["expected"] = expected is null ? null : new JsonArray([.. expected.Select(e => (JsonNode)e)]),
            }),
        }.ToJsonString();

    private string RemoteFile(string branch, string path) => Git.Run(_repo.Path, "show", $"{branch}:{path}");

    [Fact]
    public async Task Main_Moving_Before_The_First_Draft_Clones_Nothing()
    {
        var host = await StartAsync();
        _repo.Write("zones.atlas", Zones + "zone extra { trust low; cidrs 10.0.3.0/24 }\n");
        Git.Commit(_repo.Path, "main moves");
        var head = Git.Run(_repo.Path, "rev-parse", "HEAD");
        host.Service<SourceMonitor>().Request("test");
        await host.WaitAsync(i => i["revision"]?.GetValue<string>() is { } r && head.StartsWith(r, StringComparison.Ordinal), "main moved");
        await Task.Delay(TimeSpan.FromSeconds(1), Token);

        // a clone the store started on its own would still be writing when the server stops (the race this guards against)
        Directory.EnumerateDirectories(_data.Path, "edit-*").ShouldBeEmpty();
    }

    [Fact]
    public async Task Opening_A_Session_Needs_The_Editor_Role()
    {
        var host = await StartAsync();
        var json = """{"title":"t","reason":"r"}""";

        (await Send(host, HttpMethod.Post, "/api/drafts", null, json)).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
        (await Send(host, HttpMethod.Post, "/api/drafts", TestUsers.Vera, json)).StatusCode.ShouldBe(HttpStatusCode.Forbidden);
        (await Send(host, HttpMethod.Post, "/api/drafts", TestUsers.Jane, """{"title":"t","reason":" "}""")).StatusCode.ShouldBe(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task Opening_Creates_The_Branch_With_The_Reason_In_Its_First_Commit()
    {
        var host = await StartAsync();

        var draft = await OpenAsync(host);

        var branch = draft["branch"]!.GetValue<string>();
        branch.ShouldBe("atlas/edit/jane/move-web-to-app");
        draft["tickets"]!.AsArray().Select(t => t!.GetValue<string>()).ShouldBe(["OPS-42"]);
        draft["changes"]!.GetValue<int>().ShouldBe(0);
        Git.Run(_repo.Path, "log", "-1", "--format=%an <%ae>|%cn|%B", branch).ShouldBe("Jane Doe <jane@example.com>|Atlas|Move web to app\n\nOPS-42 the DMZ is retired");

        var again = await OpenAsync(host);
        again["branch"]!.GetValue<string>().ShouldBe("atlas/edit/jane/move-web-to-app-2");
        (await Ok(await Send(host, HttpMethod.Get, "/api/drafts", TestUsers.Vera))).AsArray().Count.ShouldBe(2);
    }

    [Fact]
    public async Task An_Edit_Is_Committed_By_Its_Author_And_Shown_With_Draft()
    {
        var host = await StartAsync();
        var id = (await OpenAsync(host))["id"]!.GetValue<string>();

        var result = await Ok(await Send(host, HttpMethod.Post, $"/api/drafts/{id}/edits", TestUsers.Max, Set("element:web", "zone", "app")));

        result["files"]!.AsArray().Select(f => f!.GetValue<string>()).ShouldBe(["elements.atlas"]);
        result["draft"]!["changes"]!.GetValue<int>().ShouldBe(1);
        var model = await host.JsonAsync($"/api/model?draft={id}");
        model["landscape"]!["elements"]!.AsArray().First(e => e!["id"]!.GetValue<string>() == "web")!["zone"]!.GetValue<string>().ShouldBe("app");
        var main = await host.JsonAsync("/api/model");
        main["landscape"]!["elements"]!.AsArray().First(e => e!["id"]!.GetValue<string>() == "web")!["zone"]!.GetValue<string>().ShouldBe("dmz");

        (await Send(host, HttpMethod.Post, $"/api/drafts/{id}/edits", TestUsers.Max, """{"operations":[]}""")).StatusCode.ShouldBe(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task Edits_Are_Pushed_After_The_Batch_Window_And_Quick_Ones_Become_One_Commit()
    {
        // The two edits must land inside one window; 300 ms was too short on busy CI runners (a third commit appeared).
        var host = await StartAsync("--Atlas:Editing:BatchWindow=00:00:03");
        var draft = await OpenAsync(host);
        var id = draft["id"]!.GetValue<string>();
        var branch = draft["branch"]!.GetValue<string>();

        await Ok(await Send(host, HttpMethod.Post, $"/api/drafts/{id}/edits", TestUsers.Jane, Set("element:web", "owner", "team-a")));
        await Ok(await Send(host, HttpMethod.Post, $"/api/drafts/{id}/edits", TestUsers.Jane, Set("element:web", "tech", "nginx")));
        await WaitUntil(() => RemoteFile(branch, "elements.atlas").Contains("tech nginx", StringComparison.Ordinal), "the branch is pushed");

        Git.Run(_repo.Path, "rev-list", "--count", $"main..{branch}").ShouldBe("2");   // the opening commit and one batched edit
        Git.Run(_repo.Path, "log", "-1", "--format=%an|%B", branch).ShouldBe("Jane Doe|Set owner of element:web\nSet tech of element:web");
        RemoteFile(branch, "elements.atlas").ShouldContain("  tech nginx\n  ip 10.0.1.10\n  owner team-a\n");
    }

    [Fact]
    public async Task Two_Editors_In_One_Session_And_A_Stale_Field_Is_A_Conflict()
    {
        var host = await StartAsync();
        var id = (await OpenAsync(host))["id"]!.GetValue<string>();

        await Ok(await Send(host, HttpMethod.Post, $"/api/drafts/{id}/edits", TestUsers.Jane, Set("element:web", "owner", "team-a", ["team-web"])));
        var conflict = await Send(host, HttpMethod.Post, $"/api/drafts/{id}/edits", TestUsers.Max, Set("element:web", "owner", "team-b", ["team-web"]));
        conflict.StatusCode.ShouldBe(HttpStatusCode.Conflict);
        JsonNode.Parse(await conflict.Body())!["current"]!.AsArray().Single()!.GetValue<string>().ShouldBe("team-a");

        var ok = await Ok(await Send(host, HttpMethod.Post, $"/api/drafts/{id}/edits", TestUsers.Max, Set("element:api", "owner", "team-b", [])));
        ok["draft"]!["editors"]!.AsArray().Select(e => e!["name"]!.GetValue<string>()).ShouldBe(["Jane Doe", "Max Muster"]);
    }

    [Fact]
    public async Task A_Stale_Revision_Is_Refused_And_Bad_Operations_Explain_Themselves()
    {
        var host = await StartAsync();
        var id = (await OpenAsync(host))["id"]!.GetValue<string>();

        var stale = """{"revision":"000000000000","operations":[{"op":"remove","item":"element:api"}]}""";
        (await Send(host, HttpMethod.Post, $"/api/drafts/{id}/edits", TestUsers.Jane, stale)).StatusCode.ShouldBe(HttpStatusCode.PreconditionFailed);

        var missing = await Send(host, HttpMethod.Post, $"/api/drafts/{id}/edits", TestUsers.Jane, Set("element:nope", "kind", "x"));
        missing.StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await missing.Body()).ShouldContain("Edit.NotFound");

        var invalid = await Send(host, HttpMethod.Post, $"/api/drafts/{id}/edits", TestUsers.Jane, Set("element:web", "colour", "x"));
        invalid.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        JsonNode.Parse(await invalid.Body())!["detail"]!.GetValue<string>().ShouldContain("has no property `colour`");
    }

    [Fact]
    public async Task Saving_A_File_Merges_Someone_Elses_Change_And_Reports_A_Real_Conflict()
    {
        var host = await StartAsync();
        var id = (await OpenAsync(host))["id"]!.GetValue<string>();
        var loaded = await Send(host, HttpMethod.Get, $"/api/drafts/{id}/files/elements.atlas", TestUsers.Jane);
        var revision = loaded.Headers.ETag!.Tag.Trim('"');
        var text = await loaded.Body();

        // Max changes the api element meanwhile; Jane saves her change of web against the revision she loaded
        await Ok(await Send(host, HttpMethod.Post, $"/api/drafts/{id}/edits", TestUsers.Max, Set("element:api", "kind", "database")));
        var merged = await Ok(await Send(host, HttpMethod.Put, $"/api/drafts/{id}/files/elements.atlas", TestUsers.Jane,
            text: text.Replace("owner team-web", "owner team-jane", StringComparison.Ordinal), ifMatch: revision));
        merged["files"]!.AsArray().Count.ShouldBe(1);
        var now = await Ok(await Send(host, HttpMethod.Get, $"/api/drafts/{id}", TestUsers.Jane));
        var file = await (await Send(host, HttpMethod.Get, $"/api/drafts/{id}/files/elements.atlas", TestUsers.Jane)).Body();
        file.ShouldContain("owner team-jane");
        file.ShouldContain("kind database");
        now["changes"]!.GetValue<int>().ShouldBe(2);

        // the same line changed by both: a conflict with both versions
        var conflict = await Send(host, HttpMethod.Put, $"/api/drafts/{id}/files/elements.atlas", TestUsers.Max,
            text: text.Replace("owner team-web", "owner team-max", StringComparison.Ordinal), ifMatch: revision);
        conflict.StatusCode.ShouldBe(HttpStatusCode.Conflict);
        var body = JsonNode.Parse(await conflict.Body())!;
        body["merged"]!.GetValue<string>().ShouldContain("<<<<<<< current");
        body["current"]!.GetValue<string>().ShouldContain("owner team-jane");

        (await Send(host, HttpMethod.Put, $"/api/drafts/{id}/files/../x.atlas", TestUsers.Max, text: "zone x\n")).IsSuccessStatusCode.ShouldBeFalse();

        // a new file is listed with the others (the code editor's file list)
        await Ok(await Send(host, HttpMethod.Put, $"/api/drafts/{id}/files/more/extra.atlas", TestUsers.Max, text: "zone extra\n"));
        var files = JsonNode.Parse(await (await Send(host, HttpMethod.Get, $"/api/drafts/{id}/files", TestUsers.Jane)).Body())!.AsArray()
            .Select(f => f!.GetValue<string>()).ToList();
        files.ShouldContain("elements.atlas");
        files.ShouldContain("more/extra.atlas");
        files.ShouldBe([.. files.Order(StringComparer.Ordinal)]);
    }

    [Fact]
    public async Task An_Item_Is_Read_As_Written_By_Path_Or_Line()
    {
        var host = await StartAsync();
        var id = (await OpenAsync(host))["id"]!.GetValue<string>();

        var web = await Ok(await Send(host, HttpMethod.Get, $"/api/drafts/{id}/item?path=element:web", TestUsers.Vera));
        web["file"]!.GetValue<string>().ShouldBe("elements.atlas");
        web["values"]!["owner"]![0]!.GetValue<string>().ShouldBe("team-web");
        web["fields"]!.AsArray().ShouldContain(f => f!["property"]!.GetValue<string>() == "kind");

        var line = web["line"]!.GetValue<int>();
        var byLine = await Ok(await Send(host, HttpMethod.Get, $"/api/drafts/{id}/item?file=elements.atlas&line={line}", TestUsers.Vera));
        byLine["path"]!.GetValue<string>().ShouldBe("element:web");

        (await Send(host, HttpMethod.Get, $"/api/drafts/{id}/item?path=element:nope", TestUsers.Vera)).StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await Send(host, HttpMethod.Get, $"/api/drafts/{id}/item?path=nonsense", TestUsers.Vera)).StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        (await Send(host, HttpMethod.Get, $"/api/drafts/{id}/item", TestUsers.Vera)).StatusCode.ShouldBe(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task The_Impact_Compares_The_Session_With_Main()
    {
        var host = await StartAsync();
        var id = (await OpenAsync(host))["id"]!.GetValue<string>();
        var add = """{"operations":[{"op":"add","kind":"connection","parent":"element:web","properties":{"to":["api:http"],"type":["sync"]}}]}""";
        await Ok(await Send(host, HttpMethod.Post, $"/api/drafts/{id}/edits", TestUsers.Jane, add));

        var impact = await Ok(await Send(host, HttpMethod.Get, $"/api/drafts/{id}/impact", TestUsers.Vera));

        impact["report"]!["changes"]!.AsArray().ShouldContain(c => c!["kind"]!.GetValue<string>() == "connection" && c["change"]!.GetValue<string>() == "added");
        impact["report"]!["flowsAdded"]!.AsArray().Count.ShouldBe(1);
        impact["markdown"]!.GetValue<string>().ShouldContain("#### What changed");
    }

    [Fact]
    public async Task Discarding_Deletes_The_Branch()
    {
        var host = await StartAsync();
        var draft = await OpenAsync(host);
        var id = draft["id"]!.GetValue<string>();

        (await Send(host, HttpMethod.Delete, $"/api/drafts/{id}", TestUsers.Max)).StatusCode.ShouldBe(HttpStatusCode.NoContent);

        Git.Run(_repo.Path, "branch", "--list", draft["branch"]!.GetValue<string>()).ShouldBeEmpty();
        (await Send(host, HttpMethod.Get, $"/api/drafts/{id}", TestUsers.Max)).StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await Send(host, HttpMethod.Get, $"/api/model?draft={id}", TestUsers.Max)).StatusCode.ShouldBe(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task When_Main_Moves_The_Session_Is_Rebased_Or_Lists_Its_Conflicts()
    {
        var host = await StartAsync();
        var a = (await OpenAsync(host, title: "a"))["id"]!.GetValue<string>();
        var b = (await OpenAsync(host, title: "b"))["id"]!.GetValue<string>();
        await Ok(await Send(host, HttpMethod.Post, $"/api/drafts/{a}/edits", TestUsers.Jane, Set("zone:app", "vlan", "120")));
        await Ok(await Send(host, HttpMethod.Post, $"/api/drafts/{b}/edits", TestUsers.Jane, Set("element:web", "owner", "team-b")));
        await Ok(await Send(host, HttpMethod.Post, $"/api/drafts/{a}/edits", TestUsers.Max, Set("element:api", "tech", "Go")));
        await Task.Delay(500, Token);

        // someone changes web's owner on main
        _repo.Write("elements.atlas", Elements.Replace("owner team-web", "owner team-main", StringComparison.Ordinal).Replace("\r\n", "\n", StringComparison.Ordinal));
        Git.Commit(_repo.Path, "main: new owner");
        host.Service<SourceMonitor>().Request("test");

        await WaitUntilAsync(async () => (await Ok(await Send(host, HttpMethod.Get, $"/api/drafts/{b}", TestUsers.Jane)))["conflicts"]!.AsArray().Count == 1, "b conflicts");
        await WaitUntilAsync(async () =>
            (await (await Send(host, HttpMethod.Get, $"/api/drafts/{a}/files/elements.atlas", TestUsers.Jane)).Body()).Contains("owner team-main", StringComparison.Ordinal),
            "a is rebased onto main");
        var draftA = await Ok(await Send(host, HttpMethod.Get, $"/api/drafts/{a}", TestUsers.Jane));
        draftA["conflicts"]!.AsArray().ShouldBeEmpty();
        var fileA = await (await Send(host, HttpMethod.Get, $"/api/drafts/{a}/files/elements.atlas", TestUsers.Jane)).Body();
        fileA.ShouldContain("tech Go");
    }

    [Fact]
    public async Task Sessions_Survive_A_Restart()
    {
        var host = await StartAsync();
        var id = (await OpenAsync(host))["id"]!.GetValue<string>();
        await Ok(await Send(host, HttpMethod.Post, $"/api/drafts/{id}/edits", TestUsers.Jane, Set("element:web", "owner", "team-a")));

        host = await RestartAsync();

        var draft = await Ok(await Send(host, HttpMethod.Get, $"/api/drafts/{id}", TestUsers.Vera));
        draft["changes"]!.GetValue<int>().ShouldBe(1);
        (await host.JsonAsync($"/api/model?draft={id}"))["landscape"]!["elements"]!.AsArray().First(e => e!["id"]!.GetValue<string>() == "web")!["owner"]!.GetValue<string>().ShouldBe("team-a");
    }

    [Fact]
    public async Task Live_Updates_Announce_Edits_And_Who_Is_In_The_Session()
    {
        var host = await StartAsync();
        var id = (await OpenAsync(host))["id"]!.GetValue<string>();
        await using var vera = await host.PushAsync(TestUsers.Vera, Token);
        var presence = Channel.CreateUnbounded<UiPresence>();
        var changes = Channel.CreateUnbounded<DraftEvent>();

        // watching who is in it does not put Vera in it; following its changes does
        await using var who = await vera.Subscribe("atlas.session-presence", id, (m, _) =>
            Write(presence, m.Data.Deserialize(SignalRJson.Default.UiPresence)!), Token);
        (await Next(presence)).Users.ShouldBeEmpty();
        var changed = await vera.Subscribe("atlas.session-changed", id, (m, _) =>
            Write(changes, m.Data.Deserialize(DraftJson.Default.DraftEvent)!), Token);
        (await Next(presence)).Users.ShouldBe([new UiPresenceUser("u3", "Vera Viewer")]);

        await Ok(await Send(host, HttpMethod.Post, $"/api/drafts/{id}/edits", TestUsers.Jane, Set("element:web", "owner", "team-a")));
        var e = await Next(changes);
        e.Type.ShouldBe("changed");
        e.Author!.Name.ShouldBe("Jane Doe");
        e.Items.ShouldBe(["element:web"]);

        await changed.DisposeAsync();
        (await Next(presence)).Users.ShouldBeEmpty("leaving the session is announced");
    }

    [Fact]
    public async Task Only_Viewers_And_Editors_Follow_A_Session_And_Only_One_That_Exists()
    {
        var host = await StartAsync();
        var id = (await OpenAsync(host))["id"]!.GetValue<string>();
        static ValueTask Ignore(PushedMessage m, CancellationToken ct) => ValueTask.CompletedTask;

        await using var nobody = await host.PushAsync(TestUsers.Header("u9", "No Role", null), Token);
        var refused = await Should.ThrowAsync<HubException>(() => nobody.Subscribe("atlas.session-changed", id, Ignore, Token));
        HubErrors.CodeOf(refused.Message).ShouldBe(HubErrors.Forbidden);

        await using var vera = await host.PushAsync(TestUsers.Vera, Token);
        await Should.ThrowAsync<HubException>(() => vera.Subscribe("atlas.session-changed", "no-such-session", Ignore, Token));
        await using var allowed = await vera.Subscribe("atlas.session-changed", id, Ignore, Token);
    }

    private static ValueTask Write<T>(Channel<T> channel, T item) => channel.Writer.WriteAsync(item, Token);

    private static async Task<T> Next<T>(Channel<T> channel)
    {
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(Token);
        timeout.CancelAfter(TimeSpan.FromSeconds(10));
        return await channel.Reader.ReadAsync(timeout.Token);
    }

    [Fact]
    public async Task A_Folder_Source_Cannot_Be_Edited()
    {
        using var folder = new TempDir();
        folder.Write("a.atlas", Zones);
        await using var host = await AtlasHost.StartAsync(users: true, $"--Atlas:Source:Path={folder.Path}");
        await host.WaitAsync(i => i["revision"] is not null, "loaded");

        var response = await Send(host, HttpMethod.Post, "/api/drafts", TestUsers.Jane, """{"title":"t","reason":"r"}""");
        response.StatusCode.ShouldBe(HttpStatusCode.Conflict);
        (await response.Body()).ShouldContain("Editing.NoRepository");
        (await host.JsonAsync("/api/auth"))["editing"]!.GetValue<bool>().ShouldBeFalse();
    }

    [Fact]
    public async Task The_Code_Editor_Gets_Completion_Hover_And_Checks_On_Unsaved_Text()
    {
        var host = await StartAsync();
        var id = (await OpenAsync(host))["id"]!.GetValue<string>();
        string Body(string text, int offset, string path = "elements.atlas") =>
            new JsonObject { ["path"] = path, ["text"] = text, ["offset"] = offset }.ToJsonString();
        var text = Elements + "element cache {\n  zone \n}\n";
        var cursor = text.IndexOf("zone \n}", StringComparison.Ordinal) + 5;

        var completion = await Ok(await Send(host, HttpMethod.Post, $"/api/drafts/{id}/language/complete", TestUsers.Vera, Body(text, cursor)));
        completion["from"]!.GetValue<int>().ShouldBe(cursor);
        completion["items"]!.AsArray().Select(i => i!["label"]!.GetValue<string>()).ShouldBe(["dmz", "app"]);

        var hover = await Ok(await Send(host, HttpMethod.Post, $"/api/drafts/{id}/language/hover", TestUsers.Vera, Body(text, text.IndexOf("zone app", StringComparison.Ordinal) + 6)));
        hover["markdown"]!.GetValue<string>().ShouldStartWith("**zone `app`**");
        hover["definition"]!["file"]!.GetValue<string>().ShouldBe("zones.atlas");
        (await Send(host, HttpMethod.Post, $"/api/drafts/{id}/language/hover", TestUsers.Vera, Body(text, text.IndexOf("\n\n", StringComparison.Ordinal) + 1)))
            .StatusCode.ShouldBe(HttpStatusCode.NoContent, "an empty line");

        var problems = await Ok(await Send(host, HttpMethod.Post, $"/api/drafts/{id}/language/check", TestUsers.Vera, Body(text, 0)));
        problems.AsArray().ShouldContain(p => p!["message"]!.GetValue<string>().Contains("cache", StringComparison.Ordinal));
        (await Send(host, HttpMethod.Post, $"/api/drafts/{id}/language/check", TestUsers.Vera, Body(text, 0, "../etc/passwd.atlas"))).StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        (await Send(host, HttpMethod.Post, $"/api/drafts/{id}/language/check", null, Body(text, 0))).StatusCode.ShouldBe(HttpStatusCode.OK, "no provider in these tests: everyone reads");
    }

    private static async Task WaitUntil(Func<bool> condition, string what) => await WaitUntilAsync(() => Task.FromResult(condition()), what);

    private static async Task WaitUntilAsync(Func<Task<bool>> condition, string what)
    {
        var waited = System.Diagnostics.Stopwatch.StartNew();
        while (true)
        {
            try
            {
                if (await condition())
                {
                    return;
                }
            }
            catch (ShouldAssertException)
            {
                // not there yet (git show of a file not pushed yet)
            }

            if (waited.Elapsed > TimeSpan.FromSeconds(15))
            {
                throw new TimeoutException(what);
            }

            await Task.Delay(100, Token);
        }
    }
}
