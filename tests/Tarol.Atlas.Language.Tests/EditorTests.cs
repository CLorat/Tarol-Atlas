using Tarol.Atlas.Language.Editing;
using Tarol.Atlas.Language.Printing;
using static Tarol.Atlas.Language.Tests.Support;

namespace Tarol.Atlas.Language.Tests;

/// <summary>Edit operations on the node tree, written back by the printer (ADR-003 §4, §6).</summary>
public sealed class EditorTests
{
    private static string N(string text) => text.Replace("\r\n", "\n", StringComparison.Ordinal);

    private static (string, string)[] One(string text) => [("a.atlas", N(text))];

    private static string Text(EditResult result, string path = "a.atlas")
    {
        result.Error.ShouldBeNull(result.Error?.Message);
        return result.Files.Single(f => f.Path == path).Text;
    }

    private static EditError Error(EditResult result)
    {
        result.Ok.ShouldBeFalse();
        result.Files.ShouldBeEmpty();
        return result.Error!;
    }

    private static ItemPath P(string path) => ItemPath.Parse(path);

    private const string Web = """
        // the web tier
        element web Web {
          kind service // nginx in front
          zone dmz
          owner team-web

          interface https { port 443; app https; exposure internet }
          -> db:pg { type sync; encrypted }
        }

        """;

    [Fact]
    public void Setting_A_Property_Keeps_Its_Place_And_Its_Comments()
    {
        var result = LandscapeEditor.Apply(One(Web), new SetProperty(P("element:web"), "kind", ["gateway"]));

        Text(result).ShouldBe(N(Web).Replace("kind service", "kind gateway", StringComparison.Ordinal));
    }

    [Fact]
    public void A_New_Property_Goes_Where_The_Schema_Puts_It()
    {
        // tech comes after zone and runs-on, before owner – not after the interfaces at the end of the block
        var result = LandscapeEditor.Apply(One(Web), new SetProperty(P("element:web"), "tech", ["nginx 1.27"]));

        Text(result).ShouldContain(N("""
              zone dmz
              tech "nginx 1.27"
              owner team-web
            """));
    }

    [Fact]
    public void A_New_Property_In_A_One_Line_Block_Stays_In_Order()
    {
        var result = LandscapeEditor.Apply(One("zone dmz DMZ { trust low; cidrs 10.0.0.0/24 }\n"),
            new SetProperty(P("zone:dmz"), "vlan", ["100"]));

        Text(result).ShouldBe("zone dmz DMZ { trust low; vlan 100; cidrs 10.0.0.0/24 }\n");
    }

    [Fact]
    public void Removing_A_Property()
    {
        var result = LandscapeEditor.Apply(One(Web), new SetProperty(P("element:web"), "owner", null));

        Text(result).ShouldNotContain("owner");
    }

    [Fact]
    public void Lists_Flags_And_Header_Values()
    {
        var result = LandscapeEditor.Apply(One(Web),
        [
            new SetProperty(P("element:web"), "tags", ["pci", "edge"]),
            new SetProperty(P("element:web/connection:db:pg"), "encrypted", ["no"]),
            new SetProperty(P("element:web"), "name", ["Web tier"]),
        ]);

        var text = Text(result);
        text.ShouldContain("element web \"Web tier\" {");
        text.ShouldContain("tags pci, edge");
        text.ShouldContain("-> db:pg { type sync; encrypted no }");
        ParseClean(text).Items("elements")[0].Strs("tags").ShouldBe(["pci", "edge"]);
    }

    [Fact]
    public void Nested_And_Free_Blocks_Are_Created_And_Pruned()
    {
        var set = LandscapeEditor.Apply(One(Web),
        [
            new SetProperty(P("element:web"), "cia.c", ["high"]),
            new SetProperty(P("element:web"), "meta.rack", ["C10"]),
        ]);
        var text = Text(set);
        text.ShouldContain("cia { c high }");
        text.ShouldContain("meta { rack C10 }");

        var removed = LandscapeEditor.Apply([("a.atlas", text)],
        [
            new SetProperty(P("element:web"), "cia.c", null),
            new SetProperty(P("element:web"), "meta.rack", null),
        ]);
        Text(removed).ShouldBe(N(Web));
    }

    [Fact]
    public void A_Stale_Value_Is_A_Conflict_With_The_Current_One()
    {
        var error = Error(LandscapeEditor.Apply(One(Web),
            new SetProperty(P("element:web"), "owner", ["team-b"], new Expectation(["team-a"]))));

        error.Code.ShouldBe(EditCodes.Conflict);
        error.Current.ShouldBe(["team-web"]);

        var ok = LandscapeEditor.Apply(One(Web),
            new SetProperty(P("element:web"), "owner", ["team-b"], new Expectation(["team-web"])));
        Text(ok).ShouldContain("owner team-b");
    }

    [Fact]
    public void Expecting_Absent_Conflicts_When_Someone_Set_It()
    {
        var conflict = LandscapeEditor.Apply(One(Web), new SetProperty(P("element:web"), "owner", ["x"], Expectation.Absent));
        Error(conflict).Code.ShouldBe(EditCodes.Conflict);

        var fine = LandscapeEditor.Apply(One(Web), new SetProperty(P("element:web"), "tech", ["x"], Expectation.Absent));
        Text(fine).ShouldContain("tech x");
    }

    [Theory]
    [InlineData("element:nope", "kind", "not-found")]
    [InlineData("element:web/interface:nope", "port", "not-found")]
    [InlineData("element:web", "colour", "invalid")]
    [InlineData("element:web", "interface", "invalid")]
    [InlineData("element:web", "cia", "invalid")]
    [InlineData("element:web", "id", "unsupported")]
    public void Refused_Edits_Change_Nothing(string item, string property, string code)
    {
        var error = Error(LandscapeEditor.Apply(One(Web), new SetProperty(P(item), property, ["x"])));
        error.Code.ShouldBe(code);
    }

    [Fact]
    public void Unknown_Properties_Get_A_Suggestion()
    {
        Error(LandscapeEditor.Apply(One(Web), new SetProperty(P("element:web"), "ownr", ["x"]))).Message.ShouldContain("`owner`");
    }

    [Fact]
    public void Values_Must_Fit_The_Property()
    {
        Error(LandscapeEditor.Apply(One(Web), new SetProperty(P("element:web"), "kind", ["a", "b"]))).Code.ShouldBe(EditCodes.Invalid);
        Error(LandscapeEditor.Apply(One(Web), new SetProperty(P("element:web"), "tags", []))).Code.ShouldBe(EditCodes.Invalid);
        Error(LandscapeEditor.Apply(One(Web), new SetProperty(P("element:web/connection:db:pg"), "encrypted", ["maybe"])))
            .Code.ShouldBe(EditCodes.Invalid);
    }

    [Fact]
    public void All_Operations_Of_A_Call_Succeed_Together_Or_Nothing_Changes()
    {
        var result = LandscapeEditor.Apply(One(Web),
        [
            new SetProperty(P("element:web"), "kind", ["gateway"]),
            new SetProperty(P("element:missing"), "kind", ["x"]),
        ]);

        Error(result).Code.ShouldBe(EditCodes.NotFound);
    }

    [Fact]
    public void Items_Are_Found_At_Any_Depth_And_In_Any_File()
    {
        (string, string)[] files =
        [
            ("a.atlas", "zone dc { zone app }\n"),
            ("b.atlas", "element host { element vm { element svc } }\n"),
        ];

        var result = LandscapeEditor.Apply(files,
        [
            new SetProperty(P("zone:app"), "trust", ["high"]),
            new SetProperty(P("element:svc"), "kind", ["service"]),
        ]);

        result.Error.ShouldBeNull();
        Text(result, "a.atlas").ShouldBe("zone dc { zone app { trust high } }\n");
        Text(result, "b.atlas").ShouldContain("element svc {\n      kind service\n    }");
    }

    [Fact]
    public void Duplicate_Ids_Are_Ambiguous()
    {
        var error = Error(LandscapeEditor.Apply([("a.atlas", "element x\n"), ("b.atlas", "element x\n")],
            new SetProperty(P("element:x"), "kind", ["host"])));

        error.Code.ShouldBe(EditCodes.Ambiguous);
        error.Message.ShouldContain("a.atlas:1");
        error.Message.ShouldContain("b.atlas:1");
    }

    [Fact]
    public void Yaml_Files_Are_Not_Edited()
    {
        var error = Error(LandscapeEditor.Apply([("a.yaml", "elements:\n  - id: x\n")], new SetProperty(P("element:x"), "kind", ["host"])));

        error.Code.ShouldBe(EditCodes.Unsupported);
        error.Message.ShouldContain("atlas convert");
    }

    [Fact]
    public void Connections_Are_Addressed_By_Their_Ends_Or_Their_Id()
    {
        var files = One("web -> db:pg { type sync }\napi -> db:pg { id api-db }\n");

        var result = LandscapeEditor.Apply(files,
        [
            new SetProperty(P("connection:web->db:pg"), "type", ["async"]),
            new SetProperty(P("connection:api-db"), "encrypted", ["yes"]),
        ]);

        Text(result).ShouldBe("web -> db:pg { type async }\napi -> db:pg { id api-db; encrypted }\n");
    }

    [Fact]
    public void Adding_An_Item_Puts_It_After_The_Last_Of_Its_Kind()
    {
        var text = """
            zone dmz

            element a

            // rules
            rule r1 { from dmz; to dmz; ports 22 }

            """;

        var result = LandscapeEditor.Apply(One(text),
            new AddItem("element", [new("id", ["b"]), new("kind", ["host"]), new("zone", ["dmz"]), new("name", ["B host"])]));

        Text(result).ShouldBe(N("""
            zone dmz

            element a

            element b "B host" {
              kind host
              zone dmz
            }

            // rules
            rule r1 { from dmz; to dmz; ports 22 }

            """));
    }

    [Fact]
    public void Adding_Into_An_Item()
    {
        var result = LandscapeEditor.Apply(One(Web),
        [
            new AddItem("interface", [new("id", ["metrics"]), new("port", ["9100"])], P("element:web")),
            new AddItem("connection", [new("to", ["cache:redis"]), new("type", ["sync"])], P("element:web")),
        ]);

        var text = Text(result);
        text.ShouldContain(N("""
              interface https { port 443; app https; exposure internet }
              interface metrics { port 9100 }
              -> db:pg { type sync; encrypted }
              -> cache:redis { type sync }
            """));
    }

    [Fact]
    public void A_New_Item_Goes_To_The_File_Of_Similar_Items()
    {
        (string, string)[] files =
        [
            ("edge.atlas", "element fw { zone dmz }\nelement proxy { zone dmz }\n"),
            ("rules.atlas", "rule r1 { from a; to b }\n"),
            ("zones.atlas", "zone dmz\nzone app\n"),
        ];

        var element = LandscapeEditor.Apply(files, new AddItem("element", [new("id", ["lb"]), new("zone", ["dmz"])]));
        element.Files.Select(f => f.Path).ShouldBe(["edge.atlas"]);

        var rule = LandscapeEditor.Apply(files, new AddItem("rule", [new("id", ["r2"]), new("from", ["a"]), new("to", ["c"])]));
        rule.Files.Select(f => f.Path).ShouldBe(["rules.atlas"]);

        var system = LandscapeEditor.Apply(files, new AddItem("system", [new("id", ["shop"])]));
        system.Files.Single().ShouldBe(new ChangedFile("systems.atlas", "system shop\n"));

        var chosen = LandscapeEditor.Apply(files, new AddItem("system", [new("id", ["shop"])], File: "shop/systems.atlas"));
        chosen.Files.Single().Path.ShouldBe("shop/systems.atlas");
    }

    [Theory]
    [InlineData("../x.atlas")]
    [InlineData("/etc/x.atlas")]
    [InlineData("x.yaml")]
    [InlineData(".hidden/x.atlas")]
    [InlineData("c:x.atlas")]
    public void File_Names_Stay_Inside_The_Landscape(string file)
    {
        Error(LandscapeEditor.Apply(One(Web), new AddItem("system", [new("id", ["s"])], File: file)))
            .Code.ShouldBeOneOf(EditCodes.Invalid, EditCodes.Unsupported);
    }

    [Fact]
    public void Adding_Checks_Ids_And_Required_Values()
    {
        Error(LandscapeEditor.Apply(One(Web), new AddItem("element", [new("id", ["web"])]))).Message.ShouldContain("already exists");
        Error(LandscapeEditor.Apply(One(Web), new AddItem("element", [new("kind", ["host"])]))).Message.ShouldContain("`id`");
        Error(LandscapeEditor.Apply(One(Web), new AddItem("connection", [new("from", ["web"])]))).Message.ShouldContain("`to`");
        Error(LandscapeEditor.Apply(One(Web), new AddItem("interface", [new("id", ["x"])]))).Message.ShouldContain("give its parent");
        Error(LandscapeEditor.Apply(One(Web), new AddItem("rule", [new("id", ["x"])], P("element:web")))).Message.ShouldContain("cannot go into");
    }

    [Fact]
    public void Removing_An_Item_Removes_Its_Comments_And_Everything_In_It()
    {
        var result = LandscapeEditor.Apply(One(Web + "\nelement db\n"), new RemoveItem(P("element:web")));

        Text(result).ShouldBe("element db\n");
    }

    [Fact]
    public void Removing_The_Last_Interface_Removes_The_Statement()
    {
        var result = LandscapeEditor.Apply(One(Web), new RemoveItem(P("element:web/interface:https")));

        Text(result).ShouldNotContain("interface");
    }

    [Fact]
    public void Moving_An_Item_To_Another_File_Or_Into_Another_Item()
    {
        (string, string)[] files = [("a.atlas", N(Web)), ("b.atlas", "element host\n")];

        var toFile = LandscapeEditor.Apply(files, new MoveItem(P("element:web"), File: "b.atlas"));
        toFile.Error.ShouldBeNull();
        Text(toFile, "a.atlas").ShouldBe("");
        Text(toFile, "b.atlas").ShouldStartWith("element host\n\n// the web tier\nelement web Web {");

        var nested = LandscapeEditor.Apply(files, new MoveItem(P("element:web"), Parent: P("element:host")));
        Text(nested, "b.atlas").ShouldStartWith("element host {\n  // the web tier\n  element web Web {\n    kind service // nginx in front");

        Error(LandscapeEditor.Apply(files, new MoveItem(P("element:web"), Parent: P("element:web")))).Message.ShouldContain("into itself");
        var iface = LandscapeEditor.Apply(files, new MoveItem(P("element:web/interface:https"), Parent: P("element:host")));
        Text(iface, "b.atlas").ShouldBe("element host {\n  interface https { port 443; app https; exposure internet }\n}\n");
        Error(LandscapeEditor.Apply(files, new MoveItem(P("element:web/interface:https"), File: "b.atlas"))).Message.ShouldContain("give its parent");
    }

    [Fact]
    public void Item_Paths_Read_And_Print()
    {
        var path = ItemPath.Parse("element:web/connection:db:pg");
        path.Steps.ShouldBe([new ItemKey("element", "web"), new ItemKey("connection", "db:pg")]);
        path.ToString().ShouldBe("element:web/connection:db:pg");
        path.ShouldBe(ItemPath.Parse("element:web/connection:db:pg"));
        Should.Throw<FormatException>(() => ItemPath.Parse("element"));
        Should.Throw<FormatException>(() => ItemPath.Parse("element:"));
    }

    [Theory]
    [MemberData(nameof(RoundTripTests.ExampleFiles), MemberType = typeof(RoundTripTests))]
    public void Editing_The_Example_Changes_Only_The_Edited_Line(string name)
    {
        var path = name + ".atlas";
        var text = File.ReadAllText(Path.Combine(Example, path));
        var root = ParseClean(text, path);
        var first = root.Entries.Select(e => Schema.File.ByKey(e.Key)).FirstOrDefault(f => f is { Kind: FieldKind.Items, Type: not null }
            && f.Type.HasKey("description") && f.Type.Header is ["id", ..]);
        if (first is null)
        {
            return;
        }

        var item = root.Items(first.Key)[0];
        var target = ItemPath.Of(LandscapeEditor.KindOf(first), item.Str("id")!);
        var result = LandscapeEditor.Apply([(path, text)], new SetProperty(target, "description", ["edited by a test"]));

        var after = Text(result, path).Split('\n');
        var before = text.Split('\n');
        var added = after.Except(before).ToList();
        var removed = before.Except(after).ToList();
        // one line changes; a one-line block that gets too long is broken into lines, nothing else moves
        removed.Count.ShouldBeLessThanOrEqualTo(1, string.Join("\n", removed));
        added.ShouldContain(l => l.Contains("edited by a test", StringComparison.Ordinal));
        (added.Count == 1 || removed.Count == 1).ShouldBeTrue();
        Printer.Print(ParseClean(Text(result, path), path)).ShouldBe(Text(result, path));
    }
}
