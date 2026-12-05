using System.Security.Claims;
using System.Text.Json.Serialization;

namespace Tarol.Atlas.Server.Auth;

/// <summary>
/// <c>Atlas:Auth</c> (ADR-003 §1). Without a provider the landscape is readable by everyone and nobody edits; with one every
/// API call needs a token with the viewer or the editor role.
/// </summary>
public sealed class AuthOptions
{
    /// <summary><c>none</c>, <c>zitadel</c> or <c>entra</c>.</summary>
    public string Provider { get; set; } = "none";

    /// <summary>The issuer: Zitadel's URL, or <c>https://login.microsoftonline.com/&lt;tenant&gt;/v2.0</c> for Entra ID.</summary>
    public string? Authority { get; set; }

    /// <summary>The audience of the API's tokens: Zitadel's project id, Entra's application id URI or client id.</summary>
    public string? Audience { get; set; }

    /// <summary>Zitadel: a file holding the project id (written by a setup step), used when <see cref="Audience"/> is empty.</summary>
    public string? ProjectFile { get; set; }

    /// <summary>The web app's client id (a public client with PKCE; no secret).</summary>
    public string? ClientId { get; set; }

    /// <summary>The scopes the web app asks for (Entra: <c>api://&lt;app&gt;/.default</c>).</summary>
    public List<string> Scopes { get; set; } = [];

    /// <summary>Allow an issuer on plain http (a local Zitadel in development only).</summary>
    public bool AllowHttp { get; set; }

    /// <summary>The claim values that mean viewer and editor.</summary>
    public RoleNames Roles { get; set; } = new();

    public bool Enabled => !string.Equals(Provider, "none", StringComparison.OrdinalIgnoreCase);
}

public sealed class RoleNames
{
    public string Viewer { get; set; } = "viewer";

    public string Editor { get; set; } = "editor";
}

/// <summary>Who is calling, as shown in commits, presence and the session bar.</summary>
public sealed record AtlasUser(string Id, string Name, string? Email)
{
    /// <summary>The user of a request, or null when nobody is logged in.</summary>
    public static AtlasUser? From(ClaimsPrincipal principal)
    {
        ArgumentNullException.ThrowIfNull(principal);
        if (principal.Identity?.IsAuthenticated != true)
        {
            return null;
        }

        string? Claim(params string[] types) => types.Select(principal.FindFirstValue).FirstOrDefault(v => !string.IsNullOrWhiteSpace(v));
        var id = Claim("sub", ClaimTypes.NameIdentifier, "oid") ?? "unknown";
        var email = Claim("email", ClaimTypes.Email, "preferred_username", "upn");
        var name = Claim("name", ClaimTypes.Name, "preferred_username") ?? email ?? id;
        return new AtlasUser(id, name, email is not null && email.Contains('@', StringComparison.Ordinal) ? email : null);
    }

    /// <summary>A short, branch-safe name (<c>jane-doe</c>).</summary>
    [JsonIgnore]
    public string Slug => Slugs.Of((Email?.Split('@')[0]) ?? Name, 24);
}

/// <summary>What the web app needs to know about login (<c>GET /api/auth</c>).</summary>
public sealed class AuthInfo
{
    public required string Provider { get; init; }

    public string? Authority { get; init; }

    public string? ClientId { get; init; }

    public List<string> Scopes { get; init; } = [];

    /// <summary>Zitadel: the project id (the web app asks for it as audience).</summary>
    public string? ProjectId { get; init; }

    /// <summary>The issuer is on plain http (local development).</summary>
    public bool AllowHttp { get; init; }

    public AtlasUser? User { get; init; }

    /// <summary><c>viewer</c>, <c>editor</c>; empty when not logged in.</summary>
    public List<string> Roles { get; init; } = [];

    /// <summary>Editing needs a repository source (a folder cannot be edited).</summary>
    public bool Editing { get; init; }

    /// <summary>Where Save / PR opens the pull request: <c>github</c>, <c>azure-devops</c> or <c>none</c>.</summary>
    public string PullRequests { get; init; } = "none";
}

/// <summary>The role policies; the providers' token validation is added in <see cref="AuthSetup"/>.</summary>
public static class AtlasPolicies
{
    public const string Viewer = "Atlas.Viewer";
    public const string Editor = "Atlas.Editor";

    private static readonly string[] RoleClaims = ["role", "roles", ClaimTypes.Role];

    /// <summary>Whether the user has the role (any of the usual role claim types; Zitadel's project roles claim included).</summary>
    public static bool Has(ClaimsPrincipal user, string role)
    {
        ArgumentNullException.ThrowIfNull(user);
        return user.Identity?.IsAuthenticated == true
            && user.Claims.Any(c => (RoleClaims.Contains(c.Type) || c.Type.StartsWith("urn:zitadel:iam:org:project:", StringComparison.Ordinal)
                && c.Type.EndsWith(":roles", StringComparison.Ordinal)) && Values(c).Contains(role));
    }

    /// <summary>A role claim's values: a plain value, a JSON array, or Zitadel's object keyed by role.</summary>
    private static IEnumerable<string> Values(Claim c)
    {
        var v = c.Value.Trim();
        if (v.StartsWith('{') || v.StartsWith('['))
        {
            using var doc = System.Text.Json.JsonDocument.Parse(v);
            return doc.RootElement.ValueKind == System.Text.Json.JsonValueKind.Object
                ? [.. doc.RootElement.EnumerateObject().Select(p => p.Name)]
                : [.. doc.RootElement.EnumerateArray().Select(e => e.GetString() ?? "")];
        }

        return [v];
    }

    public static List<string> RolesOf(ClaimsPrincipal user, AuthOptions options)
    {
        ArgumentNullException.ThrowIfNull(options);
        var editor = Has(user, options.Roles.Editor);
        var viewer = editor || Has(user, options.Roles.Viewer);
        return [.. new[] { viewer ? "viewer" : null, editor ? "editor" : null }.OfType<string>()];
    }
}

/// <summary>Short lowercase names for branches and ids.</summary>
public static class Slugs
{
    public static string Of(string text, int max)
    {
        ArgumentNullException.ThrowIfNull(text);
        var sb = new System.Text.StringBuilder();
        foreach (var c in text.Normalize(System.Text.NormalizationForm.FormD).ToLowerInvariant())
        {
            if (c is (>= 'a' and <= 'z') or (>= '0' and <= '9'))
            {
                sb.Append(c);
            }
            else if (System.Globalization.CharUnicodeInfo.GetUnicodeCategory(c) == System.Globalization.UnicodeCategory.NonSpacingMark)
            {
                continue;
            }
            else if (sb.Length > 0 && sb[^1] != '-')
            {
                sb.Append('-');
            }
        }

        var slug = sb.ToString().Trim('-');
        if (slug.Length > max)
        {
            slug = slug[..max].TrimEnd('-');
        }

        return slug.Length == 0 ? "x" : slug;
    }
}
