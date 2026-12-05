using static Tarol.Atlas.Language.Tests.Support;

namespace Tarol.Atlas.Language.Tests;

/// <summary>The prototype's YAML format, read into the same tree as the DSL (ADR-001).</summary>
public sealed class YamlTests
{
    [Fact]
    public void Shapes_Match_The_Dsl()
    {
        var yaml = ParseClean("""
            zones:
              - id: dc
                cidrs: 10.0.0.0/16
                microsegmented: yes
                zones: { id: dmz, layout: { after: db } }
            elements:
              - id: shop
                parent: k8s
                connections: [{ to: "db:pg", encrypted: true }]
            roles:
              - { id: admins, access: ["bastion:ssh", { to: grafana, app: https }] }
            baselines: { high: [mfa, no-local-admin], normal: edr, none: }
            """, "t.yaml");
        var dsl = ParseClean("""
            zone dc { cidrs 10.0.0.0/16; microsegmented; zone dmz { layout { after db } } }
            element shop { runs-on k8s; -> db:pg { encrypted } }
            role admins { access bastion:ssh; access grafana { app https } }
            baseline high mfa, no-local-admin
            baseline normal edr
            """);
        Dump(yaml).Replace(",none:[]", "", StringComparison.Ordinal).ShouldBe(Dump(dsl));
    }

    [Fact]
    public void Null_Values_Are_Absent() =>
        Dump(ParseClean("title: Shop\ndiagram:\nzones: ~", "t.yml")).ShouldBe("""{title:"Shop"}""");

    [Fact]
    public void Empty_File_Is_Empty() => ParseClean("# only a comment\n", "t.yaml").Entries.ShouldBeEmpty();

    [Fact]
    public void Positions_Point_At_The_Key()
    {
        var (_, diagnostics) = Parse("zones:\n  - id: a\n    turst: low", "z.yaml");
        diagnostics[0].Span.ToString().ShouldBe("z.yaml:3:5");
    }

    [Fact]
    public void Comments_Are_Carried_To_The_Next_Statement()
    {
        var root = ParseClean("""
            # yaml-language-server: $schema=x.json
            # Zones of the datacenter.

            zones:
              # the edge
              - id: dmz
                # untrusted traffic lands here
                trust: low
            """, "t.yaml");
        var dmz = root.Items("zones")[0];
        dmz.Comments.ShouldBe(["Zones of the datacenter.", Comment.Blank, "the edge"]);
        dmz["trust"]!.Comments.ShouldBe(["untrusted traffic lands here"]);
    }
}
