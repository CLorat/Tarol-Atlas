using Atlas.Hosting;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Tarol.Search;

namespace Atlas.Tests;

/// <summary>
/// The search index version of the host: what <c>tarol generate</c> counts in <c>tarol.lock.json</c>
/// (<see cref="AtlasSearch.Version"/>) plus the one index an installation built before the count began. A host that
/// set the version instead of adding to it, or left the step out, would keep answering from an index built for other members.
/// </summary>
public sealed class SearchVersionTests
{
    [Fact]
    public async Task The_host_adds_the_index_built_before_the_count_to_the_counted_version()
    {
        await using var host = new WebApplicationFactory<Program>().WithWebHostBuilder(b =>
        {
            b.UseEnvironment("Production");
            b.UseSetting("Atlas:Seed", "");
            b.UseSetting(AtlasStorage.InMemorySetting, "true");
        });

        Assert.Equal(AtlasSearch.Version + AtlasStorage.SearchIndexesBeforeTheCount, host.Services.GetRequiredService<SearchRegistry>().Version);
        Assert.Equal(1, AtlasStorage.SearchIndexesBeforeTheCount);
    }
}
