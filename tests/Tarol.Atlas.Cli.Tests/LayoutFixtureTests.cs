using System.Text.Json.Nodes;

namespace Tarol.Atlas.Cli.Tests;

/// <summary>
/// The parsing half of the prototype's <c>tests/layout.test.ts</c>, and the check that the viewer's layout fixture
/// (<c>ui/src/lib/view/layout.fixture.json</c>, and <c>tests/fixtures/servers-view.json</c> for the flows CSV) is what the engine makes of <c>tests/fixtures/layout/model.atlas</c>.
/// </summary>
public sealed class LayoutFixtureTests
{
    private static readonly string Model = Path.Combine(CliRun.RepoRoot, "tests", "fixtures", "layout");
    /// <summary>The day the fixtures were made: risk expiry is relative to it.</summary>
    private const string Day = "2026-12-04";

    private static readonly string Fixture = Path.Combine(CliRun.RepoRoot, "ui", "src", "lib", "view", "layout.fixture.json");

    [Fact]
    public async Task The_Viewer_Fixture_Is_The_Exported_Analysis()
    {
        using var dir = new TempDir();
        var output = Path.Combine(dir.Path, "a.json");
        (await CliRun.RunAsync("export", Model, "--now", Day, "-o", output)).Exit.ShouldBe(AtlasCli.Ok);
        Normalized(output).ShouldBe(Normalized(Fixture),
            "regenerate: atlas export tests/fixtures/layout --now 2026-12-04 -o ui/src/lib/view/layout.fixture.json");
    }

    [Fact]
    public async Task The_Servers_View_Fixture_Is_The_Exported_View()
    {
        using var dir = new TempDir();
        var output = Path.Combine(dir.Path, "s.json");
        var example = Path.Combine(CliRun.RepoRoot, "tests", "fixtures", "prototype-atlas");
        (await CliRun.RunAsync("export", example, "--view", "servers", "--now", Day, "-o", output)).Exit.ShouldBe(AtlasCli.Ok);
        Normalized(output).ShouldBe(Normalized(Path.Combine(CliRun.RepoRoot, "tests", "fixtures", "servers-view.json")),
            "regenerate: atlas export tests/fixtures/prototype-atlas --view servers --now 2026-12-04 -o tests/fixtures/servers-view.json");
    }

    [Fact]
    public async Task Layout_Hints_Are_Parsed_And_Unknown_References_Reported()
    {
        using var dir = new TempDir();
        var output = Path.Combine(dir.Path, "a.json");
        await CliRun.RunAsync("export", Model, "-o", output);
        var a = JsonNode.Parse(await File.ReadAllTextAsync(output, TestContext.Current.CancellationToken))!;
        a["landscape"]!["diagram"]!.ToJsonString().ShouldBe("""{"direction":"down","spacing":"compact"}""");
        var c = a["landscape"]!["zones"]!.AsArray().Single(z => (string?)z!["id"] == "c")!;
        c["layout"]!["after"]!.ToJsonString().ShouldBe("""["b"]""");
        a["landscape"]!["systems"]!.AsArray().Single(s => (string?)s!["id"] == "old")!["hidden"]!.GetValue<bool>().ShouldBeTrue();
        a["findings"]!.AsArray().ShouldContain(f => (string?)f!["code"] == "unknown-ref" && ((string?)f["message"])!.Contains("\"nope\"", StringComparison.Ordinal));
    }

    [Fact]
    public async Task Diagram_Detail_Is_Read_And_Validated()
    {
        using var ok = new TempDir();
        ok.Write("m.atlas", "diagram { detail detailed }\n");
        var output = Path.Combine(ok.Path, "a.json");
        await CliRun.RunAsync("export", ok.Path, "-o", output);
        var a = JsonNode.Parse(await File.ReadAllTextAsync(output, TestContext.Current.CancellationToken))!;
        ((string?)a["landscape"]!["diagram"]!["detail"]).ShouldBe("detailed");

        using var bad = new TempDir();
        bad.Write("m.atlas", "diagram { detail busy }\n");
        var run = await CliRun.RunAsync("check", bad.Path, "--format", "gnu");
        run.Output.ShouldContain("[invalid-value]");
    }

    private static string Normalized(string file) => JsonNode.Parse(File.ReadAllText(file))!.ToJsonString();
}
