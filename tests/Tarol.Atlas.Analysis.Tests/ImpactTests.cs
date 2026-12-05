using Tarol.Atlas.Analysis.Model;
using static Tarol.Atlas.Analysis.Tests.Support;

namespace Tarol.Atlas.Analysis.Tests;

/// <summary>The impact analysis of a draft against main (ADR-003 §3).</summary>
public sealed class ImpactTests
{
    private const string Base = """
        zone inet Internet { trust untrusted; cidrs 0.0.0.0/0 }
        zone dmz { trust low; cidrs 10.0.1.0/24 }
        zone app { trust medium; cidrs 10.0.2.0/24 }

        system shop Shop { owner team-shop; criticality high }
        system wiki Wiki { owner team-docs }
        process sell Selling { owner sales; systems shop }

        element web { kind service; zone dmz; ip 10.0.1.10; systems shop; interface https { port 443; exposure public } }
        element api { kind service; zone app; ip 10.0.2.10; systems shop; interface http { port 8080 } }
        element docs { kind service; zone app; ip 10.0.2.20; systems wiki; interface http { port 8080 } }

        web -> api:http { encrypted; auth jwt }

        rule r1 { from inet; to web; ports 443 }
        rule r2 { from web; to api; ports 8080 }

        """;

    private static ImpactReport Compare(string before, string after) => Impact.Compare(Analyze(before), Analyze(after));

    [Fact]
    public void Nothing_Changed_Is_Low()
    {
        var report = Compare(Base, Base);

        report.Empty.ShouldBeTrue();
        report.Risk.ShouldBe("low");
        report.NewFindings.ShouldBeEmpty();
        report.Affected.ShouldBeEmpty();
    }

    [Fact]
    public void A_Changed_Field_Of_An_Element_In_A_Plain_System_Is_Low()
    {
        var report = Compare(Base, Base.Replace("element docs { kind service;", "element docs { kind service; owner team-x;", StringComparison.Ordinal));

        var change = report.Changes.ShouldHaveSingleItem();
        change.ShouldBe(change with { Kind = "element", Id = "docs", Change = "changed" });
        change.Fields.ShouldBe([new FieldChange("owner", null, "team-x")]);
        report.Affected.Single().Id.ShouldBe("wiki");
        report.Risk.ShouldBe("low");
    }

    [Fact]
    public void Changed_Interfaces_Are_Listed_One_By_One_Not_As_Json()
    {
        var after = Base.Replace("element docs { kind service; zone app; ip 10.0.2.20; systems wiki; interface http { port 8080 } }",
            "element docs { kind service; zone app; ip 10.0.2.20; systems wiki; interface http { port 8081 }; interface admin { port 9000-9010; app https } }",
            StringComparison.Ordinal);

        var change = Compare(Base, after).Changes.ShouldHaveSingleItem();

        change.Fields.ShouldBe([
            new FieldChange("interfaces admin", null, "protocol tcp; ports 9000-9010; app https; exposure internal"),
            new FieldChange("interfaces http.ports", "8080", "8081"),
        ]);
    }

    [Fact]
    public void Touching_A_Critical_System_Is_Medium_And_Names_Its_Processes()
    {
        var report = Compare(Base, Base.Replace("element api { kind service;", "element api { kind service; tech Kotlin;", StringComparison.Ordinal));

        report.Risk.ShouldBe("medium");
        report.Affected.Select(a => (a.Kind, a.Id, a.Owner)).ShouldBe([("system", "shop", "team-shop"), ("process", "sell", "sales")]);
    }

    [Fact]
    public void A_New_Connection_Needs_A_Flow_And_Is_At_Least_High()
    {
        var after = Base + "web -> docs:http { encrypted; auth jwt }\n";
        var report = Compare(Base, after);

        report.Changes.ShouldContain(c => c.Kind == "connection" && c.Change == "added");
        var flow = report.FlowsAdded.ShouldHaveSingleItem();
        flow.From.ShouldBe("web");
        flow.To.ShouldBe("docs");
        flow.Status.ShouldBe("missing");
        report.NewFindings.ShouldContain(f => f.Code == "connection-not-allowed" || f.Severity == Sev.Error);
        Impact.RiskLevels.ToList().IndexOf(report.Risk).ShouldBeGreaterThanOrEqualTo(2);
    }

    [Fact]
    public void A_New_Error_Finding_Is_Critical()
    {
        var after = Base + "web -> docs:http { encrypted; auth jwt }\n";
        var report = Compare(Base, after);

        report.NewFindings.ShouldContain(f => f.Severity == Sev.Error);
        report.Risk.ShouldBe("critical");
        report.RiskReasons.ShouldContain(r => r.StartsWith("critical: ", StringComparison.Ordinal));
    }

    [Fact]
    public void Opening_A_Rule_From_Outside_Exposes_And_Rollback_Names_It()
    {
        var before = Base + "web -> docs:http { encrypted; auth jwt }\n";
        var after = before + "rule r3 { from web; to docs; ports 8080 }\nrule r4 { from inet; to api; ports 8080 }\n";
        var report = Compare(before, after);

        report.ResolvedFindings.ShouldNotBeEmpty();
        report.FlowsChanged.ShouldContain(f => f.To == "docs" && f.Status == "allowed");
        report.NewlyExposed.ShouldContain(e => e.Element == "api");
        report.RiskReasons.ShouldContain(r => r.Contains("untrusted", StringComparison.Ordinal));
    }

    [Fact]
    public void Protection_Needs_Changes_Are_High()
    {
        var after = Base.Replace("system wiki Wiki { owner team-docs }", "system wiki Wiki { owner team-docs; cia { c high } }", StringComparison.Ordinal);
        var report = Compare(Base, after);

        report.CiaChanges.ShouldContain(c => c.Kind == "system" && c.Id == "wiki" && c.Before == "normal/normal/normal" && c.After == "high/normal/normal");
        report.CiaChanges.ShouldContain(c => c.Kind == "element" && c.Id == "docs");
        report.Risk.ShouldBe("high");
    }

    [Fact]
    public void Removed_Items_Are_Listed()
    {
        var after = Base.Replace("element docs { kind service; zone app; ip 10.0.2.20; systems wiki; interface http { port 8080 } }\n", "", StringComparison.Ordinal);
        var report = Compare(Base, after);

        report.Changes.ShouldContain(new ItemChange("element", "docs", "docs", "removed", []));
        report.Affected.ShouldContain(a => a.Id == "wiki" && a.Why.Contains("element docs removed"));
    }

    [Fact]
    public void Markdown_Has_The_Same_Sections_Every_Time()
    {
        var md = Impact.ToMarkdown(Compare(Base, Base + "web -> docs:http { encrypted; auth jwt }\n"));

        md.ShouldStartWith("**Change risk: critical**");
        md.ShouldContain("#### What changed");
        md.ShouldContain("- added connection `");
        md.ShouldContain("#### New findings");
        md.ShouldContain("#### Firewall flows needed now");
        md.ShouldContain("- web → docs tcp/8080 (missing)");
    }

    [Fact]
    public void Editing_The_Example_Gives_A_Readable_Report()
    {
        var before = AnalyzeFolder(Example);
        var after = AnalyzeFolder(Example);
        Impact.Compare(before, after).Empty.ShouldBeTrue("the same landscape twice must not show changes (derived values are ignored)");
    }

    [Fact]
    public void A_Changed_Vendor_Affects_The_Systems_It_Provides_Or_Supports()
    {
        var vendors = Base + "vendor host Hosting { roles support; dpa; contract { ends 2030-01-31 } }\nvendor maker Maker\n";
        var before = vendors.Replace("system wiki Wiki { owner team-docs }", "system wiki Wiki { owner team-docs; support-by host }", StringComparison.Ordinal)
            .Replace("element api { kind service;", "element api { kind service; vendor maker;", StringComparison.Ordinal);
        var report = Compare(before, before.Replace("ends 2030-01-31", "ends 2031-01-31", StringComparison.Ordinal)
            .Replace("vendor maker Maker", "vendor maker Maker { url https://maker.example }", StringComparison.Ordinal));

        report.Changes.Select(c => $"{c.Kind} {c.Id} {string.Join(", ", c.Fields.Select(f => $"{f.Field}: {f.Before} → {f.After}"))}").ShouldBe([
            "vendor host contract.ends: 2030-01-31 → 2031-01-31",
            "vendor maker url:  → https://maker.example",
        ]);
        report.Affected.Select(a => $"{a.Id}: {string.Join(", ", a.Why)}").ShouldBe(["shop: vendor maker changed", "wiki: vendor host changed", "sell: uses system shop"]);
    }

    [Fact]
    public void A_Connection_Added_In_An_Earlier_File_Does_Not_Renumber_The_Others()
    {
        // unnamed connections are numbered in load order: a.atlas is read before b.atlas
        var b = ("b.atlas", Base.Replace("web -> api:http { encrypted; auth jwt }", "web -> api:http { auth jwt }", StringComparison.Ordinal));
        var before = Checker.Analyze(Tarol.Atlas.Language.LandscapeLoader.LoadTexts([("a.atlas", ""), b]), new AnalyzeOptions { Now = AsOf });
        var after = Checker.Analyze(Tarol.Atlas.Language.LandscapeLoader.LoadTexts([("a.atlas", "docs -> api:http { encrypted; auth jwt }\n"), b]), new AnalyzeOptions { Now = AsOf });
        after.Landscape.Connections.Single(c => c.From == "web").Id.ShouldNotBe(before.Landscape.Connections.Single(c => c.From == "web").Id, "the precondition: the id changed");

        var report = Impact.Compare(before, after);

        report.Changes.Select(c => $"{c.Change} {c.Kind} {c.Id}").ShouldBe(["added connection docs->api:http"]);
        report.ResolvedFindings.ShouldBeEmpty();
        report.NewFindings.ShouldNotContain(f => f.Refs.Contains("web"));
    }
}
