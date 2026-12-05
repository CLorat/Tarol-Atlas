using System.Text.Json.Nodes;
using System.Text.RegularExpressions;

namespace Tarol.Atlas.Cli.Tests;

/// <summary><c>atlas split</c>: one file per app, server and vendor, without changing what the landscape says.</summary>
public sealed class SplitCommandTests
{
    private static string Converted => Path.Combine(CliRun.RepoRoot, "tests", "fixtures", "prototype-atlas");

    private static TempDir CopyOfConverted()
    {
        var dir = new TempDir();
        foreach (var f in Directory.GetFiles(Converted, "*.atlas"))
        {
            File.Copy(f, Path.Combine(dir.Path, Path.GetFileName(f)));
        }

        return dir;
    }

    /// <summary>The findings as comparable lines; unnamed connections without their load-order number.</summary>
    private static async Task<List<string>> Findings(string folder)
    {
        var run = await CliRun.RunAsync("check", folder, "--now", "2026-12-04", "--json");
        run.Exit.ShouldBe(AtlasCli.Ok, run.Error);
        return [.. JsonNode.Parse(run.Output)!["findings"]!.AsArray()
            .Select(f => Regex.Replace($"{f!["severity"]} {f["code"]} {f["message"]} {f["refs"]!.ToJsonString()} {f["rating"]?.ToJsonString()} {f["accepted"]}", @"#\d+", "#"))];
    }

    [Fact]
    public async Task Split_Moves_The_Prototypes_Files_Into_The_Layout_With_The_Same_Findings()
    {
        using var dir = CopyOfConverted();
        var before = await Findings(dir.Path);

        var run = await CliRun.RunAsync("split", dir.Path);

        run.Exit.ShouldBe(AtlasCli.Ok, run.Error);
        run.Output.ShouldContain("element:k8s-prod → servers/k8s-prod.atlas");
        run.Output.ShouldContain("app.atlas: deleted (empty)");
        foreach (var file in new[] { "apps/webshop.atlas", "apps/erp.atlas", "servers/esx-01.atlas", "servers/pg-01.atlas", "network/zones.atlas", "network/firewall.atlas", "services/rabbitmq.atlas", "saas/psp.atlas", "external/customer.atlas" })
        {
            File.Exists(Path.Combine(dir.Path, file)).ShouldBeTrue(file);
        }

        File.Exists(Path.Combine(dir.Path, "app.atlas")).ShouldBeFalse();
        // the same findings; equally ranked ones are listed in declaration order, which the split changes
        (await Findings(dir.Path)).Order(StringComparer.Ordinal).ShouldBe(before.Order(StringComparer.Ordinal));
        (await CliRun.RunAsync("format", dir.Path, "--check")).Exit.ShouldBe(AtlasCli.Ok, "split writes formatted files");
        var again = await CliRun.RunAsync("split", dir.Path, "--check");
        (again.Exit, again.Output.Trim()).ShouldBe((AtlasCli.Ok, "the landscape is in the layout"));
    }

    [Fact]
    public async Task Split_Check_Lists_The_Moves_Fails_And_Changes_Nothing()
    {
        using var dir = CopyOfConverted();
        var files = Directory.GetFiles(dir.Path).Order(StringComparer.Ordinal).Select(File.ReadAllText).ToList();

        var run = await CliRun.RunAsync("split", dir.Path, "--check");

        run.Exit.ShouldBe(AtlasCli.Failed);
        run.Output.ShouldContain("system:webshop → apps/webshop.atlas");
        Directory.GetFiles(dir.Path).Order(StringComparer.Ordinal).Select(File.ReadAllText).ShouldBe(files);
        Directory.GetDirectories(dir.Path).ShouldBeEmpty();
    }

    [Fact]
    public async Task The_Example_Is_In_The_Layout() =>
        (await CliRun.RunAsync("split", Path.Combine(CliRun.RepoRoot, "examples", "webshop-fra1"), "--check")).Exit.ShouldBe(AtlasCli.Ok);

    [Fact]
    public async Task A_File_With_A_Syntax_Error_Stops_The_Split()
    {
        using var dir = new TempDir();
        dir.Write("a.atlas", "element h { kind host\n");
        var run = await CliRun.RunAsync("split", dir.Path);
        run.Exit.ShouldBe(AtlasCli.Failed);
        run.Error.ShouldContain("fix it before splitting");
        Directory.GetDirectories(dir.Path).ShouldBeEmpty();
    }
}
