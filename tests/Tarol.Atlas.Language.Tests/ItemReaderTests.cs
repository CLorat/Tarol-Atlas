using Tarol.Atlas.Language.Editing;

namespace Tarol.Atlas.Language.Tests;

/// <summary>The declared values an edit in the viewer starts from (ADR-003 §4).</summary>
public sealed class ItemReaderTests
{
    private const string Text = """
        element k8s "Kubernetes" {
          kind cluster
          zone app
          cia { a high }
          meta { rack r1 }
          element shop Shop {
            kind webapp
            tags web, public
            interface http { port 8080; app http }
            -> api:https { type sync; encrypted }
          }
        }
        web -> db:pg { type data }

        """;

    private static (string, string)[] Files => [("a.atlas", Text.Replace("\r\n", "\n", StringComparison.Ordinal))];

    [Fact]
    public void An_Element_Shows_What_Is_Written_Not_What_Is_Inherited()
    {
        var shop = ItemReader.Read(Files, ItemPath.Parse("element:shop")).ShouldNotBeNull();

        shop.Path.ShouldBe("element:shop");
        shop.Kind.ShouldBe("element");
        shop.Line.ShouldBe(6);
        shop.Values.Keys.ShouldBe(["id", "kind", "name", "tags"]);
        shop.Values["tags"].ShouldBe(["web", "public"]);
        shop.Values.ContainsKey("zone").ShouldBeFalse(); // inherited from k8s, not written here
    }

    [Fact]
    public void Nested_Blocks_Are_Dotted_And_Free_Blocks_Left_Out()
    {
        var k8s = ItemReader.Read(Files, ItemPath.Parse("element:k8s")).ShouldNotBeNull();

        k8s.Values["cia.a"].ShouldBe(["high"]);
        k8s.Values.Keys.ShouldNotContain(k => k.StartsWith("meta", StringComparison.Ordinal));
        var kind = k8s.Fields.Single(f => f.Property == "kind");
        kind.Kind.ShouldBe("text");
        kind.Values.ShouldContain("webapp");
        k8s.Fields.Single(f => f.Property == "zone").References.ShouldBe(["zone"]);
        k8s.Fields.Single(f => f.Property == "tags").Kind.ShouldBe("list");
        k8s.Fields.ShouldContain(f => f.Property == "cia.c");
        k8s.Fields.ShouldNotContain(f => f.Property == "id"); // renaming is not supported
    }

    [Fact]
    public void Connections_Are_Found_By_Their_Line()
    {
        var inline = ItemReader.At(Files, "a.atlas", 10).ShouldNotBeNull();
        inline.Path.ShouldBe("element:shop/connection:api:https");
        inline.Values["type"].ShouldBe(["sync"]);
        inline.Fields.Single(f => f.Property == "encrypted").Kind.ShouldBe("flag");

        ItemReader.At(Files, "a.atlas", 13).ShouldNotBeNull().Path.ShouldBe("connection:web->db:pg");
        ItemReader.At(Files, "a.atlas", 3).ShouldBeNull();
    }

    [Fact]
    public void The_Path_Is_One_The_Editor_Accepts()
    {
        var inline = ItemReader.At(Files, "a.atlas", 10)!;

        var result = LandscapeEditor.Apply(Files, new SetProperty(ItemPath.Parse(inline.Path), "type", ["async"], new Expectation(inline.Values["type"])));

        result.Error.ShouldBeNull();
        result.Files.Single().Text.ShouldContain("-> api:https { type async; encrypted }");
    }

    [Fact]
    public void An_Unknown_Item_Is_Null()
    {
        ItemReader.Read(Files, ItemPath.Parse("element:nope")).ShouldBeNull();
    }
}
