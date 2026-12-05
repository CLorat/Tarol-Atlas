using static Tarol.Atlas.Analysis.Tests.Support;

namespace Tarol.Atlas.Analysis.Tests;

/// <summary>Vendors, SaaS systems and their checks (Atlas only; docs/language/reference.md "vendor", "system").</summary>
public sealed class VendorTests
{
    private const string Zones = """
        zone internet Internet { trust untrusted; cidrs 0.0.0.0/0 }
        zone app App { trust medium; cidrs 10.0.2.0/24 }
        rule r1 { from app; to internet; ports 443 }

        """;

    [Fact]
    public void A_Saas_System_Without_Elements_Gets_One_That_Can_Be_Connected_To()
    {
        var a = Analyze(Zones + """
            vendor cloudmail "Cloud Mail Inc." { roles saas-provider; dpa }
            system mail "Mail" {
              owner team-workplace
              hosting saas
              vendor cloudmail
              zone internet
              tech "mail and calendar"
              interface https { port 443; app https; exposure public }
            }
            element crm CRM { zone app; -> mail:https { encrypted; auth jwt } }
            """);
        var e = a.Landscape.Elements.Single(x => x.Id == "mail");
        e.Kind.ShouldBe("saas");
        e.Zone.ShouldBe("internet");
        e.Tech.ShouldBe("mail and calendar");
        e.Owner.ShouldBe("team-workplace");
        e.Vendor.ShouldBe("cloudmail");
        e.Systems.ShouldBe(["mail"]);
        e.Interfaces.Single().Id.ShouldBe("https");
        e.Source.Line.ShouldBe(5, "the element points at the system's declaration");
        a.Landscape.Systems.Single().Members.ShouldBe(["mail"]);
        a.Landscape.Connections.Single().To.ShouldBe("mail");
        a.Findings.Where(f => f.Severity != "info").ShouldBeEmpty(string.Join("\n", a.Findings.Select(f => f.Message)));
        var vendor = a.Landscape.Vendors.Single();
        vendor.Systems.ShouldBe(["mail"]);
        vendor.Elements.ShouldBeEmpty("the made-up element is the system, not a second thing the vendor provides");
    }

    [Fact]
    public void A_Saas_System_With_Elements_Gets_None_And_Its_Element_Properties_Are_Reported()
    {
        var a = Analyze(Zones + """
            vendor v V { roles saas-provider }
            system mail Mail { hosting saas; vendor v; zone internet }
            element mail-api "Mail API" { kind saas; zone internet; systems mail }
            system crm CRM { tech "CRM" }
            element crm-app "CRM app" { zone app; systems crm }
            """);
        a.Landscape.Elements.Select(e => e.Id).ShouldBe(["mail-api", "crm-app"]);
        a.Codes("invalid-value").Select(f => f.Message).ShouldBe([
            "system mail: zone only apply to a SaaS system without elements (hosting saas) – write them on its elements",
            "system crm: tech only apply to a SaaS system without elements (hosting saas) – write them on its elements",
        ]);
        a.Codes("saas-without-vendor").ShouldBeEmpty("the element's system names the vendor");
    }

    [Fact]
    public void A_Saas_System_Whose_Id_Is_Taken_Is_An_Error()
    {
        var a = Analyze(Zones + """
            system mail Mail { hosting saas }
            element mail "Mail server" { zone app }
            """);
        a.Codes("duplicate-id").Single().Message.ShouldStartWith("SaaS system mail has no elements and its id is already used by element");
    }

    [Fact]
    public void Unknown_Vendors_And_Bad_Values_Are_Reported()
    {
        var a = Analyze(Zones + """
            vendor v V { roles maker; contract { ends 31.12.2027; notice soon } }
            system s S { hosting cloud; vendor nobody }
            element x X { zone app; support-by v, gone }
            """);
        a.Codes("unknown-ref").Select(f => f.Message).ShouldBe(["system s: unknown vendor \"nobody\"", "element x: unknown vendor \"gone\""]);
        a.Codes("invalid-value").Select(f => f.Message).ShouldBe([
            "system s: hosting must be on-prem, hosted or saas",
            "vendor v: unknown role \"maker\" (vendor, saas-provider, hosting, support, supplier, contractor)",
            "vendor v: contract ends must be a date (yyyy-MM-dd)",
            "vendor v: contract notice must look like 30d, 6w, 3m or 1y",
        ]);
        a.Landscape.Elements.Single(e => e.Id == "x").SupportBy.ShouldBe(["v"]);
        a.Landscape.Vendors.Single().Elements.ShouldBe(["x"]);
    }

    [Theory]
    [InlineData("2027-03-31", "3m", "2026-12-04", "vendor v: notice for contract C-1 must be given by 2026-12-31 (in 27 days); it ends on 2027-03-31")]
    [InlineData("2027-03-31", "3m", "2026-12-31", "vendor v: notice for contract C-1 must be given by 2026-12-31 (today); it ends on 2027-03-31")]
    [InlineData("2027-01-15", null, "2026-12-04", "vendor v: contract C-1 ends on 2027-01-15 (in 42 days)")]
    [InlineData("2027-03-31", "3m", "2026-09-01", null)]
    [InlineData("2027-03-31", "3m", "2027-01-05", null)]
    [InlineData("2026-11-30", "1y", "2026-12-04", "vendor v: contract C-1 ended on 2026-11-30")]
    public void Contracts_Are_Reported_Before_Their_Notice_Date_And_After_Their_End(string ends, string? notice, string now, string? expected)
    {
        var a = Analyze($"vendor v V {{ contract {{ id C-1; ends {ends}{(notice is null ? "" : $"; notice {notice}")} }} }}", now);
        var messages = a.Findings.Where(f => f.Code.StartsWith("contract-", StringComparison.Ordinal)).Select(f => f.Message).ToList();
        if (expected is null)
        {
            messages.ShouldBeEmpty();
        }
        else
        {
            messages.ShouldBe([expected]);
        }
    }

    [Fact]
    public void A_Risk_Covers_The_Contract_Of_One_Vendor_Not_Of_Every_Vendor()
    {
        var a = Analyze("""
            vendor a A { contract { ends 2027-01-15 } }
            vendor b B { contract { ends 2027-01-20 } }
            risk r1 "Contract A runs out" {
              covers { code contract-notice; refs a }
              owner it; status accepted; accepted-by cio; accepted-on 2026-11-01; until 2027-06-30; reason "renewed"
            }
            """);
        a.Codes("contract-notice").Select(f => (f.Refs.Single(), f.Accepted == true)).ShouldBe([("b", false), ("a", true)]);
    }

    [Fact]
    public void The_Notice_Date_Is_The_End_Minus_The_Notice_Period() =>
        Analyze("vendor v V { contract { ends 2028-02-29; notice 6w } }").Landscape.Vendors.Single().Contract!.NoticeBy.ShouldBe("2028-01-18");

    private const string Confidential = Zones + """
        process p P { cia { c high; i normal; a normal }; systems s }
        system s S { support-by v }
        element x X { zone app; systems s }

        """;

    [Theory]
    [InlineData("vendor v V { roles support }", true)]
    [InlineData("vendor v V", true)]
    [InlineData("vendor v V { roles support; dpa }", false)]
    [InlineData("vendor v V { roles vendor, supplier }", false)]
    public void A_Vendor_That_Handles_Confidential_Data_Needs_A_Dpa(string vendor, bool reported)
    {
        var findings = Analyze(Confidential + vendor).Codes("vendor-without-dpa");
        if (reported)
        {
            var f = findings.Single();
            f.Message.ShouldBe("vendor v handles confidential data (system s) but has no data processing agreement (dpa)");
            f.Refs.ShouldBe(["v", "x"]);
            f.Rating.ShouldNotBeNull().Level.ShouldNotBeNull();
        }
        else
        {
            findings.ShouldBeEmpty();
        }
    }

    [Fact]
    public void A_Saas_Element_Is_Not_Reported_For_Its_Untrusted_Zone()
    {
        var landscape = Zones + """
            process p P { cia { c high; i normal; a normal }; systems s }
            system s S
            element x X { kind saas; zone internet; systems s; vendor v }
            vendor v V { roles saas-provider }

            """;
        var a = Analyze(landscape);
        a.Codes("cia-zone").ShouldBeEmpty();
        a.Codes("vendor-without-dpa").Single().Refs.ShouldBe(["v", "x"]);
        Analyze(landscape.Replace("kind saas", "kind service", StringComparison.Ordinal)).Codes("cia-zone").ShouldHaveSingleItem();
    }

    [Fact]
    public void A_Saas_Element_Without_A_Vendor_Is_Reported_Unless_Its_System_Has_One()
    {
        Analyze(Zones + "element x X { kind saas; zone internet }").Codes("saas-without-vendor").Single().Refs.ShouldBe(["x"]);
        Analyze(Zones + "vendor v V\nsystem s S { vendor v }\nelement x X { kind saas; zone internet; systems s }").Codes("saas-without-vendor").ShouldBeEmpty();
    }
}
