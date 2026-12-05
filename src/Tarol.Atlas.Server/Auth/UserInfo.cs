using System.Collections.Concurrent;
using System.Net.Http.Headers;
using System.Security.Claims;
using System.Text.Json;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.IdentityModel.JsonWebTokens;

namespace Tarol.Atlas.Server.Auth;

/// <summary>
/// Names for commits and presence. Zitadel's access tokens carry the user id and the roles but no name or email; when a
/// token has no <c>name</c>, the provider's userinfo endpoint is asked once per user and the answer kept for ten minutes (one
/// minute when it has no name either).
/// Entra ID's tokens carry the name, so it is never asked there. A failing userinfo call leaves the token as it is.
/// </summary>
public sealed partial class UserInfo(IHttpClientFactory clients, TimeProvider time, ILogger<UserInfo> logger)
{
    /// <summary>The named <see cref="HttpClient"/> the userinfo calls use.</summary>
    public const string Client = "Atlas.UserInfo";

    private static readonly TimeSpan Lifetime = TimeSpan.FromMinutes(10);

    /// <summary>An answer without a name (a token without the <c>profile</c> scope) is asked again sooner.</summary>
    private static readonly TimeSpan NamelessLifetime = TimeSpan.FromMinutes(1);
    private readonly ConcurrentDictionary<string, (DateTimeOffset Until, Claim[] Claims)> _cache = new(StringComparer.Ordinal);

    internal async Task EnrichAsync(TokenValidatedContext context)
    {
        if (context.Principal?.Identity is not ClaimsIdentity identity || identity.FindFirst("name") is not null
            || identity.FindFirst("sub")?.Value is not { Length: > 0 } sub)
        {
            return;
        }

        var now = time.GetUtcNow();
        if (!_cache.TryGetValue(sub, out var cached) || cached.Until <= now)
        {
            var claims = await FetchAsync(context).ConfigureAwait(false);
            if (claims is null)
            {
                return;
            }

            cached = (now + (claims.Any(c => c.Type == "name") ? Lifetime : NamelessLifetime), claims);
            _cache[sub] = cached;
        }

        identity.AddClaims(cached.Claims.Where(c => identity.FindFirst(c.Type) is null));
    }

    private async Task<Claim[]?> FetchAsync(TokenValidatedContext context)
    {
        var ct = context.HttpContext.RequestAborted;
        try
        {
            var configuration = context.Options.ConfigurationManager is { } manager
                ? await manager.GetConfigurationAsync(ct).ConfigureAwait(false)
                : context.Options.Configuration;
            if (configuration?.UserInfoEndpoint is not { Length: > 0 } endpoint || context.SecurityToken is not JsonWebToken token)
            {
                return null;
            }

            using var request = new HttpRequestMessage(HttpMethod.Get, new Uri(endpoint));
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token.EncodedToken);
            using var response = await clients.CreateClient(Client).SendAsync(request, ct).ConfigureAwait(false);
            if (!response.IsSuccessStatusCode)
            {
                LogFailed(logger, endpoint, $"{(int)response.StatusCode} {response.ReasonPhrase}");
                return null;
            }

            using var json = await JsonDocument.ParseAsync(await response.Content.ReadAsStreamAsync(ct).ConfigureAwait(false), cancellationToken: ct).ConfigureAwait(false);
            var root = json.RootElement;
            string? Text(string name) => root.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String && v.GetString() is { Length: > 0 } s ? s : null;
            var given = string.Join(' ', new[] { Text("given_name"), Text("family_name") }.OfType<string>());
            var name = Text("name") ?? (given.Length > 0 ? given : null) ?? Text("preferred_username");
            return [.. new[] { ("name", name), ("email", Text("email")), ("preferred_username", Text("preferred_username")) }
                .Where(c => c.Item2 is not null).Select(c => new Claim(c.Item1, c.Item2!))];
        }
        catch (Exception e) when (e is HttpRequestException or JsonException or InvalidOperationException or TaskCanceledException)
        {
            LogFailed(logger, "userinfo", e.Message);
            return null;
        }
    }

    [LoggerMessage(Level = LogLevel.Warning, Message = "Could not read the user's name from {Endpoint}: {Error}")]
    private static partial void LogFailed(ILogger logger, string endpoint, string error);
}
