using System.Net;

namespace Atlas.Tests;

/// <summary>
/// The GLPI that Atlas will push to (D-44), started by <see cref="GlpiFixture"/>: the API client is signed in and can write
/// and read back, and a client with the wrong secret gets no token. Nothing in Atlas talks to GLPI yet; these tests prove
/// the setup the sync will build on.
/// </summary>
[Trait("Category", "Integration")]
public sealed class GlpiTests(GlpiFixture glpi) : IClassFixture<GlpiFixture>
{
    [Fact]
    public async Task A_location_written_through_the_API_reads_back()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var name = "Atlas probe " + Guid.NewGuid().ToString("N")[..8];

        using var created = await glpi.Api.PostAsJsonAsync(
            "Dropdowns/Location", new GlpiLocation(name, "made by GlpiTests"), GlpiJson.Default.GlpiLocation, cancellationToken);
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var id = (await created.Content.ReadFromJsonAsync(GlpiJson.Default.GlpiCreated, cancellationToken))!.Id;

        var location = await glpi.Api.GetFromJsonAsync($"Dropdowns/Location/{id}", GlpiJson.Default.GlpiLocation, cancellationToken);
        Assert.NotNull(location);
        Assert.Equal(name, location.Name);
        Assert.Equal("made by GlpiTests", location.Comment);
    }

    [Fact]
    public async Task A_wrong_client_secret_gets_no_token() =>
        Assert.Null(await glpi.Token("not-the-secret", TestContext.Current.CancellationToken));
}
