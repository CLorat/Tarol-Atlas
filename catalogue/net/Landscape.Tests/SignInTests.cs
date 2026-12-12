using System.Security.Claims;
using Landscape.Hosting;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Abstractions;

namespace Landscape.Tests;

/// <summary>
/// The host's sign-in by environment (CatalogueSignIn): Development may ask for roles by header, Staging is one fixed test
/// user that the header cannot change and that must be configured, every other environment signs nobody in.
/// </summary>
public sealed class SignInTests
{
    private const string Tenant = "0193f3c2-5a00-7000-8000-0000000000aa";

    [Fact]
    public async Task Development_signs_in_the_dev_user_and_honours_the_roles_header()
    {
        var user = await Authenticate(Environments.Development, new(), rolesHeader: "viewer");

        Assert.NotNull(user);
        Assert.Equal("dev", user.FindFirst("sub")?.Value);
        Assert.Equal(["viewer"], Roles(user));
    }

    [Fact]
    public async Task Staging_signs_in_the_fixed_test_user_and_ignores_the_roles_header()
    {
        var settings = new Dictionary<string, string?>
        {
            ["Catalogue:TestUser:User"] = "test",
            ["Catalogue:TestUser:Roles"] = "viewer,editor",
            ["Catalogue:TestUser:Tenant"] = Tenant,
        };

        var user = await Authenticate(Environments.Staging, settings, rolesHeader: "admin");

        Assert.NotNull(user);
        Assert.Equal("test", user.FindFirst("sub")?.Value);
        Assert.Equal(Tenant, user.FindFirst("tenant")?.Value);
        Assert.Equal(["viewer", "editor"], Roles(user));
    }

    [Fact]
    public void Staging_without_a_test_user_does_not_start()
    {
        var error = Assert.Throws<InvalidOperationException>(() => Services(Environments.Staging, new()));

        Assert.Contains("Catalogue:TestUser:User", error.Message, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Production_signs_nobody_in()
    {
        var settings = new Dictionary<string, string?> { ["Catalogue:TestUser:User"] = "test", ["Catalogue:Dev:User"] = "dev" };

        Assert.Null(await Authenticate(Environments.Production, settings, rolesHeader: "editor"));
    }

    [Fact]
    public void The_seed_fills_the_test_users_tenant()
    {
        using var services = Services(Environments.Staging, new() { ["Catalogue:TestUser:User"] = "test", ["Catalogue:TestUser:Tenant"] = Tenant });

        Assert.Equal(Guid.Parse(Tenant), CatalogueSignIn.SeedTenant(services));
    }

    private static string[] Roles(ClaimsPrincipal user) => [.. user.FindAll("role").Select(c => c.Value)];

    private static ServiceProvider Services(string environment, Dictionary<string, string?> settings)
    {
        var configuration = new ConfigurationBuilder().AddInMemoryCollection(settings).Build();
        var services = new ServiceCollection();
        services.AddSingleton<ILoggerFactory>(NullLoggerFactory.Instance);
        services.AddCatalogueSignIn(new TestEnvironment(environment), configuration);
        return services.BuildServiceProvider();
    }

    private static async Task<ClaimsPrincipal?> Authenticate(string environment, Dictionary<string, string?> settings, string rolesHeader)
    {
        await using var services = Services(environment, settings);
        var context = new DefaultHttpContext { RequestServices = services };
        context.Request.Headers["X-Dev-Roles"] = rolesHeader;
        var schemes = services.GetRequiredService<IAuthenticationSchemeProvider>();
        if (await schemes.GetDefaultAuthenticateSchemeAsync() is null)
        {
            return null;
        }
        var result = await context.AuthenticateAsync();
        return result.Succeeded ? result.Principal : null;
    }

    private sealed class TestEnvironment(string name) : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = name;
        public string ApplicationName { get; set; } = "Landscape.Host";
        public string ContentRootPath { get; set; } = AppContext.BaseDirectory;
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }
}
