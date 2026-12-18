using Microsoft.Extensions.Options;
using Tarol.Persistence;
using Tarol.Security.EntraId;

namespace Atlas.Hosting;

/// <summary>
/// How the host signs people in. With <c>Atlas:EntraId</c> configured, Microsoft Entra ID is the identity provider in every
/// environment (D-78): Tarol's <c>AddEntraId</c>, a user is <c>Actor.User(oid)</c>, Atlas's roles are the app registration's
/// app roles (<c>viewer</c>, <c>editor</c>). It is wired, not configured on the test site (the owner, 2026-12-17). Without it,
/// by environment:
/// <list type="bullet">
/// <item><b>Development</b>: every request is <c>Atlas:Dev</c> (default <c>dev</c> with <c>viewer,editor</c>); the header
/// <c>X-Dev-Roles</c> asks for other roles.</item>
/// <item><b>Staging</b> (the locked test site, deploy/README.md): every request is the fixed test user of
/// <c>Atlas:TestUser</c>, and <c>X-Dev-Roles</c> is ignored. The section is required: without it the host does not start.
/// Only for a host that is reachable solely through a proxy that asks for a password.</item>
/// <item>Every other environment: no scheme, every call is refused.</item>
/// </list>
/// </summary>
public static class AtlasSignIn
{
    /// <summary>The configuration section of Development's user.</summary>
    public const string DevelopmentSection = "Atlas:Dev";

    /// <summary>The configuration section of Staging's fixed test user.</summary>
    public const string TestUserSection = "Atlas:TestUser";

    /// <summary>The configuration section of Microsoft Entra ID (D-78): <c>TenantId</c> and <c>ClientId</c> at least.</summary>
    public const string EntraIdSection = "Atlas:EntraId";

    /// <summary>Whether Entra ID is configured: its section names a client id.</summary>
    public static bool UsesEntraId(IConfiguration configuration) =>
        !string.IsNullOrWhiteSpace(configuration.GetSection(EntraIdSection)["ClientId"]);

    /// <summary>
    /// Registers sign-in: Entra ID when <c>Atlas:EntraId</c> is configured (D-78), else as today by environment
    /// (<see cref="AddAtlasSignIn(IServiceCollection, IHostEnvironment, IConfiguration)"/>).
    /// </summary>
    /// <exception cref="InvalidOperationException">Entra ID without a directory (tenant) id that is a Guid.</exception>
    public static TarolBuilder AddAtlasSignIn(this TarolBuilder tarol, IHostEnvironment environment, IConfiguration configuration)
    {
        if (!UsesEntraId(configuration))
        {
            tarol.Services.AddAtlasSignIn(environment, configuration);
            return tarol;
        }
        var section = configuration.GetSection(EntraIdSection);
        // Atlas has one tenant, the seed's: one directory, never "organizations"
        if (!Guid.TryParse(section["TenantId"], out _))
            throw new InvalidOperationException($"Entra ID signs in one directory: set {EntraIdSection}:TenantId to its tenant id.");
        return tarol.AddEntraId(o => section.Bind(o));
    }

    /// <summary>Registers authentication for the environment.</summary>
    /// <param name="services">The host's services.</param>
    /// <param name="environment">The environment.</param>
    /// <param name="configuration">The configuration.</param>
    /// <returns>The services.</returns>
    /// <exception cref="InvalidOperationException">Staging without <c>Atlas:TestUser:User</c>.</exception>
    public static IServiceCollection AddAtlasSignIn(this IServiceCollection services, IHostEnvironment environment, IConfiguration configuration)
    {
        if (environment.IsDevelopment())
        {
            services.AddOptions<DevelopmentSignInOptions>(DevelopmentSignIn.SchemeName)
                .Bind(configuration.GetSection(DevelopmentSection))
                .PostConfigure(o => o.RolesHeader = true);
            services.AddAuthentication(DevelopmentSignIn.SchemeName)
                .AddScheme<DevelopmentSignInOptions, DevelopmentSignIn>(DevelopmentSignIn.SchemeName, _ => { });
        }
        else if (environment.IsStaging())
        {
            var section = configuration.GetSection(TestUserSection);
            if (string.IsNullOrWhiteSpace(section["User"]))
            {
                throw new InvalidOperationException(
                    $"Staging signs every request in as a fixed test user: set {TestUserSection}:User (and :Roles, :Tenant), " +
                    "and run the host only behind a proxy that asks for a password.");
            }
            services.AddOptions<DevelopmentSignInOptions>(DevelopmentSignIn.SchemeName)
                .Bind(section)
                .PostConfigure(o => o.RolesHeader = false);
            services.AddAuthentication(DevelopmentSignIn.SchemeName)
                .AddScheme<DevelopmentSignInOptions, DevelopmentSignIn>(DevelopmentSignIn.SchemeName, _ => { });
        }
        else
        {
            services.AddAuthentication();
        }
        return services;
    }

    /// <summary>The tenant the seed fills: the signed-in user's, or <see cref="DevelopmentSignInOptions.DefaultTenant" />.</summary>
    /// <param name="services">The built host's services.</param>
    /// <returns>The tenant.</returns>
    public static Guid SeedTenant(IServiceProvider services)
    {
        // with Entra ID, the directory is the tenant (Tarol's EntraIdTenants.Of)
        if (services.GetService<IConfiguration>() is { } configuration && UsesEntraId(configuration))
            return EntraIdTenants.Of(configuration.GetSection(EntraIdSection)["TenantId"]!).Value;
        var options = services.GetService<IOptionsMonitor<DevelopmentSignInOptions>>()?.Get(DevelopmentSignIn.SchemeName);
        return Guid.Parse(options?.Tenant ?? DevelopmentSignInOptions.DefaultTenant);
    }
}
