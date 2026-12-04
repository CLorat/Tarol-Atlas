namespace Tarol.Atlas.Cli.Tests;

public sealed class LanguageCommandTests
{
    [Fact]
    public async Task No_Arguments_Is_A_Usage_Error()
    {
        var run = await CliRun.RunAsync();
        run.Exit.ShouldBe(AtlasCli.Usage);
        run.Output.ShouldContain("atlas check");
    }

    [Fact]
    public async Task Unknown_Command_Is_A_Usage_Error() => (await CliRun.RunAsync("frobnicate")).Exit.ShouldBe(AtlasCli.Usage);

    [Fact]
    public async Task Format_Check_Passes_On_The_Example()
    {
        var run = await CliRun.RunAsync("format", Path.Combine(CliRun.RepoRoot, "examples", "webshop-fra1"), "--check");
        run.Exit.ShouldBe(AtlasCli.Ok, run.Output + run.Error);
    }

    [Fact]
    public async Task Format_Check_Fails_On_An_Unformatted_File_And_Format_Fixes_It()
    {
        using var dir = new TempDir();
        var file = dir.Write("net.atlas", "zone   a {trust low}\n");
        var check = await CliRun.RunAsync("format", dir.Path, "--check");
        (check.Exit, check.Output.Trim()).ShouldBe((AtlasCli.Failed, "net.atlas: not formatted"));
        File.ReadAllText(file).ShouldBe("zone   a {trust low}\n");

        (await CliRun.RunAsync("format", file)).Exit.ShouldBe(AtlasCli.Ok);
        File.ReadAllText(file).ShouldBe("zone a { trust low }\n");
        (await CliRun.RunAsync("format", dir.Path, "--check")).Exit.ShouldBe(AtlasCli.Ok);
    }

    [Fact]
    public async Task Format_Refuses_A_File_With_Errors()
    {
        using var dir = new TempDir();
        var file = dir.Write("net.atlas", "zone a { turst low }\n");
        var run = await CliRun.RunAsync("format", file);
        run.Exit.ShouldBe(AtlasCli.Failed);
        run.Error.ShouldContain("net.atlas:1:10: error: unknown `turst` in a zone – did you mean `trust`? [unknown-property]");
        File.ReadAllText(file).ShouldBe("zone a { turst low }\n");
    }

    [Fact]
    public async Task Convert_Writes_Atlas_Files_That_Format_Accepts()
    {
        using var dir = new TempDir();
        var output = System.IO.Path.Combine(dir.Path, "out");
        var run = await CliRun.RunAsync("convert", Path.Combine(CliRun.RepoRoot, "tests", "fixtures", "prototype-yaml"), "-o", output);
        run.Exit.ShouldBe(AtlasCli.Ok, run.Error);
        Directory.GetFiles(output, "*.atlas").Length.ShouldBe(14);
        (await CliRun.RunAsync("format", output, "--check")).Exit.ShouldBe(AtlasCli.Ok);
    }

    [Fact]
    public async Task Convert_Fails_On_Invalid_Yaml()
    {
        using var dir = new TempDir();
        var file = dir.Write("bad.yaml", "zones:\n  - id: a\n    turst: low\n");
        var run = await CliRun.RunAsync("convert", file, "-o", System.IO.Path.Combine(dir.Path, "out"));
        run.Exit.ShouldBe(AtlasCli.Failed);
        run.Error.ShouldContain("bad.yaml:3:5: error: unknown key \"turst\" in a zone – did you mean \"trust\"? [unknown-property]");
    }
}
