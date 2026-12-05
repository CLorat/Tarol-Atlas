using System.Security.Claims;
using System.Text.Encodings.Web;
using Microsoft.AspNetCore.Authentication;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace Tarol.Atlas.Server.Tests;

/// <summary>
/// A login for tests: <c>X-Test-User: id;name;email;role,role</c>. Stands in for Zitadel or Entra ID, whose tokens give the
/// same claims (sub, name, email, role).
/// </summary>
internal sealed class TestUsers(IOptionsMonitor<AuthenticationSchemeOptions> options, ILoggerFactory logger, UrlEncoder encoder)
    : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
{
    public const string Name = "Test";

    public static void Register(IServiceCollection services) =>
        services.AddAuthentication(Name).AddScheme<AuthenticationSchemeOptions, TestUsers>(Name, _ => { });

    protected override Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        var header = Request.Headers["X-Test-User"].ToString();
        if (header.Length == 0)
        {
            return Task.FromResult(AuthenticateResult.NoResult());
        }

        var parts = header.Split(';');
        var claims = new List<Claim> { new("sub", parts[0]), new("name", parts[1]) };
        if (parts.Length > 2 && parts[2].Length > 0)
        {
            claims.Add(new Claim("email", parts[2]));
        }

        foreach (var role in parts.Length > 3 ? parts[3].Split(',', StringSplitOptions.RemoveEmptyEntries) : [])
        {
            claims.Add(new Claim("role", role));
        }

        var principal = new ClaimsPrincipal(new ClaimsIdentity(claims, Name, "name", "role"));
        return Task.FromResult(AuthenticateResult.Success(new AuthenticationTicket(principal, Name)));
    }

    public static string Header(string id, string name, string? email, params string[] roles) => $"{id};{name};{email};{string.Join(',', roles)}";

    public static readonly string Jane = Header("u1", "Jane Doe", "jane@example.com", "editor");

    public static readonly string Max = Header("u2", "Max Muster", "max@example.com", "editor");

    public static readonly string Vera = Header("u3", "Vera Viewer", "vera@example.com", "viewer");
}
