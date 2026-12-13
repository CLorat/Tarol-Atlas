using System.Text.Json;
using System.Text.Json.Nodes;
using Tarol.Validations;

namespace Atlas.Tests;

/// <summary>
/// Events stored before D-14 still read: a scope set for a standard drops it, a policy or role linked to scopes gets no
/// requirements (the generated upcasters, checked on payloads as version 1 stored them).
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
}
