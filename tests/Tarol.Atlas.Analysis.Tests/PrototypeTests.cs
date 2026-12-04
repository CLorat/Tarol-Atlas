using Tarol.Atlas.Analysis.Model;
using Tarol.Atlas.Language;

namespace Tarol.Atlas.Analysis.Tests;

/// <summary>
/// The prototype's check tests (Infra-Viewer tests/check.test.ts), one C# test per vitest case. The landscapes are written in
/// the prototype's YAML format, in flow style, so each case reads like the original object literal.
/// </summary>
public sealed class PrototypeTests
{
    // one top-level key per line, so cases can override keys like the prototype's object spread
    internal const string Base = """
        zones: [{ id: 'internet', trust: 'untrusted', cidrs: ['0.0.0.0/0'] }, { id: 'dmz', trust: 'low', cidrs: ['10.0.1.0/24'] }, { id: 'app', trust: 'medium', cidrs: ['10.0.2.0/24'] }, { id: 'data', trust: 'high', cidrs: ['10.0.3.0/24'], microsegmented: true }]
        elements: [{ id: 'user', kind: 'person', zone: 'internet' }, { id: 'lb', zone: 'dmz', interfaces: [{ id: 'https', port: 443, exposure: 'public' }] }, { id: 'api', zone: 'app', interfaces: [{ id: 'http', port: 8080 }, { id: 'admin', port: 9000 }] }, { id: 'db', zone: 'data', ip: '10.0.3.10', interfaces: [{ id: 'pg', port: 5432 }] }, { id: 'db2', zone: 'data', ip: '10.0.3.11', interfaces: [{ id: 'pg', port: 5432 }] }]
        connections: [{ from: 'user', to: 'lb:https', encrypted: true }, { from: 'lb', to: 'api:http', encrypted: true }, { from: 'api', to: 'db', encrypted: true }]
        """;

    internal const string Rules = "{ id: 'r1', from: 'internet', to: 'lb', ports: 443 }, { id: 'r2', from: 'lb', to: 'api', ports: 8080 }, { id: 'r3', from: 'api', to: 'db', ports: 5432 }";

    private static readonly DateOnly Now = new(2026, 12, 4);

    private static Dictionary<string, string> Keys(string yaml)
    {
        var map = new Dictionary<string, string>(StringComparer.Ordinal);
        foreach (var line in yaml.Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
        {
            var i = line.IndexOf(": ", StringComparison.Ordinal);
            map[line[..i]] = line[(i + 2)..];
        }

        return map;
    }

    /// <summary>The object spread <c>{ ...a, ...b }</c>.</summary>
    internal static string Merge(params string[] parts)
    {
        var map = new Dictionary<string, string>(StringComparer.Ordinal);
        foreach (var part in parts)
        {
            foreach (var (k, v) in Keys(part))
            {
                map[k] = v;
            }
        }

        return string.Join('\n', map.Select(e => $"{e.Key}: {e.Value}"));
    }

    private static AnalysisResult Files(DateOnly? now, params (string Name, string Yaml)[] files)
    {
        var load = LandscapeLoader.LoadTexts(files.Select(f => (f.Name, f.Yaml)));
        load.Diagnostics.Where(d => d.Severity == Severity.Error).ShouldBeEmpty();
        return Checker.Analyze(load, new AnalyzeOptions { Now = now ?? Now });
    }

    /// <summary><c>run(extra, fw)</c>: the base landscape with the firewall in one file, the extra keys in another.</summary>
    private static AnalysisResult Run(string extra = "", string fw = Rules, DateOnly? now = null) =>
        Files(now, ("base.yaml", Merge(Base, $"firewall: [{fw}]")), ("extra.yaml", extra));

    private static List<string> Codes(AnalysisResult a) => [.. a.Findings.Where(f => f.Severity != Sev.Info).Select(f => f.Code)];

    private static List<string> Problems(AnalysisResult a) => [.. a.Findings.Where(f => f.Accepted != true && f.Severity != Sev.Info).Select(f => f.Code)];

    private static Element El(AnalysisResult a, string id) => a.Landscape.Elements.First(e => e.Id == id);

    // ---- net helpers

    [Fact]
    public void Parses_ports()
    {
        Net.ParsePorts(["80, 443"]).ShouldBe([new PortRange(80, 80), new PortRange(443, 443)]);
        Net.ParsePorts(["22", "8000-8010"]).ShouldBe([new PortRange(22, 22), new PortRange(8000, 8010)]);
        Net.ParsePorts(null).ShouldBeEmpty();
        Should.Throw<FormatException>(() => Net.ParsePorts(["99999"]));
    }

    [Fact]
    public void Covers_ports()
    {
        Net.PortsCover(Net.ParsePorts(["8000-8100"]), Net.ParsePorts(["8080"])).ShouldBeTrue();
        Net.PortsCover(Net.ParsePorts(["443"]), Net.ParsePorts(["80"])).ShouldBeFalse();
        Net.PortsCover([], Net.ParsePorts(["80"])).ShouldBeTrue();
    }

    [Fact]
    public void Compares_cidrs()
    {
        Net.CidrContains("10.0.0.0/16", "10.0.3.10").ShouldBeTrue();
        Net.CidrContains("10.0.0.0/16", "10.1.0.0/24").ShouldBeFalse();
        Net.CidrContains("0.0.0.0/0", "192.168.1.1").ShouldBeTrue();
    }

    // ---- firewall checks

    [Fact]
    public void Accepts_a_consistent_landscape() => Codes(Run()).ShouldBeEmpty();

    [Fact]
    public void Reports_a_connection_without_firewall_rule() =>
        Codes(Run(fw: "{ id: 'r1', from: 'internet', to: 'lb', ports: 443 }, { id: 'r2', from: 'lb', to: 'api', ports: 8080 }"))
            .ShouldContain("connection-not-allowed");

    [Fact]
    public void Honours_deny_rules_first_match() =>
        Codes(Run(fw: $"{{ id: 'd1', from: 'app', to: 'data', action: 'deny' }}, {Rules}")).ShouldContain("connection-denied");

    [Fact]
    public void Checks_traffic_inside_microsegmented_zones() =>
        Codes(Run("connections: [{ from: 'db', to: 'db2', encrypted: true }]")).ShouldContain("connection-not-allowed");

    [Fact]
    public void Does_not_filter_traffic_inside_a_normal_zone() =>
        Codes(Run("""
            elements: [{ id: 'worker', zone: 'app' }]
            connections: [{ from: 'worker', to: 'api:admin' }]
            """)).ShouldBeEmpty();

    [Fact]
    public void Flags_unused_rules() =>
        Run(fw: $"{Rules}, {{ id: 'r9', from: 'dmz', to: 'db', ports: 5432 }}").Findings.First(f => f.Code == "unused-rule").Refs.ShouldContain("r9");

    [Fact]
    public void Flags_rules_that_open_more_interfaces_than_needed()
    {
        var codes = Codes(Run(fw: "{ id: 'r1', from: 'internet', to: 'lb', ports: 443 }, { id: 'r2', from: 'lb', to: 'app', ports: '8000-9000' }, { id: 'r3', from: 'api', to: 'db', ports: 5432 }"));
        codes.ShouldContain("overbroad-rule"); // api:admin also opened
        codes.ShouldContain("overbroad-ports");
    }

    [Fact]
    public void Detects_interfaces_exposed_beyond_their_declared_exposure()
    {
        var a = Run(fw: $"{Rules}, {{ id: 'oops', from: 'any', to: 'api', ports: 9000 }}");
        var f = a.Findings.First(x => x.Code == "over-exposed");
        f.Severity.ShouldBe(Sev.Error);
        f.Refs.ShouldBe(["oops", "api"]);
        a.Exposed["api"].Interfaces.ShouldBe(["admin"]);
    }

    [Fact]
    public void Treats_unknown_public_cidrs_as_untrusted_sources() =>
        Codes(Run(fw: $"{Rules}, {{ id: 'vendor', from: '203.0.113.0/24', to: 'db', ports: 5432 }}")).ShouldContain("over-exposed");

    [Fact]
    public void Flags_connections_that_violate_declared_exposure() =>
        Codes(Run("connections: [{ from: 'user', to: 'api:http', encrypted: true }]", $"{Rules}, {{ id: 'r5', from: 'internet', to: 'api', ports: 8080 }}"))
            .ShouldContain("exposure-violation");

    [Fact]
    public void Flags_any_port_rules_from_the_internet_as_errors() =>
        Run(fw: $"{Rules}, {{ id: 'wide', from: 'internet', to: 'lb' }}").Findings.First(f => f.Code == "any-port-rule").Severity.ShouldBe(Sev.Error);

    [Fact]
    public void Flags_shadowed_rules() =>
        Run(fw: $"{Rules}, {{ id: 'dup', from: 'app', to: 'data', ports: 5432 }}").Findings.First(f => f.Code == "shadowed-rule").Refs.ShouldBe(["dup"]);

    // ---- policies

    [Fact]
    public void Enforces_deny_policies_on_connections_and_rules() =>
        Run("policies: [{ id: 'p1', deny: { from: 'dmz', to: 'data' } }]", $"{Rules}, {{ id: 'bad', from: 'lb', to: 'db', ports: 5432 }}")
            .Findings.Where(f => f.Code == "policy-violation").Select(f => string.Join(',', f.Refs)).ShouldContain("bad,p1");

    [Fact]
    public void Enforces_encryption_policies() =>
        Codes(Run("""
            policies: [{ id: 'tls', requireEncryption: { from: 'app', to: 'data' } }]
            connections: [{ from: 'api', to: 'db2', encrypted: false }]
            """, $"{Rules}, {{ id: 'r4', from: 'api', to: 'db2', ports: 5432 }}")).ShouldContain("policy-violation");

    // ---- file shares

    [Fact]
    public void Does_not_flag_other_shares_on_the_same_port_as_overbroad()
    {
        var a = Run("""
            elements: [{ id: 'fs', kind: 'fileshare', zone: 'data', ip: '10.0.3.50', interfaces: [{ id: 'finance', port: 445 }, { id: 'public', port: 445 }] }]
            connections: [{ from: 'api', to: 'fs:finance', access: 'write', encrypted: true }]
            """, $"{Rules}, {{ id: 'smb', from: 'api', to: 'fs', ports: 445 }}");
        Codes(a).ShouldBeEmpty();
        a.Landscape.Connections.First(c => c.To == "fs").Access.ShouldBe("write");
    }

    // ---- cross-cutting aspects

    private const string Siem = """
        zones: [{ id: 'sec', trust: 'restricted', cidrs: ['10.0.9.0/24'] }]
        elements: [{ id: 'siem', kind: 'security', zone: 'sec', interfaces: [{ id: 'syslog', port: 6514 }] }, { id: 'mon', kind: 'monitoring', zone: 'sec' }]
        """;

    [Fact]
    public void Aspect_generates_push_connections_that_need_firewall_rules()
    {
        var a = Run(Merge(Siem, "aspects: [{ id: 'log', target: 'siem:syslog', encrypted: true, members: { zones: ['dmz', 'app'] } }]"));
        a.Landscape.Connections.Where(c => c.Aspect == "log").Select(c => c.From).Order(StringComparer.Ordinal).ShouldBe(["api", "lb"]);
        a.Findings.Count(f => f.Code == "connection-not-allowed").ShouldBe(2);
    }

    [Fact]
    public void Aspect_is_satisfied_by_a_zone_wide_rule() =>
        Codes(Run(Merge(Siem, "aspects: [{ id: 'log', target: 'siem:syslog', encrypted: true, members: { zones: ['dmz', 'app'] } }]"),
            $"{Rules}, {{ id: 'logs', from: ['dmz', 'app'], to: 'siem', ports: 6514 }}")).ShouldBeEmpty();

    [Fact]
    public void Aspect_adds_the_pulled_interface_to_members()
    {
        var a = Run(Merge(Siem, "aspects: [{ id: 'node', target: 'mon', direction: 'pull', interface: { id: 'exporter', port: 9100 }, encrypted: true, members: { ids: ['db'] } }]"),
            $"{Rules}, {{ id: 'scrape', from: 'mon', to: 'db', ports: 9100 }}");
        El(a, "db").Interfaces.Select(i => i.Id).ShouldContain("exporter");
        Codes(a).ShouldBeEmpty();
    }

    [Fact]
    public void Aspect_reports_gaps_and_honours_opt_in_and_opt_out()
    {
        var a = Run("""
            zones: [{ id: 'sec', trust: 'restricted', cidrs: ['10.0.9.0/24'] }]
            elements: [{ id: 'siem', kind: 'security', zone: 'sec', interfaces: [{ id: 'syslog', port: 6514 }] }, { id: 'mon', kind: 'monitoring', zone: 'sec' }, { id: 'legacy', zone: 'app', tags: ['server'], aspects: ['!log'] }, { id: 'special', zone: 'data', aspects: ['log'] }]
            aspects: [{ id: 'log', members: { tags: ['server'] }, expect: { tags: ['server'] } }]
            """);
        var aspect = a.Landscape.Aspects[0];
        aspect.Members.ShouldBe(["special"]);
        aspect.Gaps.ShouldBe(["legacy"]);
        Codes(a).ShouldContain("aspect-gap");
    }

    // ---- model integrity

    [Fact]
    public void Reports_unknown_references_and_duplicate_ids()
    {
        var codes = Codes(Run("""
            elements: [{ id: 'lb' }, { id: 'x', zone: 'nowhere' }]
            connections: [{ from: 'x', to: 'ghost' }]
            """));
        codes.ShouldContain("duplicate-id");
        codes.ShouldContain("unknown-ref");
    }

    [Fact]
    public void Requires_an_interface_when_the_target_has_several() =>
        Codes(Run("connections: [{ from: 'lb', to: 'api' }]")).ShouldContain("ambiguous-interface");

    [Fact]
    public void Inherits_zones_from_parents() =>
        El(Run("elements: [{ id: 'k8s', zone: 'app', children: [{ id: 'pod' }] }]"), "pod").Zone.ShouldBe("app");

    // ---- systems

    private const string Sys = """
        systems: [{ id: 'tms' }, { id: 'wms' }, { id: 'api' }]
        elements: [{ id: 'tms-app', zone: 'app', systems: ['tms'], children: [{ id: 'tms-worker' }] }, { id: 'printer', kind: 'printer', zone: 'app', systems: ['tms', 'wms'] }]
        """;

    [Fact]
    public void One_element_belongs_to_several_systems_and_membership_is_inherited()
    {
        var a = Run(Sys);
        El(a, "printer").Systems.ShouldBe(["tms", "wms"]);
        El(a, "tms-worker").Systems.ShouldBe(["tms"]);
        a.Landscape.Systems.First(s => s.Id == "tms").Members.ShouldBe(["tms-app", "tms-worker", "printer"], ignoreOrder: true);
    }

    [Fact]
    public void Keeps_system_ids_apart_from_element_ids() => Codes(Run(Sys)).ShouldNotContain("duplicate-id");

    [Fact]
    public void Reports_unknown_systems() =>
        Codes(Run("elements: [{ id: 'x', zone: 'app', systems: ['nope'] }]")).ShouldContain("unknown-ref");

    [Fact]
    public void Groups_shared_elements_into_a_combined_system_box()
    {
        var v = Views.SystemView(Run(Sys));
        var shared = v.Landscape.Zones.First(z => z.Display?.Systems.Count == 2);
        shared.Display!.Systems.ShouldBe(["tms", "wms"]);
        El(v, "printer").Zone.ShouldBe(shared.Id);
    }

    [Fact]
    public void An_opened_system_holds_all_its_parts()
    {
        var v = Views.SystemView(Run(Sys), "wms");
        El(v, "printer").Zone.ShouldBe("sys~wms");
        v.Landscape.Zones.ShouldNotContain(z => z.Display != null && z.Display.Systems.Count == 2);
        v.Landscape.Zones.ShouldContain(z => z.Id == "sys~tms");
    }

    // ---- server view

    private const string Servers = """
        elements: [{ id: 'vm-a', kind: 'vm', zone: 'app', ip: '10.0.2.5', children: [{ id: 'svc1' }, { id: 'svc2' }] }, { id: 'vm-b', kind: 'vm', zone: 'data', ip: '10.0.3.20', children: [{ id: 'store', interfaces: [{ id: 'pg', port: 5432 }] }] }]
        connections: [{ from: 'svc1', to: 'store', encrypted: true }, { from: 'svc2', to: 'store', encrypted: true }]
        """;

    [Fact]
    public void Rolls_component_connections_up_to_one_server_flow_and_finds_the_missing_rule()
    {
        var f = Views.RequiredFlows(Run(Servers)).List.First(x => x.From == "vm-a" && x.To == "vm-b");
        f.Via.Count.ShouldBe(2);
        f.Status.ShouldBe("missing");
        f.Sources.ShouldBe(["10.0.2.5"]);
    }

    [Fact]
    public void Marks_the_flow_allowed_once_a_rule_exists() =>
        Views.RequiredFlows(Run(Servers, $"{Rules}, {{ id: 'r4', from: 'vm-a', to: 'vm-b', ports: 5432 }}"))
            .List.First(x => x.From == "vm-a" && x.To == "vm-b").Status.ShouldBe("allowed");

    [Fact]
    public void Shows_hosted_components_on_servers()
    {
        var v = Views.ServerView(Run(Servers));
        v.View!.Hosted!["vm-a"].Select(h => h.Id).ShouldBe(["svc1", "svc2"]);
        v.Landscape.Elements.ShouldNotContain(e => e.Id == "svc1");
    }

    // ---- protection needs (CIA)

    private const string Cia = """
        systems: [{ id: 'shop' }, { id: 'wms' }]
        processes: [{ id: 'sales', cia: { c: 'high', i: 'high', a: 'normal' }, systems: ['shop'], rto: '4h' }, { id: 'shipping', cia: { c: 'normal', i: 'normal', a: 'very-high' }, systems: ['wms'], rto: '2h' }]
        elements: [{ id: 'vm-1', kind: 'vm', zone: 'app', children: [{ id: 'shop-svc', systems: ['shop'] }, { id: 'wms-svc', systems: ['wms'] }] }, { id: 'printer', kind: 'printer', zone: 'app', systems: ['shop', 'wms'] }]
        """;

    [Fact]
    public void Passes_process_needs_down_to_systems_components_and_servers()
    {
        var a = Run(Cia);
        var shop = a.Landscape.Systems.First(s => s.Id == "shop").Cia!;
        (shop.C, shop.I, shop.A).ShouldBe(("high", "high", "normal"));
        (El(a, "shop-svc").Cia!.C, El(a, "shop-svc").Cia!.A).ShouldBe(("high", "normal"));
        // a shared device gets the maximum of its systems
        var printer = El(a, "printer").Cia!;
        (printer.C, printer.I, printer.A).ShouldBe(("high", "high", "very-high"));
        printer.Why.A.ShouldBe(["process:shipping", "system:wms"]);
        // a server gets the maximum of what runs on it
        var vm = El(a, "vm-1").Cia!;
        (vm.C, vm.A).ShouldBe(("high", "very-high"));
        vm.Why.A.ShouldBe(["process:shipping", "system:wms", "runs:wms-svc"]);
        El(a, "api").Cia.ShouldBeNull(); // not in any system
    }

    [Fact]
    public void Takes_the_strictest_rto_of_the_processes() =>
        Run(Merge(Cia, "processes: [{ id: 'sales', cia: { c: 'high', i: 'high', a: 'normal' }, systems: ['shop'], rto: '4h' }, { id: 'shipping', cia: { c: 'normal', i: 'normal', a: 'very-high' }, systems: ['wms'], rto: '2h' }, { id: 'p3', systems: ['shop'], rto: '30m', cia: {} }]"))
            .Landscape.Systems.First(s => s.Id == "shop").Rto.ShouldBe("30m");

    [Fact]
    public void Lowers_a_value_only_with_a_reason()
    {
        AnalysisResult Lowered(string reason) =>
            Run(Merge(Cia, $"elements: [{{ id: 'printer', kind: 'printer', zone: 'app', systems: ['wms'], cia: {{ a: 'normal' }}{reason} }}]"));
        var without = Lowered("");
        Codes(without).ShouldContain("cia-lowered");
        El(without, "printer").Cia!.A.ShouldBe("very-high");
        var withReason = Lowered(", ciaReason: '12 spare printers on site'");
        Codes(withReason).ShouldNotContain("cia-lowered");
        El(withReason, "printer").Cia!.A.ShouldBe("normal");
    }

    [Fact]
    public void Reports_unknown_systems_in_processes() =>
        Codes(Run(Merge(Cia, "processes: [{ id: 'x', systems: ['nope'], cia: {} }]"))).ShouldContain("unknown-ref");

    [Fact]
    public void Checks_encryption_zones_and_redundancy_against_the_needs()
    {
        var codes = Codes(Run("""
            systems: [{ id: 'shop' }]
            processes: [{ id: 'sales', cia: { c: 'high', i: 'high', a: 'very-high' }, systems: ['shop'] }]
            elements: [{ id: 'web', zone: 'dmz', systems: ['shop'], redundancy: 'active-active', interfaces: [{ id: 'https', port: 8443 }] }, { id: 'svc', zone: 'app', systems: ['shop'], redundancy: 'none', interfaces: [{ id: 'http', port: 8081 }] }]
            connections: [{ from: 'web', to: 'svc', auth: 'mtls' }]
            """));
        codes.ShouldContain("cia-encryption-unknown");
        codes.ShouldContain("cia-zone");
        codes.ShouldContain("cia-spof");
    }

    [Theory]
    [InlineData("normal", "low")]
    [InlineData("high", "medium")]
    public void Rates_findings_by_the_protection_needs_of_what_they_affect(string c, string level) =>
        Run($$"""
            systems: [{ id: 's' }]
            processes: [{ id: 'p', cia: { c: '{{c}}', i: 'normal', a: 'normal' }, systems: ['s'] }]
            elements: [{ id: 'x', zone: 'data', systems: ['s'], interfaces: [{ id: 'p', port: 7000 }] }]
            connections: [{ from: 'api', to: 'x', encrypted: false }]
            """, $"{Rules}, {{ id: 'r9', from: 'api', to: 'x', ports: 7000 }}")
            .Findings.First(f => f.Code == "unencrypted-crossing").Rating!.Level.ShouldBe(level);

    // ---- risk register

    private static string Risk(string extra) => Merge(Base, $"""
        connections: [{"{"} from: 'api', to: 'db2', encrypted: false {"}"}]
        firewall: [{Rules}, {"{"} id: 'r5', from: 'api', to: 'db2', ports: 5432 {"}"}]
        risks: [{"{"} id: 'R1', title: 'plaintext to db2', covers: {"{"} code: 'unencrypted-crossing', to: 'db2' {"}"}{extra} {"}"}]
        """);

    private const string Accept = ", status: 'accepted', owner: 'CISO', reason: 'legacy', until: '2027-03-31'";

    private static AnalysisResult One(string yaml, DateOnly? now = null) => Files(now, ("b.yaml", yaml));

    [Fact]
    public void Keeps_findings_a_problem_until_the_risk_is_accepted()
    {
        var a = One(Risk(", status: 'open'"));
        Problems(a).ShouldContain("unencrypted-crossing");
        a.Findings.First(f => f.Code == "unencrypted-crossing").Risk.ShouldBe("R1");
    }

    [Fact]
    public void Removes_accepted_findings_from_the_problems()
    {
        var a = One(Risk(Accept));
        Problems(a).ShouldNotContain("unencrypted-crossing");
        a.Landscape.Risks[0].Accepted.ShouldBeTrue();
        a.Landscape.Risks[0].Findings.ShouldBe(["unencrypted-crossing:api->db2#1,api,db2"]);
    }

    [Fact]
    public void Warns_before_and_fails_after_the_acceptance_expires()
    {
        Problems(One(Risk(Accept), new DateOnly(2027, 3, 20))).ShouldContain("risk-expiring");
        var late = One(Risk(Accept), new DateOnly(2027, 4, 1));
        late.Findings.Where(f => f.Severity == Sev.Error).Select(f => f.Code).ShouldContain("risk-expired");
        Problems(late).ShouldContain("unencrypted-crossing");
    }

    [Fact]
    public void Rejects_acceptances_without_owner_reason_or_expiry()
    {
        var a = One(Risk(", status: 'accepted'"));
        Codes(a).ShouldContain("risk-incomplete");
        Problems(a).ShouldContain("unencrypted-crossing");
    }

    [Fact]
    public void Reports_risks_whose_finding_is_gone() =>
        Codes(Run($"risks: [{{ id: 'R2', title: 'old', covers: {{ code: 'unencrypted-crossing', to: 'db' }}{Accept} }}]")).ShouldContain("risk-stale");

    [Fact]
    public void Lists_open_manual_risks_as_problems() =>
        Problems(Run("risks: [{ id: 'R3', title: 'bus factor', elements: ['api'] }]")).ShouldContain("risk-open");

    // ---- roles, device profiles and VPNs

    private const string Access = """
        zones: [{ id: 'office', trust: 'medium', cidrs: ['10.20.0.0/16'] }]
        systems: [{ id: 'fin' }]
        processes: [{ id: 'acc', cia: { c: 'high', i: 'very-high', a: 'normal' }, systems: ['fin'] }]
        elements: [{ id: 'erp', zone: 'app', systems: ['fin'], interfaces: [{ id: 'https', port: 8443 }] }]
        baselines: { normal: ['edr'], high: ['mfa'], 'very-high': ['usb-block'] }
        profiles: [{ id: 'laptop', zone: 'office', managedBy: 'intune', controls: ['edr'] }]
        roles: [{ id: 'finance', profiles: ['laptop'], access: [{ to: 'erp:https', encrypted: true, auth: 'saml' }] }, { id: 'support', profiles: ['laptop'], access: [{ to: 'api:http', encrypted: true, auth: 'ldap' }] }]
        """;

    private const string AccessRules = $"{Rules}, {{ id: 'o1', from: 'office', to: 'erp', ports: 8443 }}, {{ id: 'o2', from: 'office', to: 'api', ports: 8080 }}";

    private static AnalysisResult RunA(string extra = "", string fw = AccessRules) => Run(Merge(Access, extra), fw);

    [Fact]
    public void Turns_role_access_into_connections_from_the_device()
    {
        var a = RunA(fw: Rules);
        var refs = a.Findings.Where(f => f.Code == "connection-not-allowed").Select(f => f.Refs[0]).ToList();
        refs.ShouldContain("role:finance:laptop->erp:https");
        refs.ShouldContain("role:support:laptop->api:http");
        Codes(RunA()).ShouldNotContain("connection-not-allowed");
    }

    [Fact]
    public void Derives_the_device_baseline_from_what_its_roles_can_reach()
    {
        var a = RunA();
        var p = a.Landscape.Profiles[0];
        p.Level.ShouldBe("very-high");
        p.Required.ShouldBe(["edr", "mfa", "usb-block"]);
        p.Missing.ShouldBe(["mfa", "usb-block"]);
        Codes(a).ShouldContain("device-baseline");
    }

    [Fact]
    public void Reports_roles_that_reach_more_because_they_share_a_network()
    {
        var messages = RunA().Findings.Where(x => x.Code == "role-overreach").Select(x => x.Message).ToList();
        messages.Count.ShouldBe(2);
        messages[0].ShouldContain("erp:https (for finance)");
        messages[1].ShouldContain("api:http (for support)");
    }

    [Fact]
    public void Gives_shared_devices_the_role_of_the_device()
    {
        var a = RunA("""
            profiles: [{ id: 'kiosk', kind: 'desktop', zone: 'office', shared: true, roles: ['finance'] }]
            roles: [{ id: 'finance', access: ['erp:https'] }]
            """);
        a.Landscape.Roles[0].Profiles.ShouldBe(["kiosk"]);
        a.Landscape.Connections.ShouldContain(c => c.From == "kiosk" && c.To == "erp");
    }

    [Fact]
    public void Requires_dedicated_devices_for_privileged_roles()
    {
        var a = RunA("roles: [{ id: 'admin', privileged: true, profiles: ['laptop'], access: ['api:admin'] }, { id: 'support', profiles: ['laptop'], access: ['api:http'] }]");
        Codes(a).ShouldContain("privileged-shared-device");
        a.Landscape.Profiles[0].Level.ShouldBe("very-high");
    }

    [Fact]
    public void Adds_a_vpn_pool_per_profile_with_its_own_zone_and_element()
    {
        var a = RunA("vpns: [{ id: 'ra', type: 'point-to-site', gateway: 'lb', ike: 'ikev2', proposal: 'aes256gcm', auth: ['certificate'], pools: [{ profile: 'laptop', cidr: '10.99.0.0/24' }] }]");
        a.Landscape.Zones.First(z => z.Id == "ra-laptop").Cidrs.ShouldBe(["10.99.0.0/24"]);
        a.Landscape.Profiles[0].Elements.ShouldBe(["laptop", "laptop--ra"]);
        // the pool needs its own rules, and MFA because the laptops reach very-high systems
        Codes(a).ShouldContain("connection-not-allowed");
        Codes(a).ShouldContain("vpn-no-mfa");
    }

    [Fact]
    public void Checks_site_to_site_traffic_selectors_and_crypto()
    {
        List<string> S2s(string networks, string proposal = "aes256gcm-sha384") => Codes(RunA(
            $"vpns: [{{ id: 's2s', type: 'site-to-site', ike: 'ikev2', proposal: '{proposal}', sites: [{{ gateway: 'lb', zones: ['office'], networks: ['10.20.0.0/16'] }}, {{ gateway: 'api', zones: ['app', 'data'], networks: [{networks}] }}] }}]"));
        S2s("'10.0.3.0/24'").ShouldContain("vpn-not-covered"); // erp / api live in 10.0.2.0/24
        S2s("'10.0.2.0/24', '10.0.3.0/24'").ShouldContain("vpn-selector-unused");
        S2s("'10.0.2.0/24'").ShouldNotContain("vpn-not-covered");
        S2s("'10.0.2.0/24'", "3des-md5-dh2").ShouldContain("vpn-weak-crypto");
    }

    // ---- example landscape (the JSON-schema case is replaced by the language's own checks: the example loads with 0 errors)

    [Fact]
    public void Example_has_no_errors()
    {
        var a = Support.AnalyzeFolder(Support.Example);
        a.Findings.Where(f => f.Severity == Sev.Error && f.Accepted != true).ShouldBeEmpty();
        a.Exposed.Keys.ShouldBe(["reverse-proxy"]);
    }
}
