using System.Text.RegularExpressions;
using Tarol.Atlas.Analysis.CodeEditor;
using Tarol.Atlas.Language;
using Tarol.Atlas.Language.Services;

namespace Tarol.Atlas.Analysis.Tests;

/// <summary>The code editor's language service (ADR-003 §5): completion, hover, definition and checks on unsaved text.</summary>
public sealed partial class CodeEditorTests
{
    private static readonly Dictionary<string, string> Files = new(StringComparer.Ordinal)
    {
        ["zones.atlas"] = "zone dmz \"DMZ\" { trust low; cidrs 10.0.1.0/24 }\nzone app { trust medium }\n",
        ["systems.atlas"] = "system shop Shop { criticality high }\n",
        ["elements.atlas"] = """
            element web "Web shop" {
              kind webapp
              zone dmz
              interface https { port 443 }
            }

            element db {
              kind database
              zone app
            }

            """,
    };

    /// <summary>The text with the cursor at <c>|</c>.</summary>
    private static (string Text, int Offset) At(string marked) => (marked.Replace("|", "", StringComparison.Ordinal), marked.IndexOf('|', StringComparison.Ordinal));

    private static List<string> Labels(string marked, string path = "new.atlas")
    {
        var (text, offset) = At(marked);
        return [.. LanguageService.Complete(Files, path, text, offset).Items.Select(i => i.Label)];
    }

    [Fact]
    public void At_The_Top_Level_The_Constructs_Are_Offered()
    {
        var labels = Labels("zone x {}\n|");

        labels.ShouldContain("zone");
        labels.ShouldContain("element");
        labels.ShouldContain("rule");
        labels.ShouldContain("title");
        labels.ShouldNotContain("->");
        labels.ShouldNotContain("trust");
    }

    [Fact]
    public void Inside_A_Block_The_Properties_Of_Its_Construct_Are_Offered()
    {
        var element = Labels("element x {\n  |\n}");
        element.ShouldContain("kind");
        element.ShouldContain("interface");
        element.ShouldContain("runs-on");
        element.ShouldNotContain("trust");
        element.ShouldNotContain("id");

        Labels("element x {\n  interface i { | }\n}").ShouldContain("exposure");
        Labels("element x {\n  cia { c high; | }\n}").ShouldBe(["c", "i", "a"]);
        Labels("zone a {\n  zone b {\n    |").ShouldContain("microsegmented", "nested zones, unclosed");
        Labels("element x {\n  interface i { port 1 }\n  |\n}").ShouldContain("tech", "back in the element after the interface's block");
    }

    [Fact]
    public void Values_Are_Offered_From_The_Vocabulary()
    {
        Labels("zone x { trust |").ShouldBe(Vocabulary.Trust);
        Labels("element x {\n  kind |").ShouldBe(Vocabulary.ElementKinds);
        Labels("element x {\n  cia { c |").ShouldBe(["normal", "high", "very-high"]);
        Labels("system s { criticality |").ShouldBe(["low", "medium", "high", "critical"]);
        Labels("element x {\n  kind webapp web|").ShouldBeEmpty("kind takes one value");
    }

    [Fact]
    public void References_Offer_The_Items_Of_Every_File_And_Of_The_Unsaved_Text()
    {
        Labels("element x {\n  zone |").ShouldBe(["dmz", "app"]);
        Labels("element x {\n  systems shop, |").ShouldBe(["shop"]);
        Labels("element x {\n  runs-on |").ShouldBe(["web", "db", "x"], "x is declared in the unsaved text");
        Labels("element x {\n  -> |").ShouldBe(["web", "db", "x", "web:https"], "elements first, then interfaces");
        Labels("web -> |").ShouldContain("web:https");
        Labels("rule r1 { from |").ShouldBe(["dmz", "app", "web", "db", "any"]);
        Labels("policy p { require-encryption { to |").ShouldContain("any");
        Labels("zone x { cidrs 10.0.0.0/8,\n  |").ShouldBeEmpty("a list continued on the next line is still a value");
    }

    [Fact]
    public void Locations_Are_Keywords_And_Their_Ids_Are_Offered()
    {
        var files = new Dictionary<string, string>(Files, StringComparer.Ordinal)
        {
            ["sites.atlas"] = "site fra1 \"FRA-1\" {\n  room fra1-sr1 \"Server room\" { rack fra1-r01 }\n}\n",
        };
        List<string> L(string marked)
        {
            var (text, offset) = At(marked);
            return [.. LanguageService.Complete(files, "new.atlas", text, offset).Items.Select(i => i.Label)];
        }

        L("|").ShouldContain("site");
        L("|").ShouldContain("rack");
        L("site s {\n  |\n}").ShouldBe(["name", "parent", "address", "description", "icon", "links", "meta", "building", "floor", "room", "rack"]);
        L("element x {\n  |\n}").ShouldContain("location");
        L("element x {\n  location |\n}").ShouldBe(["fra1", "fra1-sr1", "fra1-r01"]);
        L("rack r { parent |").ShouldBe(["r", "fra1", "fra1-sr1", "fra1-r01"], "the location being written is declared too");
        var (hoverText, hoverAt) = At("element x { location fra1-s|r1 }");
        LanguageService.Hover(files, "new.atlas", hoverText, hoverAt)!.Markdown.ShouldStartWith("**location `fra1-sr1`** – Server room");
    }

    [Fact]
    public void The_Word_Being_Typed_Is_Replaced()
    {
        var (text, offset) = At("element x {\n  zone d|\n}");
        var list = LanguageService.Complete(Files, "new.atlas", text, offset);

        list.From.ShouldBe(text.IndexOf("d\n", StringComparison.Ordinal));
        list.Items.Select(i => i.Label).ShouldContain("dmz");
        list.Items.Single(i => i.Label == "dmz").Detail.ShouldBe("DMZ");
    }

    [Fact]
    public void Nothing_Is_Offered_In_Strings_Comments_And_Free_Blocks()
    {
        Labels("zone x \"a |").ShouldBeEmpty();
        Labels("// zone |").ShouldBeEmpty();
        Labels("element x {\n  meta { rack |").ShouldBeEmpty();
        Labels("element x {\n  meta { |").ShouldBeEmpty();
        CursorContext.At("element x { description \"a // b\"; zone ", 39).Key.ShouldBe("zone", "// inside a string is not a comment");
    }

    [Fact]
    public void Hover_Explains_A_Reference_And_A_Keyword_And_Definition_Finds_The_Declaration()
    {
        var (text, offset) = At("element x {\n  zone d|mz\n}");

        var hover = LanguageService.Hover(Files, "new.atlas", text, offset)!;
        hover.Markdown.ShouldStartWith("**zone `dmz`** – DMZ");
        hover.Markdown.ShouldContain("trust: low");
        (hover.From, hover.To).ShouldBe((text.IndexOf("dmz", StringComparison.Ordinal), text.IndexOf("dmz", StringComparison.Ordinal) + 3));
        LanguageService.Definition(Files, "new.atlas", text, offset).ShouldBe(new SourceLocation("zones.atlas", 1, 6));

        var keyword = At("zone x { tr|ust low }");
        LanguageService.Hover(Files, "new.atlas", keyword.Text, keyword.Offset)!.Markdown.ShouldContain("One of `untrusted`, `partner`");
        var nothing = At("zone x { trust lo|w }");
        LanguageService.Hover(Files, "new.atlas", nothing.Text, nothing.Offset).ShouldBeNull();
    }

    [Fact]
    public void Check_Reports_The_Unsaved_Text_Of_One_File()
    {
        var text = Files["elements.atlas"].Replace("zone app", "zone nowhere", StringComparison.Ordinal) + "element broken {\n";

        var problems = LanguageService.Check(Files, "elements.atlas", text, new DateOnly(2026, 12, 5));

        var lines = text.Split('\n').ToList();
        problems.ShouldContain(p => p.Code == Codes.SyntaxError && p.Line == lines.FindIndex(l => l.StartsWith("element broken", StringComparison.Ordinal)) + 1);
        problems.ShouldContain(p => p.Message.Contains("nowhere", StringComparison.Ordinal) && p.Line == lines.FindIndex(l => l.Contains("zone nowhere", StringComparison.Ordinal)) + 1);
        problems.ShouldAllBe(p => p.Line > 0);
        LanguageService.Check(Files, "zones.atlas", Files["zones.atlas"], new DateOnly(2026, 12, 5)).ShouldNotContain(p => p.Severity == "error");
    }

    [Fact]
    public void Every_Reference_In_The_Example_Is_Offered_At_Its_Place()
    {
        var files = Tarol.Atlas.Language.LandscapeLoader.FindFiles(Example).ToDictionary(f => f, f => File.ReadAllText(Path.Combine(Example, f)), StringComparer.Ordinal);
        var checkedCount = 0;
        foreach (var (path, text) in files)
        {
            foreach (Match m in Reference().Matches(text))
            {
                var value = m.Groups["value"];
                var labels = LanguageService.Complete(files, path, text, value.Index).Items.Select(i => i.Label).ToList();
                labels.ShouldContain(value.Value, $"{path}:{text[..value.Index].Count(c => c == '\n') + 1} {m.Value.Trim()}");
                checkedCount++;
            }
        }

        checkedCount.ShouldBeGreaterThan(40);
    }

    private static string Example => Path.Combine(Support.RepoRoot, "examples", "webshop-fra1");

    /// <summary>
    /// Indented reference statements (inside a block): <c>zone dmz</c>, <c>systems webshop</c>, <c>runs-on esx-02</c>,
    /// <c>location fra1-c10</c>.
    /// </summary>
    [GeneratedRegex(@"(?m)^[ ]+(?:zone|systems|runs-on|location) (?<value>[a-z0-9][a-z0-9._-]*)\s*$")]
    private static partial Regex Reference();
}
