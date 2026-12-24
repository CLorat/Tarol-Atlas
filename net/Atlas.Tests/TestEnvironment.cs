using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;

namespace Atlas.Tests;

/// <summary>A host environment by name, for what the host wires by environment (the sign-in, the store).</summary>
internal sealed class TestEnvironment(string name) : IHostEnvironment
{
    /// <summary>Development: where the store may be in memory without being asked for.</summary>
    public static TestEnvironment Development => new("Development");

    public string EnvironmentName { get; set; } = name;
    public string ApplicationName { get; set; } = "Atlas.Host";
    public string ContentRootPath { get; set; } = AppContext.BaseDirectory;
    public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
}
