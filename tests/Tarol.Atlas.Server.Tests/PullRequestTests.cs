using System.Collections.Concurrent;
using System.Net;
using System.Text;
using System.Text.Json.Nodes;
using Microsoft.Extensions.DependencyInjection;
using Tarol.Atlas.Server.Drafts;
using Tarol.Atlas.Server.PullRequests;

namespace Tarol.Atlas.Server.Tests;

/// <summary>Save / PR (ADR-003 §5) against fake GitHub and Azure DevOps APIs, with a real repository and the real host clients.</summary>
public sealed class PullRequestTests : IAsyncDisposable
{
    private const string Landscape = """
        zone dmz { trust low; cidrs 10.0.1.0/24 }
        zone app { trust medium; cidrs 10.0.2.0/24 }

        system shop Shop {
          criticality high
        }

        element web {
          kind service
          systems shop
          zone dmz
          ip 10.0.1.10
          interface https { port 443 }
        }

        """;

    private readonly TempDir _repo = new();
    private readonly TempDir _data = new();
    private readonly FakeApi _api = new();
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
        _repo.Write("landscape.atlas", Landscape.Replace("\r\n", "\n", StringComparison.Ordinal));
        Git.Init(_repo.Path);
        _host = await AtlasHost.StartAsync(true,
            b => b.Services.AddHttpClient(PullRequestHosts.Client).ConfigurePrimaryHttpMessageHandler(() => _api),
        [
            $"--Atlas:Source:Repository={_repo.Path}", $"--Atlas:DataDirectory={_data.Path}", "--Atlas:Source:PollInterval=00:00:00",
            "--Atlas:Editing:BatchWindow=00:00:00.200", "--Atlas:Editing:TicketPattern=[A-Z]+-[0-9]+", "--Atlas:Editing:StatusInterval=00:00:00",
            "--Atlas:Editing:TicketUrl=https://jira.example.com/browse/{ticket}", .. more,
        ]);
        await _host.WaitAsync(i => i["revision"] is not null, "the repository is loaded");
        return _host;
    }

    private Task<AtlasHost> GitHubAsync() =>
        StartAsync("--Atlas:Editing:Host=github", "--Atlas:Editing:GitHub:Repository=acme/landscape", "--Atlas:Editing:GitHub:Api=https://api.github.test", "--Atlas:Editing:GitHub:Token=gh-secret");

    private static async Task<JsonNode> Call(AtlasHost host, HttpMethod method, string url, string user, string? json = null, HttpStatusCode expected = HttpStatusCode.OK)
    {
        using var request = new HttpRequestMessage(method, new Uri(url, UriKind.Relative));
        request.Headers.Add("X-Test-User", user);
        if (json is not null)
        {
            request.Content = new StringContent(json, Encoding.UTF8, "application/json");
        }

        var response = await host.Client.Request(request);
        var body = await response.Body();
        response.StatusCode.ShouldBe(expected, body);
        return body.Length == 0 ? new JsonObject() : JsonNode.Parse(body)!;
    }

    /// <summary>Opens a session and moves web out of the DMZ (a security change: risk high).</summary>
    private static async Task<string> SessionWithAnEditAsync(AtlasHost host)
    {
        var draft = await Call(host, HttpMethod.Post, "/api/drafts", TestUsers.Jane, """{"title":"Move web to app","reason":"OPS-42 the DMZ is retired"}""", HttpStatusCode.Created);
        var id = draft["id"]!.GetValue<string>();
        await Call(host, HttpMethod.Post, $"/api/drafts/{id}/edits", TestUsers.Max,
            """{"operations":[{"op":"set","item":"element:web","property":"zone","value":["app"]}]}""");
        return id;
    }

    [Fact]
    public async Task Save_Pr_Opens_A_GitHub_Pull_Request_With_Reason_Impact_And_Rollback()
    {
        var host = await GitHubAsync();
        var id = await SessionWithAnEditAsync(host);

        await Call(host, HttpMethod.Post, $"/api/drafts/{id}/pull-request", TestUsers.Vera, "{}", HttpStatusCode.Forbidden);
        var preview = await Call(host, HttpMethod.Post, $"/api/drafts/{id}/pull-request/preview", TestUsers.Jane, """{"rollback":"Move web back to the DMZ."}""");
        _api.Requests.ShouldBeEmpty("a preview calls nobody");
        preview["host"]!.GetValue<string>().ShouldBe("github");

        var draft = await Call(host, HttpMethod.Post, $"/api/drafts/{id}/pull-request", TestUsers.Jane, """{"rollback":"Move web back to the DMZ."}""");

        draft["status"]!.GetValue<string>().ShouldBe("submitted");
        draft["pullRequest"]!["url"]!.GetValue<string>().ShouldBe("https://github.test/acme/landscape/pull/7");
        draft["pullRequest"]!["risk"]!.GetValue<string>().ShouldBe(preview["risk"]!.GetValue<string>());
        var open = _api.Requests.Single(r => r.Method == "POST" && r.Path == "/repos/acme/landscape/pulls");
        open.Authorization.ShouldBe("Bearer gh-secret");
        var body = JsonNode.Parse(open.Body)!;
        body["head"]!.GetValue<string>().ShouldBe("atlas/edit/jane/move-web-to-app");
        body["base"]!.GetValue<string>().ShouldBe("main");
        body["title"]!.GetValue<string>().ShouldBe("Move web to app");
        var text = body["body"]!.GetValue<string>();
        text.ShouldBe(preview["description"]!.GetValue<string>());
        text.ShouldContain("## Why\n\nOPS-42 the DMZ is retired");
        text.ShouldContain("[OPS-42](https://jira.example.com/browse/OPS-42)");
        text.ShouldContain("**Change risk: ");
        text.ShouldContain("zone: dmz → app");
        text.ShouldContain("## Rollback\n\nMove web back to the DMZ.");
        text.ShouldContain("git revert -m 1 <merge commit>");
        text.ShouldContain("Edited by Max Muster;");
        var labels = JsonNode.Parse(_api.Requests.Single(r => r.Path == "/repos/acme/landscape/issues/7/labels").Body)!["labels"]!.AsArray();
        labels.Select(l => l!.GetValue<string>()).ShouldBe(["atlas", $"risk:{preview["risk"]!.GetValue<string>()}"]);
        Git.Run(_repo.Path, "rev-parse", "--verify", "atlas/edit/jane/move-web-to-app").Length.ShouldBe(40, "pushed before the host was called");
    }

    [Fact]
    public async Task Editors_May_Raise_The_Change_Risk_But_Not_Lower_It()
    {
        var host = await GitHubAsync();
        var id = await SessionWithAnEditAsync(host);
        var computed = (await Call(host, HttpMethod.Get, $"/api/drafts/{id}/impact", TestUsers.Jane))["report"]!["risk"]!.GetValue<string>();
        computed.ShouldBe("medium", "web belongs to a system of high criticality");

        var lowered = await Call(host, HttpMethod.Post, $"/api/drafts/{id}/pull-request", TestUsers.Jane, """{"risk":"low"}""", HttpStatusCode.BadRequest);
        lowered["code"]!.GetValue<string>().ShouldBe("Draft.RiskLowered");
        (await Call(host, HttpMethod.Post, $"/api/drafts/{id}/pull-request", TestUsers.Jane, """{"risk":"huge"}""", HttpStatusCode.BadRequest))["code"]!
            .GetValue<string>().ShouldBe("Draft.InvalidRisk");

        var draft = await Call(host, HttpMethod.Post, $"/api/drafts/{id}/pull-request", TestUsers.Jane, """{"risk":"critical"}""");

        draft["pullRequest"]!["risk"]!.GetValue<string>().ShouldBe("critical");
        draft["raisedRisk"]!.GetValue<string>().ShouldBe("critical");
        var text = JsonNode.Parse(_api.Requests.Single(r => r.Method == "POST" && r.Path.EndsWith("/pulls", StringComparison.Ordinal)).Body)!["body"]!.GetValue<string>();
        text.ShouldContain("**Change risk raised to critical by the editors** (the analysis says medium).");
        JsonNode.Parse(_api.Requests.Single(r => r.Path.EndsWith("/labels", StringComparison.Ordinal)).Body)!["labels"]![1]!.GetValue<string>().ShouldBe("risk:critical");
    }

    [Fact]
    public async Task Without_Changes_Nothing_Is_Submitted_And_A_Host_Failure_Is_502()
    {
        var host = await GitHubAsync();
        var draft = await Call(host, HttpMethod.Post, "/api/drafts", TestUsers.Jane, """{"title":"Nothing","reason":"r"}""", HttpStatusCode.Created);
        var empty = await Call(host, HttpMethod.Post, $"/api/drafts/{draft["id"]}/pull-request", TestUsers.Jane, "{}", HttpStatusCode.BadRequest);
        empty["code"]!.GetValue<string>().ShouldBe("Draft.NoChanges");

        var id = await SessionWithAnEditAsync(host);
        _api.Fail = HttpStatusCode.Unauthorized;
        var failed = await Call(host, HttpMethod.Post, $"/api/drafts/{id}/pull-request", TestUsers.Jane, "{}", HttpStatusCode.BadGateway);
        failed["code"]!.GetValue<string>().ShouldBe("PullRequest.HostFailed");
        failed["detail"]!.GetValue<string>().ShouldContain("GitHub answered 401");
        failed["detail"]!.GetValue<string>().ShouldNotContain("gh-secret");
        (await Call(host, HttpMethod.Get, $"/api/drafts/{id}", TestUsers.Jane))["status"]!.GetValue<string>().ShouldBe("open");
    }

    [Fact]
    public async Task Later_Edits_Update_The_Description_Reviews_Show_And_A_Merge_Closes_The_Session()
    {
        var host = await GitHubAsync();
        var id = await SessionWithAnEditAsync(host);
        await Call(host, HttpMethod.Post, $"/api/drafts/{id}/pull-request", TestUsers.Jane, """{"rollback":"Move it back."}""");
        var prs = host.Service<PullRequestService>();

        await Call(host, HttpMethod.Post, $"/api/drafts/{id}/edits", TestUsers.Jane,
            """{"operations":[{"op":"set","item":"element:web","property":"owner","value":["team-web"]}]}""");
        _api.Reviews = """[{"user":{"login":"lead"},"state":"CHANGES_REQUESTED"},{"user":{"login":"lead"},"state":"APPROVED"}]""";
        await prs.RefreshAsync(Token);

        var update = _api.Requests.Last(r => r.Method == "PATCH");
        JsonNode.Parse(update.Body)!["body"]!.GetValue<string>().ShouldContain("owner: – → team-web");
        JsonNode.Parse(update.Body)!["body"]!.GetValue<string>().ShouldContain("Move it back.", Case.Sensitive, "the rollback notes are kept");
        var draft = await Call(host, HttpMethod.Get, $"/api/drafts/{id}", TestUsers.Vera);
        draft["pullRequest"]!["status"]!.GetValue<string>().ShouldBe("approved", "the reviewer's latest review counts");
        var patches = _api.Requests.Count(r => r.Method == "PATCH");
        await prs.RefreshAsync(Token);
        _api.Requests.Count(r => r.Method == "PATCH").ShouldBe(patches, "an unchanged session is not described again");

        _api.Merged = true;
        await prs.RefreshAsync(Token);
        await Call(host, HttpMethod.Get, $"/api/drafts/{id}", TestUsers.Vera, expected: HttpStatusCode.NotFound);
        (await Call(host, HttpMethod.Get, "/api/drafts", TestUsers.Vera)).AsArray().ShouldBeEmpty();
    }

    [Fact]
    public async Task An_Abandoned_Pull_Request_Opens_The_Session_Again_And_Save_Pr_Opens_A_New_One()
    {
        var host = await GitHubAsync();
        var id = await SessionWithAnEditAsync(host);
        await Call(host, HttpMethod.Post, $"/api/drafts/{id}/pull-request", TestUsers.Jane, "{}");

        _api.Closed = true;
        await host.Service<PullRequestService>().RefreshAsync(Token);
        var draft = await Call(host, HttpMethod.Get, $"/api/drafts/{id}", TestUsers.Jane);
        draft["status"]!.GetValue<string>().ShouldBe("open");
        draft["pullRequest"]!["status"]!.GetValue<string>().ShouldBe("abandoned");

        _api.Closed = false;
        await Call(host, HttpMethod.Post, $"/api/drafts/{id}/pull-request", TestUsers.Jane, "{}");
        _api.Requests.Count(r => r.Method == "POST" && r.Path == "/repos/acme/landscape/pulls").ShouldBe(2);
    }

    [Fact]
    public async Task Azure_DevOps_Gets_A_Short_Description_With_Labels_And_Completed_Is_Merged()
    {
        var host = await StartAsync("--Atlas:Editing:Host=azure-devops", "--Atlas:Editing:AzureDevOps:Organization=https://dev.azure.test/contoso",
            "--Atlas:Editing:AzureDevOps:Project=IT Ops", "--Atlas:Editing:AzureDevOps:Repository=landscape", "--Atlas:Editing:AzureDevOps:Token=pat");
        var id = await SessionWithAnEditAsync(host);

        var draft = await Call(host, HttpMethod.Post, $"/api/drafts/{id}/pull-request", TestUsers.Jane, "{}");

        draft["pullRequest"]!["url"]!.GetValue<string>().ShouldBe("https://dev.azure.test/contoso/IT%20Ops/_git/landscape/pullrequest/12");
        var open = _api.Requests.Single(r => r.Method == "POST");
        open.Path.ShouldBe("/contoso/IT%20Ops/_apis/git/repositories/landscape/pullrequests");
        open.Query.ShouldBe("?api-version=7.1");
        open.Authorization.ShouldBe($"Basic {Convert.ToBase64String(Encoding.UTF8.GetBytes(":pat"))}");
        var body = JsonNode.Parse(open.Body)!;
        body["sourceRefName"]!.GetValue<string>().ShouldBe("refs/heads/atlas/edit/jane/move-web-to-app");
        body["description"]!.GetValue<string>().Length.ShouldBeLessThanOrEqualTo(4000);
        body["labels"]!.AsArray().Select(l => l!["name"]!.GetValue<string>()).ShouldContain("atlas");

        _api.Merged = true;
        await host.Service<PullRequestService>().RefreshAsync(Token);
        await Call(host, HttpMethod.Get, $"/api/drafts/{id}", TestUsers.Vera, expected: HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task Without_A_Host_Save_Pr_Pushes_And_Submits()
    {
        var host = await StartAsync();
        var id = await SessionWithAnEditAsync(host);

        (await Call(host, HttpMethod.Get, "/api/auth", TestUsers.Jane))["pullRequests"]!.GetValue<string>().ShouldBe("none");
        var draft = await Call(host, HttpMethod.Post, $"/api/drafts/{id}/pull-request", TestUsers.Jane, "{}");

        draft["status"]!.GetValue<string>().ShouldBe("submitted");
        draft["pullRequest"]!["host"]!.GetValue<string>().ShouldBe("none");
        draft["pullRequest"]!["url"].ShouldBeNull();
        Git.Run(_repo.Path, "show", "atlas/edit/jane/move-web-to-app:landscape.atlas").ShouldContain("zone app");
        _api.Requests.ShouldBeEmpty();
    }

    [Fact]
    public void A_Host_Without_Its_Settings_Stops_The_Start()
    {
        Should.Throw<InvalidOperationException>(() => AtlasServer.Build(["--Atlas:Editing:Host=github", "--Atlas:Source:Repository=https://github.com/acme/landscape.git"]))
            .Message.ShouldContain("Atlas__Editing__GitHub__Token");
        Should.Throw<InvalidOperationException>(() => AtlasServer.Build(["--Atlas:Editing:Host=github", "--Atlas:Editing:GitHub:Token=t", "--Atlas:Source:Repository=/srv/landscape"]))
            .Message.ShouldContain("GitHub:Repository");
        Should.Throw<InvalidOperationException>(() => AtlasServer.Build(["--Atlas:Editing:Host=gitlab"]))
            .Message.ShouldContain("none, github or azure-devops");
    }

    [Theory]
    [InlineData("https://github.com/acme/landscape.git", "acme/landscape")]
    [InlineData("https://oauth2:token@github.com/acme/landscape", "acme/landscape")]
    [InlineData("git@github.com:acme/landscape.git", "acme/landscape")]
    [InlineData("ssh://git@github.com/acme/landscape.git", "acme/landscape")]
    [InlineData("https://gitlab.com/acme/landscape.git", null)]
    [InlineData("/srv/landscape", null)]
    public void GitHub_Repository_From_The_Source_Url(string url, string? expected) =>
        PullRequestHosts.GitHubRepository(url).ShouldBe(expected);

    [Theory]
    [InlineData("https://dev.azure.com/contoso/IT%20Ops/_git/landscape")]
    [InlineData("https://contoso@dev.azure.com/contoso/IT%20Ops/_git/landscape")]
    [InlineData("https://contoso.visualstudio.com/IT%20Ops/_git/landscape")]
    [InlineData("git@ssh.dev.azure.com:v3/contoso/IT%20Ops/landscape")]
    public void Azure_Repository_From_The_Source_Url(string url) =>
        PullRequestHosts.AzureRepository(url).ShouldBe(("https://dev.azure.com/contoso", "IT Ops", "landscape"));

    [Fact]
    public void A_Long_Impact_Is_Shortened_To_The_Hosts_Limit_And_The_Rest_Stays()
    {
        var draft = new DraftInfo
        {
            Id = "d1",
            Title = "t",
            Reason = "Because.",
            Branch = "atlas/edit/jane/t",
            BaseBranch = "main",
            CreatedBy = new Auth.AtlasUser("u", "Jane Doe", null),
            Changes = 1,
        };
        var report = new Analysis.ImpactReport { Risk = "low", FlowsAdded = [new("f1", "web", "db", "tcp", "5432", "missing")] };
        var impact = new ImpactResponse(report, string.Concat(Enumerable.Repeat("- a long line of impact\n", 400)), "aaa", "bbb");

        var text = PullRequestText.Description(draft, impact, "Undo it.", null, 4000);

        text.Length.ShouldBeLessThanOrEqualTo(4000);
        text.ShouldContain("shortened to the host's limit");
        text.ShouldContain("## Why\n\nBecause.");
        text.ShouldContain("## Rollback\n\nUndo it.");
        text.ShouldContain("close the firewall flows opened for this change again:\n\n- web → db tcp/5432");
        text.ShouldContain("Edited by Jane Doe");
    }

    /// <summary>GitHub's and Azure DevOps' REST APIs, as far as Atlas uses them.</summary>
    private sealed class FakeApi : HttpMessageHandler
    {
        public sealed record Call(string Method, string Path, string Query, string Body, string? Authorization);

        private readonly ConcurrentQueue<Call> _calls = new();

        public IReadOnlyList<Call> Requests => [.. _calls];

        public HttpStatusCode? Fail { get; set; }

        public bool Merged { get; set; }

        public bool Closed { get; set; }

        public string Reviews { get; set; } = "[]";

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            var body = request.Content is null ? "" : await request.Content.ReadAsStringAsync(cancellationToken);
            var uri = request.RequestUri!;
            _calls.Enqueue(new Call(request.Method.Method, uri.AbsolutePath, uri.Query, body, request.Headers.Authorization?.ToString()));
            if (Fail is { } fail)
            {
                return Json(fail, """{"message":"Bad credentials"}""");
            }

            var path = uri.AbsolutePath;
            if (uri.Host == "api.github.test")
            {
                return (request.Method.Method, path) switch
                {
                    ("POST", "/repos/acme/landscape/pulls") => Json(HttpStatusCode.Created, Pull(_calls.Count(c => c.Method == "POST" && c.Path == path) == 1 ? 7 : 8)),
                    ("GET", _) when path.EndsWith("/reviews", StringComparison.Ordinal) => Json(HttpStatusCode.OK, Reviews),
                    ("GET" or "PATCH", _) when path.StartsWith("/repos/acme/landscape/pulls/", StringComparison.Ordinal) => Json(HttpStatusCode.OK, Pull(int.Parse(path.Split('/')[^1], System.Globalization.CultureInfo.InvariantCulture))),
                    ("POST" or "DELETE", _) when path.Contains("/labels", StringComparison.Ordinal) => Json(HttpStatusCode.OK, "[]"),
                    _ => Json(HttpStatusCode.NotFound, """{"message":"Not Found"}"""),
                };
            }

            var status = Merged ? "completed" : Closed ? "abandoned" : "active";
            return Json(HttpStatusCode.OK, $$$"""{"pullRequestId":12,"status":"{{{status}}}","reviewers":[],"lastMergeCommit":{"commitId":"abc"}}""");
        }

        private string Pull(int number) =>
            $$"""{"number":{{number}},"html_url":"https://github.test/acme/landscape/pull/{{number}}","state":"{{(Merged || Closed ? "closed" : "open")}}","merged":{{(Merged ? "true" : "false")}},"merge_commit_sha":"{{(Merged ? "abc123" : "")}}"}""";

        private static HttpResponseMessage Json(HttpStatusCode status, string json) =>
            new(status) { Content = new StringContent(json, Encoding.UTF8, "application/json") };
    }
}
