using static Tarol.Atlas.Language.Tests.Support;

namespace Tarol.Atlas.Language.Tests;

/// <summary>Every diagnostic the language reports, with its code, position and the fix it names (docs/language/diagnostics.md).</summary>
public sealed class DiagnosticTests
{
    [Theory]
    // lexer and parser
    [InlineData("zone a \"open", "syntax-error", 1, 8, "no closing quote")]
    [InlineData("zone a {\n  trust low", "syntax-error", 1, 8, "never closed – add a `}`")]
    [InlineData("zone a\n}", "syntax-error", 2, 1, "closes nothing – remove it")]
    [InlineData(", zone a", "syntax-error", 1, 1, "cannot start with `,`")]
    [InlineData("\"zone\" a", "syntax-error", 1, 1, "starts with a keyword")]
    [InlineData("zone a\n{ trust low }", "syntax-error", 2, 1, "put `{` on the line")]
    [InlineData("rule r { from a, }", "syntax-error", 1, 18, "a value is missing after `,`")]
    [InlineData("zone a { trust low } zone b", "syntax-error", 1, 22, "write `;` after `}`")]
    // binder
    [InlineData("a->b", "syntax-error", 1, 1, "write spaces around `->`")]
    [InlineData("a -> b -> c", "syntax-error", 1, 8, "only allowed once")]
    [InlineData("zone a { cidrs }", "syntax-error", 1, 10, "needs at least one value")]
    [InlineData("zone a { microsegmented yes no }", "syntax-error", 1, 29, "takes no value or one of yes, no")]
    [InlineData("zone a { microsegmented maybe }", "invalid-value", 1, 25, "is yes or no, not \"maybe\"")]
    [InlineData("element a { links https://x }", "syntax-error", 1, 13, "write `links { key value }`")]
    [InlineData("baseline high", "syntax-error", 1, 1, "write `baseline <level> <control>, <control>`")]
    [InlineData("zone a b c", "syntax-error", 1, 10, "too many values: write `zone <id> <name> { … }`")]
    [InlineData("zone a { layout x }", "syntax-error", 1, 17, "takes no values, only a block")]
    [InlineData("zone a { trust { x } }", "syntax-error", 1, 10, "takes values, not a block")]
    [InlineData("zone a { trust }", "syntax-error", 1, 10, "`trust` needs a value")]
    [InlineData("zone a { description two words }", "syntax-error", 1, 26, "put text with spaces in quotes: description \"two words\"")]
    [InlineData("zone a { trust low; trust high }", "duplicate-property", 1, 21, "already set on line 1")]
    [InlineData("zone a { -> b }", "unknown-property", 1, 10, "a connection (`->`) is not allowed in a zone")]
    [InlineData("zone a A { name B }", "duplicate-property", 1, 12, "`name` is already set on line 1")]
    [InlineData("zone a { turst low }", "unknown-property", 1, 10, "did you mean `trust`?")]
    [InlineData("zonee a", "unknown-property", 1, 1, "did you mean `zone`?")]
    [InlineData("server a", "unknown-property", 1, 1, "expected one of: title, diagram, baseline")]
    public void Dsl_Reports(string source, string code, int line, int column, string fix)
    {
        var (_, diagnostics) = Parse(source);
        diagnostics.ShouldNotBeEmpty();
        var d = diagnostics[0];
        d.Code.ShouldBe(code, d.ToString());
        d.Severity.ShouldBe(Severity.Error);
        (d.Span.Line, d.Span.Column).ShouldBe((line, column), d.ToString());
        d.Message.ShouldContain(fix, Case.Sensitive, d.ToString());
    }

    [Theory]
    [InlineData("zones: [a", "yaml-syntax", "")]
    [InlineData("a: 1\n---\nb: 2", "yaml-syntax", "split the documents")]
    [InlineData("- a", "invalid-file", "top level must be a mapping")]
    [InlineData("zones:\n  - id: a\n    turst: low", "unknown-property", "did you mean \"trust\"?")]
    [InlineData("server: x", "unknown-property", "expected one of: title")]
    [InlineData("zones:\n  - id: [a]", "invalid-value", "must be a single value")]
    [InlineData("zones:\n  - id: a\n    microsegmented: maybe", "invalid-value", "must be true or false")]
    [InlineData("zones:\n  - id: a\n    cidrs: { x: 1 }", "invalid-value", "must be a value or a list of values")]
    [InlineData("zones:\n  - id: a\n    cidrs: [{ x: 1 }]", "invalid-value", "a list of values, not of objects")]
    [InlineData("zones:\n  - id: a\n    layout: [x]", "invalid-value", "must be a mapping")]
    [InlineData("policies:\n  - [x]", "invalid-value", "must be mappings")]
    [InlineData("baselines: [x]", "invalid-value", "must be a mapping of lists")]
    public void Yaml_Reports(string source, string code, string fix)
    {
        var (_, diagnostics) = Parse(source, "t.yaml");
        diagnostics.ShouldNotBeEmpty();
        var d = diagnostics[0];
        d.Code.ShouldBe(code, d.ToString());
        d.Span.Line.ShouldBeGreaterThan(0);
        d.Message.ShouldContain(fix, Case.Sensitive, d.ToString());
    }

    [Fact]
    public void Missing_Icon_Is_A_Warning()
    {
        var result = LandscapeLoader.LoadTexts([("net/a.atlas", "element fw { icon images/fortinet.svg }")], _ => null);
        var d = result.Diagnostics.ShouldHaveSingleItem();
        (d.Code, d.Severity).ShouldBe((Codes.MissingIcon, Severity.Warning));
        d.Span.ToString().ShouldBe("net/a.atlas:1:19");
        result.Files[0].Root.Items("elements")[0].Has("icon").ShouldBeFalse();
    }

    [Fact]
    public void Parser_Recovers_And_Reports_Every_Error()
    {
        var (root, diagnostics) = Parse("zone a { turst low }\nzone b { trust }\nzone c { trust high }");
        diagnostics.Select(d => d.Span.Line).ShouldBe([1, 2]);
        root.Items("zones").Select(z => z.Str("id")).ShouldBe(["a", "b", "c"]);
    }

    [Fact]
    public void Diagnostic_Prints_File_Line_Column_Severity_Message_Code() =>
        new Diagnostic(Severity.Warning, "x-y", "a message", new SourceSpan("a/b.atlas", 3, 7)).ToString()
            .ShouldBe("a/b.atlas:3:7: warning: a message [x-y]");
}
