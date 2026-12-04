using Tarol.Atlas.Language.Printing;
using static Tarol.Atlas.Language.Tests.Support;

namespace Tarol.Atlas.Language.Tests;

/// <summary>
/// The example in both formats: the prototype's YAML (tests/fixtures/prototype-yaml) and its conversion
/// (examples/webshop-fra1) give the same model, and the formatter is stable.
/// </summary>
public sealed class RoundTripTests
{
    public static TheoryData<string> ExampleFiles() =>
        [.. Directory.GetFiles(Example, "*.atlas").Select(Path.GetFileNameWithoutExtension).OfType<string>().Order(StringComparer.Ordinal)];

    [Fact]
    public void Example_Loads_Without_Diagnostics()
    {
        var result = LandscapeLoader.LoadFolder(Example);
        result.Diagnostics.ShouldBeEmpty(string.Join("\n", result.Diagnostics));
        result.Files.Count.ShouldBe(14);
    }

    [Fact]
    public void Prototype_Yaml_Loads_Without_Diagnostics()
    {
        var result = LandscapeLoader.LoadFolder(PrototypeYaml);
        result.Diagnostics.ShouldBeEmpty(string.Join("\n", result.Diagnostics));
        result.Files.Count.ShouldBe(14);
    }

    [Theory]
    [MemberData(nameof(ExampleFiles))]
    public void Yaml_And_Dsl_Give_The_Same_Model(string name)
    {
        var yaml = ParseClean(File.ReadAllText(Path.Combine(PrototypeYaml, name + ".yaml")), name + ".yaml");
        var dsl = ParseClean(File.ReadAllText(Path.Combine(Example, name + ".atlas")), name + ".atlas");
        Dump(dsl).ShouldBe(Dump(yaml));
    }

    [Theory]
    [MemberData(nameof(ExampleFiles))]
    public void Formatter_Leaves_The_Example_Unchanged(string name)
    {
        var text = File.ReadAllText(Path.Combine(Example, name + ".atlas"));
        Printer.Print(ParseClean(text)).ShouldBe(text);
    }

    [Theory]
    [MemberData(nameof(ExampleFiles))]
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
}
