using System.Globalization;
using System.Net;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;

// usage: Tarol.Atlas.ZitadelSetup <issuer> <dir> <web origin>…
// Waits for <dir>/admin.pat (written by Zitadel's first instance), then writes
//   <dir>/web.txt      the web app's client id (a user-agent app: PKCE, no secret)
//   <dir>/users.txt    "user <login> <password> <roles>" (passwords generated per run)
//   <dir>/clients.txt  "client <name> <client id> <secret> <roles>" (machine users, client credentials, for scripts)
//   <dir>/project.txt  the project id, the API's audience; written last, so its presence means the setup is complete
if (args.Length < 3)
{
    Console.Error.WriteLine("usage: Tarol.Atlas.ZitadelSetup <issuer> <dir> <web origin>…");
    return 2;
}

var (issuer, dir, origins) = (args[0], args[1], args[2..]);
var patFile = Path.Combine(dir, "admin.pat");
for (var i = 0; i < 480 && !(File.Exists(patFile) && new FileInfo(patFile).Length > 0); i++)
{
    await Task.Delay(500);
}

using var api = new HttpClient { BaseAddress = new Uri(issuer) };
api.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", (await File.ReadAllTextAsync(patFile)).Trim());

var project = (await Call(HttpMethod.Post, "/management/v1/projects", """{"name":"atlas","projectRoleAssertion":true}""")).GetProperty("id").GetString()!;
_ = await Call(HttpMethod.Post, $"/management/v1/projects/{project}/roles/_bulk",
    """{"roles":[{"key":"viewer","displayName":"Atlas viewer"},{"key":"editor","displayName":"Atlas editor"}]}""");

// the web app: the app's own URL is its redirect and post-logout URI (dev mode allows http); JWT access tokens with the roles
var redirects = string.Join(',', origins.Select(o => $"\"{o.TrimEnd('/')}/\""));
var web = await Call(HttpMethod.Post, $"/management/v1/projects/{project}/apps/oidc", $$"""
    {"name":"atlas-web","redirectUris":[{{redirects}}],"postLogoutRedirectUris":[{{redirects}}],
     "responseTypes":["OIDC_RESPONSE_TYPE_CODE"],"grantTypes":["OIDC_GRANT_TYPE_AUTHORIZATION_CODE","OIDC_GRANT_TYPE_REFRESH_TOKEN"],
     "appType":"OIDC_APP_TYPE_USER_AGENT","authMethodType":"OIDC_AUTH_METHOD_TYPE_NONE","devMode":true,
     "accessTokenType":"OIDC_TOKEN_TYPE_JWT","accessTokenRoleAssertion":true,"idTokenRoleAssertion":true,"idTokenUserinfoAssertion":true}
    """);
await File.WriteAllTextAsync(Path.Combine(dir, "web.txt"), web.GetProperty("clientId").GetString() + "\n");

var users = new StringBuilder();
foreach (var (login, first, last, roles) in new[]
{
    ("jane", "Jane", "Doe", new[] { "viewer", "editor" }),
    ("max", "Max", "Mustermann", new[] { "viewer", "editor" }),
    ("vera", "Vera", "Viewer", new[] { "viewer" }),
    ("nora", "Nora", "Norole", Array.Empty<string>()),
})
{
    var password = "Atlas-" + Convert.ToHexStringLower(System.Security.Cryptography.RandomNumberGenerator.GetBytes(6)) + "-A1!";
    var user = (await Call(HttpMethod.Post, "/management/v1/users/human/_import", $$"""
        {"userName":"{{login}}","profile":{"firstName":"{{first}}","lastName":"{{last}}"},"email":{"email":"{{login}}@atlas.example","isEmailVerified":true},
         "password":"{{password}}","passwordChangeRequired":false}
        """)).GetProperty("userId").GetString()!;
    await Grant(user, roles);
    users.Append(CultureInfo.InvariantCulture, $"user {login} {password} {string.Join(',', roles)}\n");
}

await File.WriteAllTextAsync(Path.Combine(dir, "users.txt"), users.ToString());

var clients = new StringBuilder();
foreach (var (name, roles) in new[] { ("viewer-bot", new[] { "viewer" }), ("editor-bot", new[] { "viewer", "editor" }) })
{
    var user = (await Call(HttpMethod.Post, "/management/v1/users/machine", $$"""{"userName":"{{name}}","name":"{{name}}","accessTokenType":"ACCESS_TOKEN_TYPE_JWT"}""")).GetProperty("userId").GetString()!;
    var secret = await Call(HttpMethod.Put, $"/management/v1/users/{user}/secret");
    await Grant(user, roles);
    clients.Append(CultureInfo.InvariantCulture, $"client {name} {secret.GetProperty("clientId").GetString()} {secret.GetProperty("clientSecret").GetString()} {string.Join(',', roles)}\n");
}

await File.WriteAllTextAsync(Path.Combine(dir, "clients.txt"), clients.ToString());

// Zitadel v4 sends authorize requests to login v2, a separate application this AppHost does not run; the login built into
// Zitadel (v1) serves the web app instead. No "set up a second factor?" prompt on a user's first sign-in.
_ = await Call(HttpMethod.Put, "/v2/features/instance", """{"loginV2":{"required":false}}""");
_ = await Call(HttpMethod.Put, "/admin/v1/policies/login", """
    {"allowUsernamePassword":true,"allowRegister":false,"allowExternalIdp":false,"passwordlessType":"PASSWORDLESS_TYPE_NOT_ALLOWED",
     "passwordCheckLifetime":"864000s","externalLoginCheckLifetime":"864000s","mfaInitSkipLifetime":"0s",
     "secondFactorCheckLifetime":"64800s","multiFactorCheckLifetime":"43200s"}
    """);
await File.WriteAllTextAsync(Path.Combine(dir, "project.txt"), project);
Console.WriteLine($"Zitadel provisioned: project {project}; users jane and max (editor), vera (viewer), nora (no role); passwords in {dir}/users.txt");
return 0;

async Task Grant(string user, string[] roles)
{
    if (roles.Length > 0)
    {
        _ = await Call(HttpMethod.Post, $"/management/v1/users/{user}/grants",
            $$"""{"projectId":"{{project}}","roleKeys":[{{string.Join(',', roles.Select(r => $"\"{r}\""))}}]}""");
    }
}

async Task<JsonElement> Call(HttpMethod method, string path, string body = "{}")
{
    for (var attempt = 0; ; attempt++)
    {
        try
        {
            using var request = new HttpRequestMessage(method, new Uri(path, UriKind.Relative)) { Content = new StringContent(body, Encoding.UTF8, "application/json") };
            using var response = await api.SendAsync(request);
            if (response.StatusCode == HttpStatusCode.ServiceUnavailable && attempt < 240)   // the first instance is still being set up
            {
                await Task.Delay(500);
                continue;
            }

            if (!response.IsSuccessStatusCode)
            {
                throw new InvalidOperationException($"{method} {path}: {(int)response.StatusCode} {await response.Content.ReadAsStringAsync()}");
            }

            return JsonElement.Parse(await response.Content.ReadAsStringAsync());
        }
        catch (HttpRequestException) when (attempt < 240)
        {
            await Task.Delay(500);
        }
    }
}
