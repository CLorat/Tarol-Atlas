using System.Text.Json;
using System.Text.Json.Nodes;
using Tarol.Atlas.Analysis.Model;
using Tarol.Atlas.Language;
using static Tarol.Atlas.Analysis.Tests.Support;

namespace Tarol.Atlas.Analysis.Tests;

/// <summary>Physical locations: site › building › floor › room › rack, and <c>location</c> on elements (Atlas only).</summary>
public sealed class LocationTests
{
    private const string Zones = """
        zone app App { trust medium; cidrs 10.0.2.0/24 }

        """;

    private const string Fra1 = """
        site fra1 "Datacenter FRA-1" {
          address "Frankfurt am Main"
          building fra1-a "Building A" {
            floor fra1-a-0 "Ground floor" {
              room fra1-sr1 "Server room 0.12" {
                rack fra1-r01 "Rack R01"
              }
            }
          }
        }

        """;

    private static AnalysisResult AnalyzeFiles(params (string Path, string Text)[] files) =>
        Checker.Analyze(LandscapeLoader.LoadTexts(files), new AnalyzeOptions { Now = AsOf });

    [Fact]
    public void Nested_Locations_Are_Listed_With_Their_Level_And_Parent()
    {
        var a = Analyze(Zones + Fra1 + """
            element esx-01 { kind host; zone app; location fra1-r01 }
            element vm-1 { kind vm; runs-on esx-01 }
            """);

        a.Findings.ShouldBeEmpty(string.Join("\n", a.Findings.Select(f => f.Message)));
        a.Landscape.Locations.Select(l => $"{l.Level} {l.Id} {l.Parent}").ShouldBe([
            "site fra1 ", "building fra1-a fra1", "floor fra1-a-0 fra1-a", "room fra1-sr1 fra1-a-0", "rack fra1-r01 fra1-sr1",
        ]);
        a.Landscape.Locations[0].Address.ShouldBe("Frankfurt am Main");
        a.Landscape.Locations[0].Name.ShouldBe("Datacenter FRA-1");
        a.Landscape.Elements.Single(e => e.Id == "esx-01").Location.ShouldBe("fra1-r01");
        a.Landscape.Elements.Single(e => e.Id == "vm-1").Location.ShouldBeNull("what runs on hardware inherits its place in the viewer; the model keeps what is written");
    }

    [Fact]
    public void The_Json_Has_The_Viewers_Shape()
    {
        var text = Zones + Fra1 + """
            room fra1-sr2 "Server room 0.14" {
              parent fra1-a-0
              description "Second fire compartment"
              icon server
              links { plan https://wiki.example.com/fra1 }
              meta { power "2 feeds" }
            }
            element esx-01 { kind host; zone app; location fra1-r01 }
            """;
        var a = Analyze(text);

        var json = JsonNode.Parse(JsonSerializer.Serialize(a.Landscape, AtlasJson.Default.Landscape))!;
        var site = json["locations"]![0]!.AsObject();
        site.Select(p => p.Key).ShouldBe(["id", "name", "level", "address", "links", "meta", "source"]);
        site["level"]!.GetValue<string>().ShouldBe("site");
        var room = json["locations"]!.AsArray().Single(l => (string?)l!["id"] == "fra1-sr2")!.AsObject();
        room.Select(p => p.Key).ShouldBe(["id", "name", "level", "parent", "description", "icon", "links", "meta", "source"]);
        room["links"]!["plan"]!.GetValue<string>().ShouldBe("https://wiki.example.com/fra1");
        room["meta"]!["power"]!.GetValue<string>().ShouldBe("2 feeds");
        room["source"]!["line"]!.GetValue<int>().ShouldBe(text[..text.IndexOf("room fra1-sr2", StringComparison.Ordinal)].Count(c => c == '\n') + 1);
        json["elements"]!.AsArray().Single(e => (string?)e!["id"] == "esx-01")!["location"]!.GetValue<string>().ShouldBe("fra1-r01");
    }

    [Fact]
    public void Flat_Declarations_In_Other_Files_Are_Listed_After_Their_Parents()
    {
        var a = AnalyzeFiles(
            ("a.atlas", "rack hh-r01 \"Rack R01\" { parent hh-it }\n"),
            ("b.atlas", "room hh-it \"IT room\" { parent hh }\n"),
            ("c.atlas", "site hh Hamburg { address Hamburg }\nsite empty Empty\n"));

        a.Findings.ShouldBeEmpty(string.Join("\n", a.Findings.Select(f => f.Message)));
        a.Landscape.Locations.Select(l => l.Id).ShouldBe(["hh", "hh-it", "hh-r01", "empty"], "parents before their children, else declaration order");
    }

    [Fact]
    public void Location_Ids_Are_Their_Own_Namespace_And_Checked()
    {
        var a = Analyze(Zones + """
            site fra1 "FRA-1" { rack "bad id" }
            site fra1 "again"
            element fra1 { kind host; zone app }
            """);

        a.Codes("invalid-id").Select(f => f.Message).ShouldBe(["rack with invalid or duplicate id \"bad id\""]);
        a.Codes("duplicate-id").Select(f => f.Message).ShouldBe(["site with invalid or duplicate id \"fra1\""], "an element may share a location's id");
        a.Landscape.Locations.Select(l => l.Name).ShouldBe(["FRA-1"]);
    }

    [Fact]
    public void Unknown_Parents_And_Locations_Are_Reported_And_Dropped()
    {
        var a = Analyze(Zones + """
            room r1 "Room 1" { parent nowhere }
            element sw-1 { kind switch; zone app; location attic }
            """);

        a.Codes("unknown-ref").Select(f => f.Message).ShouldBe([
            "room r1: unknown parent location \"nowhere\"",
            "element sw-1: unknown location \"attic\"",
        ]);
        a.Codes("unknown-ref")[1].Refs.ShouldBe(["sw-1"]);
        a.Landscape.Locations.Single().Parent.ShouldBeNull();
        a.Landscape.Elements.Single().Location.ShouldBeNull();
    }

    [Fact]
    public void A_Location_Contains_Only_Lower_Levels()
    {
        var a = Analyze(Zones + """
            site s1 Site {
              rack r1 "Rack directly in the site"
              room room1 Room {
                building b1 "Building in a room"
              }
            }
            floor f1 Floor { parent r1 }
            site s2 "Site in a site" { parent s1 }
            """);

        a.Codes("location-level").Select(f => f.Message).ShouldBe([
            "room room1 cannot contain building b1 – a location contains only lower levels (site, building, floor, room, rack)",
            "rack r1 cannot contain floor f1 – a location contains only lower levels (site, building, floor, room, rack)",
            "site s1 cannot contain site s2 – a location contains only lower levels (site, building, floor, room, rack)",
        ]);
        a.Codes("location-level").ShouldAllBe(f => f.Severity == "error" && f.Rating == null);
    }

    [Fact]
    public void A_Parent_Cycle_Is_Reported()
    {
        var a = Analyze("room a A { parent b }\nroom b B { parent a }\n");

        a.Codes("cycle").Select(f => f.Message).ShouldBe(["room a: parent chain contains a cycle"]);
        a.Landscape.Locations.Select(l => $"{l.Id} {l.Parent}").ShouldBe(["a ", "b a"]);
    }

    [Fact]
    public void A_Location_On_Something_That_Runs_On_Hardware_Is_A_Warning()
    {
        var a = Analyze(Zones + Fra1 + """
            element esx-01 { kind host; zone app; location fra1-r01 }
            element cam-1 { kind camera; zone app; location fra1-sr1 }
            element ap-1 { kind access-point; zone app; location fra1-a-0 }
            element plc-1 { kind plc; zone app; location fra1-sr1 }
            element th-1 { kind sensor; zone app; location fra1-r01 }
            element db { kind database; runs-on esx-01; location fra1-r01 }
            element vm-1 { kind vm; runs-on esx-01; location fra1-r01 }
            element odd { kind toaster; zone app; location fra1-r01 }
            """);

        a.Codes("location-on-logical").Select(f => f.Message).ShouldBe([
            "element db is a database, not hardware: it runs on hardware – give the location to what it runs on",
            "element vm-1 is a vm, not hardware: it runs on hardware – give the location to what it runs on",
        ]);
        a.Codes("location-on-logical").ShouldAllBe(f => f.Severity == "warning" && f.Rating == null);
        a.Codes("unknown-kind").ShouldHaveSingleItem("an unknown kind is reported once, not also as logical");
    }

    [Fact]
    public void The_New_Kinds_Are_Known()
    {
        var a = Analyze(Zones + string.Join("\n", ((string[])["camera", "plc", "sensor", "access-point"]).Select(k => $"element x-{k} {{ kind {k}; zone app }}")));

        a.Codes("unknown-kind").ShouldBeEmpty();
    }

    [Fact]
    public void Locations_Can_Be_Written_In_Yaml()
    {
        var a = AnalyzeFiles(("l.yaml", """
            sites: [{ id: 'hh', name: 'Hamburg', buildings: [{ id: 'hall', floors: [{ id: 'hall-0', rooms: [{ id: 'it', racks: [{ id: 'r1' }] }] }] }] }]
            elements: [{ id: 'fw', kind: 'firewall', location: 'r1' }]
            """));

        a.Landscape.Locations.Select(l => $"{l.Level} {l.Id}").ShouldBe(["site hh", "building hall", "floor hall-0", "room it", "rack r1"]);
        a.Codes("unknown-ref").ShouldBeEmpty();
    }

    [Fact]
    public void A_Changed_Location_Is_Listed_By_The_Impact_Analysis()
    {
        var before = Analyze(Zones + Fra1);
        var after = Analyze(Zones + Fra1.Replace("\"Rack R01\"", "\"Rack R01\" { description \"42 U\" }", StringComparison.Ordinal)
            + "room fra1-sr2 \"Server room 0.14\" { parent fra1-a-0 }\n");

        var report = Impact.Compare(before, after);
        report.Changes.Select(c => $"{c.Kind} {c.Id} {c.Change}").ShouldBe(["location fra1-r01 changed", "location fra1-sr2 added"]);
    }

    [Fact]
    public void The_Example_Places_Its_Hardware()
    {
        var a = AnalyzeFolder(Example);
        var byId = a.Landscape.Locations.ToDictionary(l => l.Id);
        a.Landscape.Locations.Where(l => l.Parent is null).Select(l => l.Id).ShouldBe(["fra1", "hh", "hq"]);
        a.Landscape.Locations.ShouldAllBe(l => l.Parent == null || a.Landscape.Locations.IndexOf(byId[l.Parent]) < a.Landscape.Locations.IndexOf(l));
        a.Landscape.Elements.Single(e => e.Id == "esx-01").Location.ShouldBe("fra1-c10");
        a.Landscape.Elements.Single(e => e.Id == "cam-dock").Kind.ShouldBe("camera");
        a.Findings.Where(f => f.Code.StartsWith("location", StringComparison.Ordinal)).ShouldBeEmpty();
    }
}
