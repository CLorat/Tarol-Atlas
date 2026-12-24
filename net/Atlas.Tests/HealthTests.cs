using System.Net;
using Atlas.Hosting;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Atlas.Tests;

/// <summary>
/// The image's health check (Dockerfile, D-119) asks <c>/health/ready</c>: it must answer without anybody signed in, with
/// Microsoft Entra ID configured and without, while <c>/api/me</c> refuses an anonymous call once Entra ID is on (the test
/// site's deploy failed on that: "atlas is unhealthy after 180 seconds").
/// </summary>
public sealed class HealthTests
{
    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task The_health_check_answers_anonymously_with_and_without_Entra_ID(bool entraId)
    {
        await using var host = Host(entraId);
        using var http = host.CreateClient();

        Assert.Equal(HttpStatusCode.OK, (await http.GetAsync(new Uri("/health/live", UriKind.Relative), TestContext.Current.CancellationToken)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, await Ready(http));
    }

    [Fact]
    public async Task With_Entra_ID_the_old_probe_is_refused()
    {
        await using var host = Host(entraId: true);
        using var http = host.CreateClient();

        // why the image's health check no longer asks /api/me
        Assert.Equal(HttpStatusCode.Unauthorized, (await http.GetAsync(new Uri("/api/me", UriKind.Relative), TestContext.Current.CancellationToken)).StatusCode);
    }

    // readiness waits for the operations snapshot's first poll, taken as the host starts: retried as Docker retries the probe
    private static async Task<HttpStatusCode> Ready(HttpClient http)
    {
        var status = HttpStatusCode.ServiceUnavailable;
        for (var i = 0; i < 50 && status != HttpStatusCode.OK; i++)
        {
            if (i > 0)
                await Task.Delay(200, TestContext.Current.CancellationToken);
            status = (await http.GetAsync(new Uri("/health/ready", UriKind.Relative), TestContext.Current.CancellationToken)).StatusCode;
        }
        return status;
    }

    // Production as in the image, in memory because the settings say so (D-129), without the seed; Entra ID as the test site sets it (ATLAS_ENTRA_*)
    private static WebApplicationFactory<Program> Host(bool entraId) => new WebApplicationFactory<Program>().WithWebHostBuilder(b =>
    {
        b.UseEnvironment("Production");
        b.UseSetting("Atlas:Seed", "");
        b.UseSetting(AtlasStorage.InMemorySetting, "true");
        if (entraId)
        {
            b.UseSetting("Atlas:EntraId:TenantId", "72f988bf-86f1-41af-91ab-2d7cd011db47");
            b.UseSetting("Atlas:EntraId:ClientId", "1b2c3d4e-0000-4000-8000-00000000a71a");
        }
    });
}
