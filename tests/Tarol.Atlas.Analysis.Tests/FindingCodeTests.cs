using Tarol.Atlas.Language;

namespace Tarol.Atlas.Analysis.Tests;

/// <summary>
/// One minimal landscape per finding code that the prototype's tests do not trigger, so every code the engine reports has a
/// test that makes it appear (the base landscape and rules are the prototype tests' ones).
/// </summary>
public sealed class FindingCodeTests
{
    private const string Rules = PrototypeTests.Rules;

    private const string Office = """
        zones: [{ id: 'office', trust: 'medium', cidrs: ['10.20.0.0/16'] }]
        systems: [{ id: 'fin' }]
        processes: [{ id: 'acc', cia: { c: 'high', i: 'high', a: 'normal' }, systems: ['fin'] }]
        elements: [{ id: 'erp', zone: 'app', systems: ['fin'], interfaces: [{ id: 'https', port: 8443 }] }]
        profiles: [{ id: 'laptop', zone: 'office' }]
        roles: [{ id: 'finance', profiles: ['laptop'], access: ['erp:https'] }]
        """;

    private const string OfficeRules = $"{Rules}, {{ id: 'o1', from: 'office', to: 'erp', ports: 8443 }}";

    public static TheoryData<string, string, string> Cases => new()
    {
        { "any-any-rule", "", $"{Rules}, {{ id: 'aa', from: 'any', to: 'any' }}" },
        { "broad-source", "elements: [{ id: 'w1', zone: 'app' }, { id: 'w2', zone: 'app' }]",
            "{ id: 'r1', from: 'internet', to: 'lb', ports: 443 }, { id: 'r2', from: 'lb', to: 'api', ports: 8080 }, { id: 'r3', from: 'app', to: 'db', ports: 5432 }" },
        { "cia-missing", "systems: [{ id: 's' }]\nprocesses: [{ id: 'p', systems: ['s'] }]\nelements: [{ id: 'x', zone: 'app', systems: ['s'] }]", Rules },
        { "cia-no-auth", """
            systems: [{ id: 's' }]
            processes: [{ id: 'p', cia: { c: 'normal', i: 'high', a: 'normal' }, systems: ['s'] }]
            elements: [{ id: 'x', zone: 'data', systems: ['s'], interfaces: [{ id: 'p', port: 7000 }] }]
            connections: [{ from: 'api', to: 'x', encrypted: true }]
            """, $"{Rules}, {{ id: 'r9', from: 'api', to: 'x', ports: 7000 }}" },
        { "cia-plaintext", """
            systems: [{ id: 's' }]
            processes: [{ id: 'p', cia: { c: 'very-high', i: 'normal', a: 'normal' }, systems: ['s'] }]
            elements: [{ id: 'y', zone: 'app', systems: ['s'] }, { id: 'z', zone: 'app', systems: ['s'], interfaces: [{ id: 'p', port: 7000 }] }]
            connections: [{ from: 'y', to: 'z', encrypted: false }]
            """, Rules },
        { "connection-any-port", "elements: [{ id: 'w', zone: 'app' }]\nconnections: [{ from: 'lb', to: 'w', encrypted: true }]", $"{Rules}, {{ id: 'rw', from: 'lb', to: 'w' }}" },
        { "empty-system", "systems: [{ id: 'lonely' }]", Rules },
        { "encryption-unknown", "connections: [{ from: 'user', to: 'lb:https' }]", Rules },
        { "no-auth", "connections: [{ from: 'user', to: 'api:http', encrypted: true }]", $"{Rules}, {{ id: 'x', from: 'internet', to: 'api', ports: 8080 }}" },
        { "no-zone", "elements: [{ id: 'floating' }]", Rules },
        { "process-without-systems", "processes: [{ id: 'p', cia: { c: 'high', i: 'normal', a: 'normal' } }]", Rules },
        { "public-in-trusted-zone", "elements: [{ id: 'x', zone: 'data', interfaces: [{ id: 'w', port: 443, exposure: 'public' }] }]", Rules },
        { "public-not-reachable", "elements: [{ id: 'x', zone: 'data', interfaces: [{ id: 'w', port: 443, exposure: 'public' }] }]", Rules },
        { "redundancy-unknown", """
            systems: [{ id: 's' }]
            processes: [{ id: 'p', cia: { c: 'normal', i: 'normal', a: 'very-high' }, systems: ['s'] }]
            elements: [{ id: 'x', zone: 'app', systems: ['s'] }]
            """, Rules },
        { "risk-reopened", """
            connections: [{ from: 'api', to: 'db2', encrypted: false }]
            risks: [{ id: 'R1', title: 'plaintext', status: 'closed', covers: { code: 'unencrypted-crossing', to: 'db2' } }]
            """, $"{Rules}, {{ id: 'r5', from: 'api', to: 'db2', ports: 5432 }}" },
        { "role-without-device", "roles: [{ id: 'r', access: ['api:http'] }]", Rules },
        { "shared-device-without-role", "zones: [{ id: 'office', trust: 'medium', cidrs: ['10.20.0.0/16'] }]\nprofiles: [{ id: 'kiosk', zone: 'office', shared: true }]", Rules },
        { "system-without-process", "systems: [{ id: 'a' }, { id: 'b' }]\nprocesses: [{ id: 'p', systems: ['a'], cia: {} }]", Rules },
        { "undeclared-port", "", $"{Rules}, {{ id: 'ssh', from: 'api', to: 'db', ports: 22 }}" },
        { "unknown-kind", "elements: [{ id: 'x', zone: 'app', kind: 'toaster' }]", Rules },
        { "unmanaged-device", Office, OfficeRules },
        { "vpn-crypto-unknown", PrototypeTests.Merge(Office, "vpns: [{ id: 'ra', type: 'point-to-site', gateway: 'lb', auth: ['certificate', 'mfa'], pools: [{ profile: 'laptop', cidr: '10.99.0.0/24' }] }]"), OfficeRules },
        { "vpn-pool-overlap", PrototypeTests.Merge(Office, "vpns: [{ id: 'ra', type: 'point-to-site', gateway: 'lb', auth: ['certificate', 'mfa'], pools: [{ profile: 'laptop', cidr: '10.0.2.0/25' }] }]"), OfficeRules },
        { "vpn-selector-broad", PrototypeTests.Merge(Office, "vpns: [{ id: 's2s', type: 'site-to-site', ike: 'ikev2', proposal: 'aes256gcm-sha384', sites: [{ gateway: 'lb', zones: ['office'], networks: ['10.20.0.0/16'] }, { gateway: 'api', zones: ['app', 'data'], networks: ['10.0.0.0/16'] }] }]"), OfficeRules },
        { "privileged-target-reachable", """
            zones: [{ id: 'office', trust: 'medium', cidrs: ['10.20.0.0/16'] }]
            profiles: [{ id: 'admin-pc', zone: 'office', managedBy: 'intune' }, { id: 'laptop', zone: 'office', managedBy: 'intune' }]
            roles: [{ id: 'dba', privileged: true, profiles: ['admin-pc'], access: ['db:pg'] }, { id: 'staff', profiles: ['laptop'], access: ['api:http'] }]
            """, $"{Rules}, {{ id: 'o1', from: 'office', to: 'db', ports: 5432 }}, {{ id: 'o2', from: 'office', to: 'api', ports: 8080 }}" },
        { "cycle", "elements: [{ id: 'a', parent: 'b', zone: 'app' }, { id: 'b', parent: 'a' }]", Rules },
        { "invalid-cidr", "zones: [{ id: 'bad', cidrs: ['10.0.0.0/33'] }]", Rules },
        { "invalid-ip", "elements: [{ id: 'x', zone: 'app', ip: '999.1.1.1' }]", Rules },
        { "invalid-port", "elements: [{ id: 'x', zone: 'app', interfaces: [{ id: 'p', port: 70000 }] }]", Rules },
        { "invalid-rule", "", $"{Rules}, {{ id: 'half', from: 'app' }}" },
        { "invalid-aspect", "aspects: [{ id: 'n', target: 'api', direction: 'pull', members: { ids: ['db'] } }]", Rules },
        { "invalid-id", "elements: [{ id: 'Bad Id!', zone: 'app' }]", Rules },
        { "invalid-value", "elements: [{ id: 'x', zone: 'app', layout: { column: 'middle' } }]", Rules },

        // Atlas only: vendors and SaaS (not in the prototype)
        { "saas-without-vendor", "systems: [{ id: 'mail', hosting: 'saas', zone: 'internet' }]", Rules },
        { "contract-expired", "vendors: [{ id: 'v', contract: { ends: '2026-01-31' } }]", Rules },
        { "contract-notice", "vendors: [{ id: 'v', contract: { ends: '2027-03-31', notice: '3m' } }]", Rules },
        { "vendor-without-dpa", """
            systems: [{ id: 's', supportBy: ['v'] }]
            processes: [{ id: 'p', cia: { c: 'high', i: 'normal', a: 'normal' }, systems: ['s'] }]
            elements: [{ id: 'x', zone: 'app', systems: ['s'] }]
            vendors: [{ id: 'v', roles: ['support'] }]
            """, Rules },

        // Atlas only: physical locations
        { "location-level", "buildings: [{ id: 'b', racks: [{ id: 'r', floors: [{ id: 'f' }] }] }]", Rules },
        { "location-on-logical", "sites: [{ id: 's' }]\nelements: [{ id: 'x', zone: 'app', kind: 'service', location: 's' }]", Rules },
    };

    [Theory]
    [MemberData(nameof(Cases))]
    public void Code_is_reported(string code, string extra, string fw)
    {
        var load = LandscapeLoader.LoadTexts([("base.yaml", PrototypeTests.Merge(PrototypeTests.Base, $"firewall: [{fw}]")), ("extra.yaml", extra)]);
        var a = Checker.Analyze(load, new AnalyzeOptions { Now = Support.AsOf });
        a.Findings.Select(f => f.Code).ShouldContain(code, string.Join("\n", a.Findings));
    }

    /// <summary>Every documented finding code is triggered by a test, and every code a test triggers is documented.</summary>
    [Fact]
    public void Findings_reference_matches_the_tested_codes()
    {
        var doc = File.ReadAllText(Path.Combine(Support.RepoRoot, "docs", "language", "findings.md"));
        var documented = System.Text.RegularExpressions.Regex.Matches(doc, @"^\| `([a-z-]+)` \|", System.Text.RegularExpressions.RegexOptions.Multiline)
            .Select(m => m.Groups[1].Value).ToHashSet(StringComparer.Ordinal);
        var dir = Path.Combine(Support.RepoRoot, "tests", "Tarol.Atlas.Analysis.Tests");
        var tests = File.ReadAllText(Path.Combine(dir, "PrototypeTests.cs")) + File.ReadAllText(Path.Combine(dir, "FindingCodeTests.cs"));
        documented.Where(c => !tests.Contains($"\"{c}\"", StringComparison.Ordinal)).ShouldBeEmpty("documented but never triggered");
        Cases.Select(c => c.Data.Item1).Where(c => !documented.Contains(c)).ShouldBeEmpty("triggered but not documented");
    }
}
