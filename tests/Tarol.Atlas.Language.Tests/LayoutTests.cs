using Tarol.Atlas.Language.Editing;

namespace Tarol.Atlas.Language.Tests;

/// <summary>The layout "one file per app, server and vendor" (FileLayout): atlas split's plan and the editor's placement.</summary>
public sealed class LayoutTests
{
    private const string Topics = """
        zone app App { trust medium; cidrs 10.0.2.0/24 }
        zone inet Internet { trust untrusted; cidrs 0.0.0.0/0 }

        system shop Shop { owner team-shop }
        system mail Mail { hosting saas; vendor cloud; zone inet }

        vendor cloud Cloud { roles saas-provider }

        element host-1 "Host 1" {
          kind host
          zone app

          element web Web { kind webapp; systems shop }
          element agent Agent { kind monitoring }
        }

        element k8s Cluster {
          kind cluster
          zone app

          element ns-shop "namespace shop" {
            kind namespace
            systems shop

            element api API { kind service }
          }
          element ns-ops "namespace ops" { kind namespace }
        }

        element ns-tools "namespace tools" { kind namespace; runs-on k8s }
        element cache Cache { kind cache; zone app; systems shop, mail }
        element fw Firewall { kind firewall; zone app }
        element customer Customer { kind person; zone inet }
        element printer Printer { kind printer; zone app }

        web -> api { encrypted }

        rule r1 { from app; to inet; ports 443 }
        process sell Selling { systems shop }

        """;

    private static List<(string Path, string Text)> Files => [("topics.atlas", Topics)];

    private static Dictionary<string, string> Split(IEnumerable<(string Path, string Text)> files)
    {
        var list = files.ToList();
        var result = LandscapeEditor.Apply(list, FileLayout.Plan(list));
        result.Error.ShouldBeNull(result.Error?.Message);
        var all = list.ToDictionary(f => f.Path, f => f.Text, StringComparer.Ordinal);
        foreach (var f in result.Files)
        {
            all[f.Path] = f.Text;
        }

        return all.Where(f => !string.IsNullOrWhiteSpace(f.Value)).ToDictionary(StringComparer.Ordinal);
    }

    [Fact]
    public void The_Plan_Gives_Apps_Servers_Vendors_And_Topics_Their_Files()
    {
        var moves = FileLayout.Plan(Files).OfType<MoveItem>().Select(m => $"{m.Item} → {m.File}").ToList();
        moves.ShouldBe([
            "system:shop → apps/shop.atlas",
            "system:mail → saas/mail.atlas",
            "vendor:cloud → vendors/cloud.atlas",
            "element:host-1 → servers/host-1.atlas",
            "element:web → apps/shop.atlas",
            "element:k8s → servers/k8s.atlas",
            "element:ns-shop → apps/shop.atlas",
            "element:ns-tools → services/ns-tools.atlas",
            "element:cache → services/cache.atlas",
            "element:fw → network/fw.atlas",
            "element:customer → external/customer.atlas",
            "element:printer → devices/printer.atlas",
            "zone:app → network/zones.atlas",
            "zone:inet → network/zones.atlas",
            "process:sell → processes.atlas",
            "connection:web->api → apps/shop.atlas",
            "rule:r1 → network/firewall.atlas",
        ]);
    }

    [Fact]
    public void Split_Takes_Nested_Elements_Out_With_Runs_On_And_Leaves_The_Rest_Nested()
    {
        var files = Split(Files);

        files.Keys.Order(StringComparer.Ordinal).ShouldBe([
            "apps/shop.atlas", "devices/printer.atlas", "external/customer.atlas", "network/firewall.atlas", "network/fw.atlas",
            "network/zones.atlas", "processes.atlas", "saas/mail.atlas", "servers/host-1.atlas", "servers/k8s.atlas",
            "services/cache.atlas", "services/ns-tools.atlas", "vendors/cloud.atlas",
        ]);
        files["apps/shop.atlas"].ShouldBe("""
            system shop Shop {
              owner team-shop
            }

            element web Web {
              kind webapp
              runs-on host-1
              systems shop
            }

            element ns-shop "namespace shop" {
              kind namespace
              runs-on k8s
              systems shop

              element api API {
                kind service
              }
            }

            web -> api { encrypted }

            """.Replace("\r\n", "\n", StringComparison.Ordinal));
        files["servers/host-1.atlas"].ShouldContain("  element agent Agent {", customMessage: "no home of its own: it stays nested");
        files["servers/k8s.atlas"].ShouldContain("  element ns-ops \"namespace ops\" {");
        files["services/ns-tools.atlas"].ShouldContain("runs-on k8s", customMessage: "a top-level element without a home is a shared service");
    }

    [Fact]
    public void Split_Keeps_The_Meaning_And_A_Second_Split_Changes_Nothing()
    {
        var files = Split(Files);
        var before = LandscapeLoader.LoadTexts(Files);
        var after = LandscapeLoader.LoadTexts(files.Select(f => (f.Key, f.Value)));
        after.Diagnostics.ShouldBeEmpty();

        // the same elements with the same values, wherever they are written
        string Elements(LoadResult r) => string.Join("\n", r.Files.SelectMany(f => Flatten(f.Root.Items("elements"), null)).Order(StringComparer.Ordinal));
        Elements(after).ShouldBe(Elements(before));
        FileLayout.Plan(files.Select(f => (f.Key, f.Value))).ShouldBeEmpty();
    }

    /// <summary>Every element as "id kind runs-on systems", the enclosing element counting as runs-on.</summary>
    private static IEnumerable<string> Flatten(IReadOnlyList<MapNode> elements, string? enclosing) =>
        elements.SelectMany(e => Flatten(e.Items("children"), e.Str("id"))
            .Prepend($"{e.Str("id")} {e.Str("kind")} {e.Str("parent") ?? enclosing} {string.Join(',', e.Strs("systems"))} {e.Str("zone")}"));

    [Fact]
    public void Yaml_Files_And_Unreadable_Files_Are_Not_Split()
    {
        FileLayout.Plan([("old.yaml", "elements: [{ id: 'h', kind: 'host' }]")]).ShouldBeEmpty();
        Should.Throw<FormatException>(() => FileLayout.Plan([("a.atlas", "element x {")])).Message.ShouldContain("fix it before splitting");
    }

    private static string Added(IEnumerable<(string Path, string Text)> files, AddItem add)
    {
        var result = LandscapeEditor.Apply(files, add);
        result.Error.ShouldBeNull(result.Error?.Message);
        return result.Files.Single().Path;
    }

    private static List<(string Path, string Text)> InLayout => [.. Split(Files).Select(f => (f.Key, f.Value))];

    private static PropertyValue V(string property, params string[] value) => new(property, value);

    [Fact]
    public void In_The_Layout_The_Editor_Gives_A_New_App_Server_Or_Vendor_Its_File()
    {
        Added(InLayout, new AddItem("system", [V("id", "crm"), V("name", "CRM")])).ShouldBe("apps/crm.atlas");
        Added(InLayout, new AddItem("system", [V("id", "hr"), V("hosting", "saas")])).ShouldBe("saas/hr.atlas");
        Added(InLayout, new AddItem("vendor", [V("id", "acme")])).ShouldBe("vendors/acme.atlas");
        Added(InLayout, new AddItem("element", [V("id", "vm-9"), V("kind", "vm"), V("zone", "app")])).ShouldBe("servers/vm-9.atlas");
        Added(InLayout, new AddItem("element", [V("id", "worker"), V("systems", "shop"), V("runs-on", "k8s")])).ShouldBe("apps/shop.atlas");
        Added(InLayout, new AddItem("element", [V("id", "ns-x"), V("kind", "namespace"), V("runs-on", "k8s")])).ShouldBe("services/ns-x.atlas");
        Added(InLayout, new AddItem("element", [V("id", "dns"), V("kind", "service"), V("zone", "app")])).ShouldBe("services/dns.atlas");
        Added(InLayout, new AddItem("connection", [V("from", "cache"), V("to", "web")])).ShouldBe("services/cache.atlas");
        Added(InLayout, new AddItem("rule", [V("id", "r2"), V("from", "app"), V("to", "inet")])).ShouldBe("network/firewall.atlas");
        Added(InLayout, new AddItem("risk", [V("id", "R-1"), V("title", "x")])).ShouldBe("risks.atlas");
    }

    [Fact]
    public void Split_Gives_Each_Site_A_File_With_Everything_In_It()
    {
        List<(string Path, string Text)> files =
        [
            ("topics.atlas", Topics + """
                rack fra1-r02 "Rack R02" { parent fra1-sr1 }
                site fra1 "FRA-1" {
                  room fra1-sr1 "Server room" { rack fra1-r01 }
                }
                room lonely "A room of no site"
                element cam Camera { kind camera; zone app; location lonely }
                element ap "Access point" { kind access-point; zone app }

                """),
        ];

        var moves = FileLayout.Plan(files).OfType<MoveItem>().Select(m => $"{m.Item} → {m.File}").ToList();
        moves.ShouldContain("site:fra1 → locations/fra1.atlas");
        moves.ShouldContain("rack:fra1-r02 → locations/fra1.atlas");
        moves.ShouldContain("room:lonely → locations/lonely.atlas");
        moves.ShouldContain("element:cam → devices/cam.atlas");
        moves.ShouldContain("element:ap → network/ap.atlas");
        moves.IndexOf("site:fra1 → locations/fra1.atlas").ShouldBeLessThan(moves.IndexOf("rack:fra1-r02 → locations/fra1.atlas"), "the site heads its file");

        var split = Split(files);
        split["locations/fra1.atlas"].ShouldBe("""
            site fra1 FRA-1 {
              room fra1-sr1 "Server room" {
                rack fra1-r01
              }
            }

            rack fra1-r02 "Rack R02" {
              parent fra1-sr1
            }

            """.Replace("\r\n", "\n", StringComparison.Ordinal));
        FileLayout.Plan(split.Select(f => (f.Key, f.Value))).ShouldBeEmpty();

        // the editor: a new site gets its own file, a building declared with a parent goes to its parent's file
        var inLayout = split.Select(f => (f.Key, f.Value)).ToList();
        Added(inLayout, new AddItem("site", [V("id", "hh"), V("name", "Hamburg")])).ShouldBe("locations/hh.atlas");
        Added(inLayout, new AddItem("rack", [V("id", "fra1-r03"), V("parent", "fra1-sr1")])).ShouldBe("locations/fra1.atlas");
        Added(inLayout, new AddItem("rack", [V("id", "x-r1"), V("parent", "nowhere")])).ShouldBe("locations/x-r1.atlas");
    }

    [Fact]
    public void A_Nested_Location_Is_Found_By_Its_Id()
    {
        List<(string Path, string Text)> files = [("locations/fra1.atlas", "site fra1 { building a { floor a0 { room sr1 { rack r1 } } } }\n")];

        var result = LandscapeEditor.Apply(files, new SetProperty(ItemPath.Of("rack", "r1"), "description", ["42 U"]));

        result.Error.ShouldBeNull(result.Error?.Message);
        result.Files.Single().Text.ShouldContain("description \"42 U\"");
        ItemReader.Read(files, ItemPath.Of("rack", "r1")).ShouldNotBeNull().Path.ShouldBe("rack:r1");
    }

    [Fact]
    public void Without_The_Layout_The_Editor_Keeps_Topic_Files()
    {
        Added(Files, new AddItem("system", [V("id", "crm")])).ShouldBe("topics.atlas");
        Added(Files, new AddItem("element", [V("id", "vm-9"), V("kind", "vm"), V("zone", "app")])).ShouldBe("topics.atlas");
        FileLayout.IsUsed(["topics.atlas", "apps.atlas"]).ShouldBeFalse();
        FileLayout.IsUsed(["landscape.atlas", "servers/a.atlas"]).ShouldBeTrue();
    }
}
