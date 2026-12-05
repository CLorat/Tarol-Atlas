using Tarol.Atlas.Language.Printing;
using static Tarol.Atlas.Language.Tests.Support;

namespace Tarol.Atlas.Language.Tests;

/// <summary>
/// The prototype's example in both formats: its YAML (tests/fixtures/prototype-yaml) and its conversion, frozen in
/// tests/fixtures/prototype-atlas, give the same model; the formatter is stable on them and on the example
/// (examples/webshop-fra1), which has grown since (vendors, SaaS, one file per app and server).
/// </summary>
public sealed class RoundTripTests
{
    private static string Converted => Path.Combine(RepoRoot, "tests", "fixtures", "prototype-atlas");

    public static TheoryData<string> ConvertedFiles() =>
        [.. Directory.GetFiles(Converted, "*.atlas").Select(Path.GetFileNameWithoutExtension).OfType<string>().Order(StringComparer.Ordinal)];

    public static TheoryData<string> ExampleFiles() => [.. LandscapeLoader.FindFiles(Example)];

    [Fact]
    public void Example_Loads_Without_Diagnostics()
    {
        var result = LandscapeLoader.LoadFolder(Example);
        result.Diagnostics.ShouldBeEmpty(string.Join("\n", result.Diagnostics));
        result.Files.Count.ShouldBeGreaterThan(14);
        result.Files.ShouldAllBe(f => f.Path.EndsWith(".atlas", StringComparison.Ordinal));
    }

    [Fact]
    public void Prototype_Yaml_And_Its_Conversion_Load_Without_Diagnostics()
    {
        foreach (var folder in new[] { PrototypeYaml, Converted })
        {
            var result = LandscapeLoader.LoadFolder(folder);
            result.Diagnostics.ShouldBeEmpty(string.Join("\n", result.Diagnostics));
            result.Files.Count.ShouldBe(14);
        }
    }

    [Theory]
    [MemberData(nameof(ConvertedFiles))]
    public void Yaml_And_Dsl_Give_The_Same_Model(string name)
    {
        var yaml = ParseClean(File.ReadAllText(Path.Combine(PrototypeYaml, name + ".yaml")), name + ".yaml");
        var dsl = ParseClean(File.ReadAllText(Path.Combine(Converted, name + ".atlas")), name + ".atlas");
        Dump(dsl).ShouldBe(Dump(yaml));
    }

    [Theory]
    [MemberData(nameof(ExampleFiles))]
    public void Formatter_Leaves_The_Example_Unchanged(string path)
    {
        var text = File.ReadAllText(Path.Combine(Example, path));
        Printer.Print(ParseClean(text)).ShouldBe(text);
    }

    [Theory]
    [MemberData(nameof(ConvertedFiles))]
    public void Formatter_Leaves_The_Conversion_Unchanged(string name)
    {
        var text = File.ReadAllText(Path.Combine(Converted, name + ".atlas"));
        Printer.Print(ParseClean(text)).ShouldBe(text);
    }

    [Theory]
    [MemberData(nameof(ConvertedFiles))]
    public void Converting_Yaml_Prints_Dsl_That_Reads_Back_The_Same(string name)
    {
        var yaml = ParseClean(File.ReadAllText(Path.Combine(PrototypeYaml, name + ".yaml")), name + ".yaml");
        var printed = Printer.Print(yaml);
        var again = ParseClean(printed);
        Dump(again).ShouldBe(Dump(yaml));
        Printer.Print(again).ShouldBe(printed);
    }

    [Fact]
    public void Formatter_Normalizes_Layout_And_Keeps_Comments()
    {
        var messy = "zone   a    \"A zone\"{trust low;cidrs 10.0.0.0/8,\n 10.1.0.0/16} // edge\n// b\nzone b\n\n\n\nrule r1 {from a;to b;ports 22}\n";
        Printer.Print(ParseClean(messy)).ShouldBe("""
            zone a "A zone" { trust low; cidrs 10.0.0.0/8, 10.1.0.0/16 } // edge
            // b
            zone b

            rule r1 { from a; to b; ports 22 }

            """.Replace("\r\n", "\n", StringComparison.Ordinal));
    }

    [Fact]
    public void Formatter_Breaks_Long_Or_Element_Blocks()
    {
        var printed = Printer.Print(ParseClean("element a { kind host; zone app }\nzone z { description \"" + new string('x', 120) + "\" }"));
        printed.ShouldBe($$"""
            element a {
              kind host
              zone app
            }

            zone z {
              description {{new string('x', 120)}}
            }

            """.Replace("\r\n", "\n", StringComparison.Ordinal));
    }

    [Theory]
    [InlineData("plain", "plain")]
    [InlineData("two words", "\"two words\"")]
    [InlineData("a,b", "\"a,b\"")]
    [InlineData("say \"hi\"", "\"say \\\"hi\\\"\"")]
    [InlineData("//x", "\"//x\"")]
    [InlineData("->", "\"->\"")]
    [InlineData("a->", "\"a->\"")]
    [InlineData("", "\"\"")]
    [InlineData("line\nbreak", "\"line\\nbreak\"")]
    public void Values_Are_Quoted_Only_When_Needed(string value, string written)
    {
        Printer.Word(value).ShouldBe(written);
        ParseClean($"element e {{ description {written} }}").Items("elements")[0].Str("description").ShouldBe(value);
    }

    private static string Constructs => Path.Combine(RepoRoot, "tests", "fixtures", "constructs");

    [Fact]
    public void Formatter_Leaves_The_Other_Constructs_Unchanged()
    {
        foreach (var path in Directory.GetFiles(Constructs, "*.atlas"))
        {
            var text = File.ReadAllText(path);
            Printer.Print(ParseClean(text)).ShouldBe(text);
        }
    }

    /// <summary>The example and tests/fixtures/constructs together declare every construct, so the formatter tests cover each.</summary>
    [Fact]
    public void The_Example_And_Fixtures_Use_Every_Construct()
    {
        var seen = new HashSet<TypeDef>();
        foreach (var file in LandscapeLoader.LoadFolder(Example).Files.Concat(LandscapeLoader.LoadFolder(Constructs).Files))
        {
            Visit(file.Root, Schema.File, seen);
        }

        var all = typeof(Schema).GetProperties().Where(p => p.PropertyType == typeof(TypeDef)).Select(p => (TypeDef)p.GetValue(null)!);
        all.Where(t => !seen.Contains(t)).Select(t => t.Name).ShouldBeEmpty();

        static void Visit(MapNode map, TypeDef type, HashSet<TypeDef> seen)
        {
            seen.Add(type);
            foreach (var e in map.Entries)
            {
                if (type.ByKey(e.Key) is { Type: { } inner })
                {
                    foreach (var m in e.Value is ListNode l ? l.Items.OfType<MapNode>() : e.Value is MapNode one ? [one] : [])
                    {
                        Visit(m, inner, seen);
                    }
                }
            }
        }
    }
}
