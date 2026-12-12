using Microsoft.Extensions.Options;

namespace Landscape.Hosting;

/// <summary>
/// How the host signs people in, by environment. There is no identity provider yet:
/// <list type="bullet">
/// <item><b>Development</b>: every request is <c>Catalogue:Dev</c> (default <c>dev</c> with <c>viewer,editor</c>); the header
/// <c>X-Dev-Roles</c> asks for other roles.</item>
/// <item><b>Staging</b> (the locked test site, docs/adr/004-test-deployment.md): every request is the fixed test user of
/// <c>Catalogue:TestUser</c>, and <c>X-Dev-Roles</c> is ignored. The section is required: without it the host does not start.
/// Only for a host that is reachable solely through a proxy that asks for a password.</item>
/// <item>Every other environment: no scheme, every call is refused.</item>
/// </list>
/// </summary>
public static class CatalogueSignIn
{
    /// <summary>The configuration section of Development's user.</summary>
    public const string DevelopmentSection = "Catalogue:Dev";

    /// <summary>The configuration section of Staging's fixed test user.</summary>
    public const string TestUserSection = "Catalogue:TestUser";

    /// <summary>Registers authentication for the environment.</summary>
    /// <param name="services">The host's services.</param>
    /// <param name="environment">The environment.</param>
    /// <param name="configuration">The configuration.</param>
    /// <returns>The services.</returns>
    /// <exception cref="InvalidOperationException">Staging without <c>Catalogue:TestUser:User</c>.</exception>
    public static IServiceCollection AddCatalogueSignIn(this IServiceCollection services, IHostEnvironment environment, IConfiguration configuration)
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
        var options = services.GetService<IOptionsMonitor<DevelopmentSignInOptions>>()?.Get(DevelopmentSignIn.SchemeName);
        return Guid.Parse(options?.Tenant ?? DevelopmentSignInOptions.DefaultTenant);
    }
}
