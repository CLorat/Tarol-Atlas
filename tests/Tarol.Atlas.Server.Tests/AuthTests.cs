using System.Net;
using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text.Json.Nodes;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Protocols.OpenIdConnect;
using Microsoft.IdentityModel.Tokens;

namespace Tarol.Atlas.Server.Tests;

/// <summary>
/// Login with an identity provider (ADR-003 §1): real signed JWTs shaped like Zitadel's and Entra ID's; the provider's
/// metadata is replaced by a local signing key.
/// </summary>
public sealed class AuthTests : IAsyncDisposable
{
    private const string Issuer = "http://issuer.test";
    private static readonly RsaSecurityKey Key = new(RSA.Create(2048)) { KeyId = "test" };
    private static readonly string[] EditorRoles = ["Atlas.Editor"];
    private static readonly System.Collections.Concurrent.ConcurrentBag<string> Failures = [];
    private int _userInfoCalls;
    private WebApplication? _app;
    private HttpClient? _client;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    public async ValueTask DisposeAsync()
    {
        _client?.Dispose();
        if (_app is not null)
        {
            await _app.StopAsync();
            await _app.DisposeAsync();
        }
    }

    private async Task<HttpClient> StartAsync(string provider, string audience, params string[] more)
    {
        _app = AtlasServer.Build(
        [
            "--environment", "Testing", $"--Atlas:Source:Path={AtlasHost.Example}", $"--Atlas:Auth:Provider={provider}",
            $"--Atlas:Auth:Authority={Issuer}", $"--Atlas:Auth:Audience={audience}", "--Atlas:Auth:AllowHttp=true",
            "--Atlas:Auth:ClientId=atlas-web", .. more,
        ], b =>
        {
            b.WebHost.UseTestServer();
            b.Services.PostConfigure<JwtBearerOptions>(JwtBearerDefaults.AuthenticationScheme, o =>
            {
                // the provider's metadata (issuer, signing keys) replaced by the local key; never fetched
                o.Configuration = new OpenIdConnectConfiguration { Issuer = Issuer, UserInfoEndpoint = "http://localhost/test/userinfo" };
                o.ConfigurationManager = null;
                o.TokenValidationParameters.IssuerSigningKey = Key;
                o.Events.OnAuthenticationFailed = ctx =>
                {
                    Failures.Add(ctx.Exception.Message);
                    return Task.CompletedTask;
                };
            });
            // the provider's userinfo endpoint, as Zitadel answers it for a token without a name
            b.Services.AddHttpClient(Tarol.Atlas.Server.Auth.UserInfo.Client).ConfigurePrimaryHttpMessageHandler(() => new FakeUserInfo(this));
        });
        await _app.StartAsync(Token);
        _client = _app.GetTestClient();
        return _client;
    }

    private static string Jwt(string audience, Dictionary<string, object> claims, string issuer = Issuer, bool named = true) =>
        new JsonWebTokenHandler().CreateToken(new SecurityTokenDescriptor
        {
            Issuer = issuer,
            Audience = audience,
            Expires = TimeProvider.System.GetUtcNow().UtcDateTime.AddMinutes(5),   // the server checks it against its clock
            Claims = named
                ? new Dictionary<string, object>(claims) { ["sub"] = "u1", ["name"] = "Jane Doe", ["email"] = "jane@example.com" }
                : new Dictionary<string, object>(claims) { ["sub"] = "u1" },
            SigningCredentials = new SigningCredentials(Key, SecurityAlgorithms.RsaSha256),
        });

    /// <summary>Zitadel puts project roles in an object keyed by role, with the granting organisations inside.</summary>
    private static Dictionary<string, object> ZitadelRoles(string project, params string[] roles) => new()
    {
        [$"urn:zitadel:iam:org:project:{project}:roles"] = roles.ToDictionary(r => r, object (_) => new Dictionary<string, object> { ["org1"] = "example.com" }),
    };

    private static async Task<HttpResponseMessage> Get(HttpClient client, string url, string? token)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, new Uri(url, UriKind.Relative));
        if (token is not null)
        {
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        }

        return await client.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, Token);
    }

    [Fact]
    public async Task With_A_Provider_Nothing_Is_Readable_Without_A_Login()
    {
        var client = await StartAsync("zitadel", "atlas-project");

        (await Get(client, "/api/landscape", null)).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
        (await Get(client, "/api/model", null)).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
        (await Get(client, "/api/drafts", null)).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
        (await Get(client, "/health/live", null)).StatusCode.ShouldBe(HttpStatusCode.OK);

        var auth = JsonNode.Parse(await (await Get(client, "/api/auth", null)).Body())!;
        auth["provider"]!.GetValue<string>().ShouldBe("zitadel");
        auth["projectId"]!.GetValue<string>().ShouldBe("atlas-project");
        auth["clientId"]!.GetValue<string>().ShouldBe("atlas-web");
        auth["allowHttp"]!.GetValue<bool>().ShouldBeTrue();
        auth["roles"]!.AsArray().ShouldBeEmpty();
    }

    [Fact]
    public async Task A_Zitadel_Viewer_Reads_And_Cannot_Edit()
    {
        var client = await StartAsync("zitadel", "atlas-project");
        var token = Jwt("atlas-project", ZitadelRoles("atlas-project", "viewer"));

        var r = await Get(client, "/api/landscape", token);
        r.StatusCode.ShouldBe(HttpStatusCode.OK, string.Join("\n", Failures));
        var auth = JsonNode.Parse(await (await Get(client, "/api/auth", token)).Body())!;
        auth["user"]!["name"]!.GetValue<string>().ShouldBe("Jane Doe");
        auth["roles"]!.AsArray().Select(r => r!.GetValue<string>()).ShouldBe(["viewer"]);

        using var post = new HttpRequestMessage(HttpMethod.Post, new Uri("/api/drafts", UriKind.Relative))
        {
            Content = new StringContent("""{"title":"t","reason":"r"}""", System.Text.Encoding.UTF8, "application/json"),
        };
        post.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        (await client.SendAsync(post, Token)).StatusCode.ShouldBe(HttpStatusCode.Forbidden);
    }

    [Fact]
    public async Task A_Token_Without_A_Name_Is_Named_From_Userinfo_Once()
    {
        var client = await StartAsync("zitadel", "atlas-project");
        var token = Jwt("atlas-project", ZitadelRoles("atlas-project", "editor"), named: false);

        for (var i = 0; i < 3; i++)
        {
            var auth = JsonNode.Parse(await (await Get(client, "/api/auth", token)).Body())!;
            auth["user"]!["name"]!.GetValue<string>().ShouldBe("Max Mustermann");
            auth["user"]!["email"]!.GetValue<string>().ShouldBe("max@example.com");
        }

        _userInfoCalls.ShouldBe(1, "kept per user");
        (await Get(client, "/api/auth", Jwt("atlas-project", [], named: true))).StatusCode.ShouldBe(HttpStatusCode.OK);
        _userInfoCalls.ShouldBe(1, "a token with a name is not looked up");
    }

    [Fact]
    public async Task A_Login_Without_A_Role_Is_Forbidden_And_A_Foreign_Token_Is_Refused()
    {
        var client = await StartAsync("zitadel", "atlas-project");

        (await Get(client, "/api/landscape", Jwt("atlas-project", []))).StatusCode.ShouldBe(HttpStatusCode.Forbidden);
        (await Get(client, "/api/landscape", Jwt("other-project", ZitadelRoles("other-project", "viewer")))).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
        (await Get(client, "/api/landscape", Jwt("atlas-project", ZitadelRoles("atlas-project", "viewer"), "http://evil.test"))).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task Entra_App_Roles_Are_Mapped_By_Configuration()
    {
        var client = await StartAsync("entra", "api://atlas", "--Atlas:Auth:Roles:Viewer=Atlas.Viewer", "--Atlas:Auth:Roles:Editor=Atlas.Editor");
        var token = Jwt("api://atlas", new Dictionary<string, object> { ["roles"] = EditorRoles });

        var auth = JsonNode.Parse(await (await Get(client, "/api/auth", token)).Body())!;
        auth["roles"]!.AsArray().Select(r => r!.GetValue<string>()).ShouldBe(["viewer", "editor"]);

        // an editor passes the role check; the example is a folder, so the session itself is refused
        using var post = new HttpRequestMessage(HttpMethod.Post, new Uri("/api/drafts", UriKind.Relative))
        {
            Content = new StringContent("""{"title":"t","reason":"r"}""", System.Text.Encoding.UTF8, "application/json"),
        };
        post.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        var response = await client.SendAsync(post, Token);
        response.StatusCode.ShouldBe(HttpStatusCode.Conflict);
        (await response.Body()).ShouldContain("Editing.NoRepository");
    }

    [Fact]
    public async Task Live_Updates_Take_The_Token_From_The_Query()
    {
        var client = await StartAsync("zitadel", "atlas-project");
        var token = Jwt("atlas-project", ZitadelRoles("atlas-project", "viewer"));

        (await Get(client, "/api/events", null)).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
        using var stream = await Get(client, $"/api/events?access_token={token}", null);
        stream.StatusCode.ShouldBe(HttpStatusCode.OK);
        stream.Content.Headers.ContentType!.MediaType.ShouldBe("text/event-stream");
        (await Get(client, $"/api/model?access_token={token}", null)).StatusCode.ShouldBe(HttpStatusCode.Unauthorized, "only streams take the query");
    }

    [Fact]
    public async Task Without_A_Provider_Everyone_Reads_And_Nobody_Edits()
    {
        await using var host = await AtlasHost.StartAsync($"--Atlas:Source:Path={AtlasHost.Example}");
        await host.WaitAsync(i => i["revision"] is not null, "loaded");

        var auth = await host.JsonAsync("/api/auth");
        auth["provider"]!.GetValue<string>().ShouldBe("none");
        auth["roles"]!.AsArray().Select(r => r!.GetValue<string>()).ShouldBe(["viewer"]);
        (await host.Client.Post("/api/drafts")).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public void An_Unknown_Provider_Stops_The_Start()
    {
        Should.Throw<InvalidOperationException>(() => AtlasServer.Build(["--Atlas:Auth:Provider=okta", $"--Atlas:Auth:Authority={Issuer}"]))
            .Message.ShouldContain("none, zitadel or entra");
        Should.Throw<InvalidOperationException>(() => AtlasServer.Build(["--Atlas:Auth:Provider=entra"]))
            .Message.ShouldContain("Authority");
    }

    private sealed class FakeUserInfo(AuthTests test) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Interlocked.Increment(ref test._userInfoCalls);
            var ok = request.RequestUri == new Uri("http://localhost/test/userinfo") && request.Headers.Authorization?.Scheme == "Bearer";
            return Task.FromResult(ok
                ? new HttpResponseMessage(HttpStatusCode.OK)
                {
                    Content = new StringContent("""{"sub":"u1","given_name":"Max","family_name":"Mustermann","preferred_username":"max","email":"max@example.com"}""", System.Text.Encoding.UTF8, "application/json"),
                }
                : new HttpResponseMessage(HttpStatusCode.Unauthorized));
        }
    }
}
