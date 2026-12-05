using System.Text.Json;
using System.Text.Json.Nodes;
using Tarol.Atlas.Language;
using static Tarol.Atlas.Analysis.Tests.Support;

namespace Tarol.Atlas.Analysis.Tests;

/// <summary>
/// The findings on the example equal the prototype's (tests/fixtures/prototype-findings.json, taken with
/// <c>npm run check -- --now 2026-12-04 --json</c> on CLorat/Infra-Viewer): same codes, messages, refs, ratings, risks, order.
/// </summary>
public sealed class PrototypeParityTests
{
    private static readonly JsonNode Prototype =
        JsonNode.Parse(File.ReadAllText(Path.Combine(RepoRoot, "tests", "fixtures", "prototype-findings.json")))!;

    /// <summary>Codes of Atlas's own checks (vendors, SaaS): the prototype has no such constructs, so they are left out.</summary>
    internal static readonly string[] AtlasOnly = ["saas-without-vendor", "contract-expired", "contract-notice", "vendor-without-dpa"];

    private static List<string> Prototypes(List<string> lines) =>
        [.. lines.Where(l => !AtlasOnly.Any(c => l.Contains($" {c} [", StringComparison.Ordinal)))];

    private static List<string> Expected => [.. Prototype["findings"]!.AsArray().Select(f => Line(f!))];

    [Fact]
    public void Dsl_Example_Gives_The_Prototypes_Findings() => Compare(Prototypes(Lines(AnalyzeFolder(Example))));

    [Fact]
    public void Yaml_Example_Gives_The_Prototypes_Findings()
    {
        var all = Lines(AnalyzeFolder(PrototypeYaml));
        all.Count(l => l.Contains(" saas-without-vendor [", StringComparison.Ordinal)).ShouldBe(2, "psp and edr-cloud name no vendor in the prototype's files");
        Compare(Prototypes(all));
    }

    [Fact]
    public void Fixture_Holds_The_Prototypes_31_Findings()
    {
        Expected.Count.ShouldBe(31);
        Expected.Count(l => l.Contains("accepted=true", StringComparison.Ordinal)).ShouldBe(7);
        Prototype["risks"]!.AsArray().Count.ShouldBeGreaterThan(0);
    }

    [Fact]
    public void Comparison_Detects_A_Changed_Landscape()
    {
        // proves the parity check can fail: drop one firewall rule from a copy of the example
        var dir = Directory.CreateTempSubdirectory("atlas-parity-").FullName;
        try
        {
            foreach (var f in LandscapeLoader.FindFiles(Example))
            {
                Directory.CreateDirectory(Path.GetDirectoryName(Path.Combine(dir, f))!);
                File.Copy(Path.Combine(Example, f), Path.Combine(dir, f));
            }

            var firewall = Directory.GetFiles(dir, "*.atlas", SearchOption.AllDirectories)
                .Single(f => File.ReadAllLines(f).Any(l => l.StartsWith("rule c-200 ", StringComparison.Ordinal)));
            File.WriteAllLines(firewall, File.ReadAllLines(firewall).Where(l => !l.StartsWith("rule c-200 ", StringComparison.Ordinal)));
            Should.Throw<ShouldAssertException>(() => Compare(Lines(AnalyzeFolder(dir))));
        }
        finally
        {
            Directory.Delete(dir, recursive: true);
        }
    }

    private static void Compare(List<string> actual)
    {
        var missing = Expected.Except(actual).ToList();
        var extra = actual.Except(Expected).ToList();
        (missing.Count + extra.Count).ShouldBe(0, $"missing:\n  {string.Join("\n  ", missing)}\nextra:\n  {string.Join("\n  ", extra)}");
        actual.ShouldBe(Expected, "same findings, different order");
    }

    [Fact]
    public void Risks_And_Exposure_Match()
    {
        var a = AnalyzeFolder(Example);
        var json = JsonNode.Parse(JsonSerializer.Serialize(a, AtlasJson.Default.AnalysisResult))!;
        foreach (var expected in Prototype["risks"]!.AsArray())
        {
            var actual = json["landscape"]!["risks"]!.AsArray().Single(r => r!["id"]!.GetValue<string>() == expected!["id"]!.GetValue<string>())!;
            foreach (var key in new[] { "level", "accepted", "expired", "daysLeft", "status" })
            {
                actual[key]?.ToJsonString().ShouldBe(expected![key]?.ToJsonString(), $"{expected["id"]}.{key}");
            }

            Unnumbered(actual["findings"]!.ToJsonString()).ShouldBe(Unnumbered(expected!["findings"]!.ToJsonString()), $"{expected["id"]}.findings");
        }

        json["exposed"]!.ToJsonString().ShouldBe(Prototype["exposed"]!.ToJsonString());
    }
}
