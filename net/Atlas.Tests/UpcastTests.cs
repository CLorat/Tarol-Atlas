using System.Text.Json;
using System.Text.Json.Nodes;
using Tarol.Validations;

namespace Atlas.Tests;

/// <summary>
/// Events stored before D-14 still read: a scope set for a standard drops it, a policy or role linked to scopes gets no
/// requirements; before D-17 a process falls under no regime and a requirement asks for none (the generated upcasters,
/// checked on payloads as version 1 stored them).
/// </summary>
public sealed class UpcastTests
{
    private static readonly JsonSerializerOptions Json = ValueObjectJson.Options(AtlasJson.Default);

    [Fact]
    public void AScopeSetForAStandardReadsWithoutIt()
    {
        var payload = JsonNode.Parse("""{"owner":"0193f3c2-5a00-7000-8000-000000000001","name":"ISMS Nordwind","standard":"Iso27001","statement":null}""")!.AsObject();
        new ScopeSetV1ToV2().Upcast(payload);
        var set = payload.Deserialize<Scope.Set>(Json)!;
        Assert.Equal("ISMS Nordwind", set.Name.Value);
    }

    [Fact]
    public void APolicyLinkedToScopesReadsWithNoRequirements()
    {
        var payload = JsonNode.Parse("""{"owner":"0193f3c2-5a00-7000-8000-000000000001","approver":"0193f3c2-5a00-7000-8000-000000000002","title":"Information security policy","description":null,"document":null,"reviewDays":365,"scopes":["0193f3c2-5a00-7000-8000-000000000003"]}""")!.AsObject();
        new PolicyDraftedV1ToV2().Upcast(payload);
        var drafted = payload.Deserialize<Policy.Drafted>(Json)!;
        Assert.Empty(drafted.Requirements);
    }

    [Fact]
    public void ARoleLinkedToScopesReadsWithNoRequirements()
    {
        var payload = JsonNode.Parse("""{"name":"Information security officer","responsibilities":"Runs the ISMS.","authorities":null,"scopes":[]}""")!.AsObject();
        new ManagementRoleEstablishedV1ToV2().Upcast(payload);
        var established = payload.Deserialize<ManagementRole.Established>(Json)!;
        Assert.Empty(established.Requirements);
    }

    [Fact]
    public void AProcessDefinedBeforeRegimesFallsUnderNone()
    {
        var payload = JsonNode.Parse("""{"area":"0193f3c2-5a00-7000-8000-000000000001","owner":"0193f3c2-5a00-7000-8000-000000000002","name":"Line haul","description":null,"inputs":null,"outputs":null,"boundary":null,"sites":[]}""")!.AsObject();
        new BusinessProcessDefinedV1ToV2().Upcast(payload);
        var defined = payload.Deserialize<BusinessProcess.Defined>(Json)!;
        Assert.Equal("Line haul", defined.Name.Value);
        Assert.Empty(defined.Regimes);
    }

    [Fact]
    public void ARequirementRecordedBeforeRegimesAsksForNone()
    {
        var payload = JsonNode.Parse("""{"party":"0193f3c2-5a00-7000-8000-000000000001","owner":"0193f3c2-5a00-7000-8000-000000000002","title":"Run a certified quality management system","description":null,"source":"Standard","reference":"ISO 9001:2015","addressed":true,"areas":[],"sites":[]}""")!.AsObject();
        new RequirementRecordedV1ToV2().Upcast(payload);
        var recorded = payload.Deserialize<Requirement.Recorded>(Json)!;
        Assert.True(recorded.Regime.IsNone);
    }

    [Fact]
    public void ARequirementChangedBeforeRegimesAsksForNone()
    {
        var payload = JsonNode.Parse("""{"title":"Run a certified quality management system","description":null,"source":"Standard","reference":null,"addressed":true,"areas":[],"sites":[]}""")!.AsObject();
        new RequirementChangedV1ToV2().Upcast(payload);
        var changed = payload.Deserialize<Requirement.Changed>(Json)!;
        Assert.True(changed.Regime.IsNone);
    }
}
