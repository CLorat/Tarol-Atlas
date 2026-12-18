using System.Security.Claims;
using Atlas.Hosting;
using Tarol.Changes;
using Tarol.Changes.AspNetCore;
using Tarol.Persistence;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Abstractions;

namespace Atlas.Tests;

/// <summary>
/// The host's sign-in by environment (AtlasSignIn): Development may ask for roles by header, Staging is one fixed test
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
            ["Atlas:TestUser:User"] = "test",
            ["Atlas:TestUser:Roles"] = "viewer,editor",
            ["Atlas:TestUser:Tenant"] = Tenant,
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

        Assert.Contains("Atlas:TestUser:User", error.Message, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Production_signs_nobody_in()
    {
        var settings = new Dictionary<string, string?> { ["Atlas:TestUser:User"] = "test", ["Atlas:Dev:User"] = "dev" };

        Assert.Null(await Authenticate(Environments.Production, settings, rolesHeader: "editor"));
    }

    [Fact]
    public void The_seed_fills_the_test_users_tenant()
    {
        using var services = Services(Environments.Staging, new() { ["Atlas:TestUser:User"] = "test", ["Atlas:TestUser:Tenant"] = Tenant });

        Assert.Equal(Guid.Parse(Tenant), AtlasSignIn.SeedTenant(services));
    }

    // D-78: Entra ID is wired, not configured on the test site; without its section nothing changes
    private const string Directory = "72f988bf-86f1-41af-91ab-2d7cd011db47";

    [Fact]
    public async Task Without_Entra_ID_the_host_signs_in_as_before()
    {
        var settings = new Dictionary<string, string?> { ["Atlas:TestUser:User"] = "test", ["Atlas:TestUser:Roles"] = "viewer" };
        await using var services = TarolServices(Environments.Staging, settings);

        var user = await Authenticate(services, rolesHeader: "admin");

        Assert.Equal("test", user?.FindFirst("sub")?.Value);
        Assert.Equal(DevelopmentSignIn.SchemeName, (await services.GetRequiredService<IAuthenticationSchemeProvider>().GetDefaultAuthenticateSchemeAsync())?.Name);
    }

    [Fact]
    public async Task With_Entra_ID_configured_a_bearer_token_is_required_and_the_test_user_is_gone()
    {
        var settings = new Dictionary<string, string?>
        {
            ["Atlas:TestUser:User"] = "test",
            ["Atlas:EntraId:TenantId"] = Directory,
            ["Atlas:EntraId:ClientId"] = "1b2c3d4e-0000-4000-8000-00000000a71a",
        };
        await using var services = TarolServices(Environments.Staging, settings);

        Assert.Equal("Bearer", (await services.GetRequiredService<IAuthenticationSchemeProvider>().GetDefaultAuthenticateSchemeAsync())?.Name);
        Assert.Null(await Authenticate(services, rolesHeader: "editor"));
        Assert.Equal(Guid.Parse(Directory), AtlasSignIn.SeedTenant(services));
    }

    [Fact]
    public void Entra_ID_without_its_directory_does_not_start()
    {
        var settings = new Dictionary<string, string?> { ["Atlas:EntraId:ClientId"] = "1b2c3d4e-0000-4000-8000-00000000a71a", ["Atlas:EntraId:TenantId"] = "organizations" };

        var error = Assert.Throws<InvalidOperationException>(() => TarolServices(Environments.Production, settings));

        Assert.Contains("Atlas:EntraId:TenantId", error.Message, StringComparison.Ordinal);
    }

    [Fact]
    public void Without_Entra_ID_the_app_is_told_to_call_the_API_as_before()
    {
        var configuration = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?> { ["Atlas:TestUser:User"] = "test" }).Build();

        Assert.Equal("""{"entraId":null}""", AtlasSignIn.BrowserSettings(configuration));
    }

    [Fact]
    public void With_Entra_ID_the_app_is_told_the_directory_the_registration_and_the_API_scope()
    {
        const string client = "1b2c3d4e-0000-4000-8000-00000000a71a";
        var configuration = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Atlas:EntraId:TenantId"] = Directory,
            ["Atlas:EntraId:ClientId"] = client,
        }).Build();

        var settings = System.Text.Json.JsonDocument.Parse(AtlasSignIn.BrowserSettings(configuration)).RootElement.GetProperty("entraId");

        Assert.Equal(Directory, settings.GetProperty("tenantId").GetString());
        Assert.Equal(client, settings.GetProperty("clientId").GetString());
        Assert.Equal($"api://{client}/access_as_user", settings.GetProperty("apiScope").GetString());
    }

    private static ServiceProvider TarolServices(string environment, Dictionary<string, string?> settings)
    {
        var configuration = new ConfigurationBuilder().AddInMemoryCollection(settings).Build();
        var services = new ServiceCollection();
        services.AddSingleton<ILoggerFactory>(NullLoggerFactory.Instance);
        services.AddSingleton(typeof(ILogger<>), typeof(NullLogger<>));
        services.AddSingleton<IConfiguration>(configuration);
        services.AddTarol(GeneratedModule.Module).AddEndpoints().AddAtlasSignIn(new TestEnvironment(environment), configuration);
        return services.BuildServiceProvider();
    }

    private static async Task<ClaimsPrincipal?> Authenticate(ServiceProvider services, string rolesHeader)
    {
        var context = new DefaultHttpContext { RequestServices = services };
        context.Request.Headers["X-Dev-Roles"] = rolesHeader;
        var result = await context.AuthenticateAsync();
        return result.Succeeded ? result.Principal : null;
    }

    private static string[] Roles(ClaimsPrincipal user) => [.. user.FindAll("role").Select(c => c.Value)];

    private static ServiceProvider Services(string environment, Dictionary<string, string?> settings)
    {
        var configuration = new ConfigurationBuilder().AddInMemoryCollection(settings).Build();
        var services = new ServiceCollection();
        services.AddSingleton<ILoggerFactory>(NullLoggerFactory.Instance);
        services.AddAtlasSignIn(new TestEnvironment(environment), configuration);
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
        public string ApplicationName { get; set; } = "Atlas.Host";
        public string ContentRootPath { get; set; } = AppContext.BaseDirectory;
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }
}
