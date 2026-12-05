using System.Text.Json.Nodes;
using System.Text.RegularExpressions;

namespace Tarol.Atlas.Cli.Tests;

public sealed class AnalysisCommandTests
{
    private static string Example => Path.Combine(CliRun.RepoRoot, "examples", "webshop-fra1");

    private const string Small = """
        zone dmz { trust low; cidrs 10.0.1.0/24 }
        zone app { trust medium; cidrs 10.0.2.0/24 }
        element web { zone dmz; ip 10.0.1.10 }
        element api { zone app; ip 10.0.2.10; interface http { port 8080 } }
        web -> api:http { encrypted }
        """;

    [Fact]
    public async Task Check_Passes_On_The_Example_And_Prints_The_Summary()
    {
        var run = await CliRun.RunAsync("check", Example, "--now", "2026-12-04");
        run.Exit.ShouldBe(AtlasCli.Ok, run.Error);
        run.Output.ShouldEndWith("0 error(s), 16 warning(s), 8 info, 7 accepted\n");
        run.Output.ShouldContain("cia-spof");
        run.Output.ShouldContain("[apps/wms-legacy.atlas:9:1]", customMessage: "a path in a folder of the layout");
    }

    [Fact]
    public async Task Check_Strict_Fails_On_Warnings() =>
        (await CliRun.RunAsync("check", Example, "--now", "2026-12-04", "--strict")).Exit.ShouldBe(AtlasCli.Failed);

    [Fact]
    public async Task Check_Fails_On_Errors_And_Names_File_Line_Column()
    {
        using var dir = new TempDir();
        dir.Write("net.atlas", Small);
        var run = await CliRun.RunAsync("check", dir.Path, "--format", "gnu");
        run.Exit.ShouldBe(AtlasCli.Failed);
        run.Output.ShouldContain("net.atlas:5:1: error: web → api:http (tcp/8080) crosses dmz → app but no firewall rule allows it [connection-not-allowed]");

        dir.Write("firewall.atlas", "rule r1 { from web; to api; ports 8080 }\n");
        var fixedRun = await CliRun.RunAsync("check", dir.Path, "--format", "gnu");
        fixedRun.Exit.ShouldBe(AtlasCli.Ok, fixedRun.Output);
    }

    [Fact]
    public async Task Check_Fails_On_Syntax_Errors()
    {
        using var dir = new TempDir();
        dir.Write("net.atlas", "zone a { trust }\n");
        var run = await CliRun.RunAsync("check", dir.Path, "--format", "gnu");
        run.Exit.ShouldBe(AtlasCli.Failed);
        run.Output.ShouldContain("net.atlas:1:");
    }

    [Fact]
    public async Task Check_Json_Has_The_Prototype_Shape()
    {
        var run = await CliRun.RunAsync("check", Example, "--now", "2026-12-04", "--json");
        run.Exit.ShouldBe(AtlasCli.Ok);
        var json = JsonNode.Parse(run.Output)!;
        json["asOf"]!.GetValue<string>().ShouldBe("2026-12-04");
        json["findings"]!.AsArray().Count.ShouldBe(31);
        json["risks"]!.AsArray().Count.ShouldBeGreaterThan(0);
        json["exposed"]!["reverse-proxy"]!["interfaces"]!.AsArray().Count.ShouldBe(2);
        json["summary"]!["accepted"]!.GetValue<int>().ShouldBe(7);
    }

    [Theory]
    [InlineData("--now", "2026-13-01")]
    [InlineData("--format", "xml")]
    public async Task Check_Rejects_Bad_Options(string option, string value) =>
        (await CliRun.RunAsync("check", Example, option, value)).Exit.ShouldBe(AtlasCli.Usage);

    [Fact]
    public async Task Check_On_A_Missing_Folder_Is_A_Usage_Error() =>
        (await CliRun.RunAsync("check", Path.Combine(CliRun.RepoRoot, "no-such-folder"))).Exit.ShouldBe(AtlasCli.Usage);

    [Fact]
    public async Task Rules_Csv_Is_The_Prototypes()
    {
        // the prototype's files, converted: byte for byte; the example, split into one file per app and server: the same rows
        var prototype = File.ReadAllText(Path.Combine(CliRun.RepoRoot, "tests", "fixtures", "prototype-flows.csv"));
        var run = await CliRun.RunAsync("rules", Path.Combine(CliRun.RepoRoot, "tests", "fixtures", "prototype-atlas"), "--csv");
        run.Exit.ShouldBe(AtlasCli.Ok);
        run.Output.ShouldBe(prototype);

        var example = await CliRun.RunAsync("rules", Example, "--csv");
        static List<string> Rows(string csv) => [.. csv.Split('\n').Select(l => Regex.Replace(l, @"#\d+", "#")).Order(StringComparer.Ordinal)];
        Rows(example.Output).ShouldBe(Rows(prototype));
    }

    [Fact]
    public async Task Rules_Missing_Lists_What_To_Open_And_Fails()
    {
        using var dir = new TempDir();
        dir.Write("net.atlas", Small);
        var run = await CliRun.RunAsync("rules", dir.Path, "--missing");
        run.Exit.ShouldBe(AtlasCli.Failed);
        run.Output.ShouldContain("MISSING  web (10.0.1.10)  api (10.0.2.10)  tcp/8080");
        run.Output.ShouldEndWith("1 server-to-server flows cross a firewall, 1 not allowed\n");
    }

    [Theory]
    [InlineData("network", null)]
    [InlineData("servers", "servers")]
    [InlineData("systems", "systems")]
    public async Task Export_Writes_A_View(string view, string? kind)
    {
        using var dir = new TempDir();
        var file = Path.Combine(dir.Path, "out.json");
        var run = await CliRun.RunAsync("export", Example, "--view", view, "-o", file);
        run.Exit.ShouldBe(AtlasCli.Ok, run.Error);
        var json = JsonNode.Parse(File.ReadAllText(file))!;
        json["view"]?["kind"]?.GetValue<string>().ShouldBe(kind);
        json["landscape"]!["elements"]!.AsArray().Count.ShouldBeGreaterThan(0);
    }
}
