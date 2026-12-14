using System.Text.Json;
using System.Text.Json.Nodes;
using Tarol.Validations;

namespace Atlas.Tests;

/// <summary>
/// Events stored before D-14 still read: a scope set for a standard drops it, a policy or role linked to scopes gets no
/// requirements; before D-17 a requirement asks for no regime; before D-19 a business area drops its kind and serves no
/// domain yet, a policy touches no area or site; before D-20 a site drops its kind and is used as no category; before D-21 a process is internal with normal needs and a space drops its protection level (the generated upcasters,
/// checked on payloads as the version before stored them).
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
    public void APolicyDraftedBeforeAreasTouchesNone()
    {
        var payload = JsonNode.Parse("""{"owner":"0193f3c2-5a00-7000-8000-000000000001","approver":"0193f3c2-5a00-7000-8000-000000000002","title":"Information security policy","description":null,"document":null,"reviewDays":365,"requirements":["0193f3c2-5a00-7000-8000-000000000003"]}""")!.AsObject();
        new PolicyDraftedV2ToV3().Upcast(payload);
        var drafted = payload.Deserialize<Policy.Drafted>(Json)!;
        Assert.Single(drafted.Requirements);
        Assert.Empty(drafted.Areas);
        Assert.Empty(drafted.Sites);
    }

    [Fact]
    public void APolicyChangedBeforeAreasTouchesNone()
    {
        var payload = JsonNode.Parse("""{"approver":"0193f3c2-5a00-7000-8000-000000000002","title":"Information security policy","description":null,"document":null,"reviewDays":365,"requirements":[]}""")!.AsObject();
        new PolicyChangedV2ToV3().Upcast(payload);
        var changed = payload.Deserialize<Policy.Changed>(Json)!;
        Assert.Empty(changed.Areas);
        Assert.Empty(changed.Sites);
    }

    [Fact]
    public void AnAreaEstablishedWithAKindReadsWithoutItAndServesNoDomain()
    {
        var payload = JsonNode.Parse("""{"owner":"0193f3c2-5a00-7000-8000-000000000001","name":"Transport","kind":"Core","head":null,"description":null}""")!.AsObject();
        new BusinessAreaEstablishedV1ToV2().Upcast(payload);
        var established = payload.Deserialize<BusinessArea.Established>(Json)!;
        Assert.Equal("Transport", established.Name.Value);
        Assert.Empty(established.Domains);
    }

    [Fact]
    public void AnAreaChangedWithAKindReadsWithoutIt()
    {
        var payload = JsonNode.Parse("""{"kind":"Supporting","head":null,"description":"Sites, buildings and rooms."}""")!.AsObject();
        new BusinessAreaChangedV1ToV2().Upcast(payload);
        var changed = payload.Deserialize<BusinessArea.Changed>(Json)!;
        Assert.Equal("Sites, buildings and rooms.", changed.Description.GetValueOrThrow().Value);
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
    public void AProcessDefinedWithProtectionNeedsReadsWithoutThem()
    {
        var payload = JsonNode.Parse("""{"area":"0193f3c2-5a00-7000-8000-000000000001","owner":"0193f3c2-5a00-7000-8000-000000000002","name":"Line haul","kind":"ValueCreating","domains":["0193f3c2-5a00-7000-8000-000000000003"],"description":null,"inputs":null,"outputs":null,"boundary":null,"sites":[],"regimes":[],"protection":"Restricted","confidentiality":"High","integrity":"High","availability":"VeryHigh"}""")!.AsObject();
        new BusinessProcessDefinedV4ToV5().Upcast(payload);
        var defined = payload.Deserialize<BusinessProcess.Defined>(Json)!;
        Assert.Equal("Line haul", defined.Name.Value);
        Assert.Single(defined.Domains);
    }

    [Fact]
    public void AProcessProtectionSetReadsAndSetsNothing()
    {
        var payload = JsonNode.Parse("""{"protection":"Restricted","confidentiality":"High","integrity":"High","availability":"Normal"}""")!.AsObject();
        new BusinessProcessProtectionSetV1ToV2().Upcast(payload);
        Assert.NotNull(payload.Deserialize<BusinessProcess.ProtectionSet>(Json));
    }

    [Fact]
    public void ASpaceNeedRecordedBeforeLevelsRequiresInternal()
    {
        var payload = JsonNode.Parse("""{"process":"0193f3c2-5a00-7000-8000-000000000001","space":"0193f3c2-5a00-7000-8000-000000000002","importance":"Needed","note":null}""")!.AsObject();
        new NeedRecordedV1ToV2().Upcast(payload);
        Assert.Equal(ProtectionLevel.Internal, payload.Deserialize<Need.Recorded>(Json)!.Protection);
    }

    [Fact]
    public void ASpaceNeedChangedBeforeLevelsRequiresInternal()
    {
        var payload = JsonNode.Parse("""{"importance":"Helpful","note":null}""")!.AsObject();
        new NeedChangedV1ToV2().Upcast(payload);
        Assert.Equal(ProtectionLevel.Internal, payload.Deserialize<Need.Changed>(Json)!.Protection);
    }

    [Fact]
    public void ASystemNeedRecordedBeforeRatingsRequiresNormal()
    {
        var payload = JsonNode.Parse("""{"process":"0193f3c2-5a00-7000-8000-000000000001","technicalSystem":"0193f3c2-5a00-7000-8000-000000000002","importance":"Needed","note":null}""")!.AsObject();
        new SystemNeedRecordedV1ToV2().Upcast(payload);
        var recorded = payload.Deserialize<SystemNeed.Recorded>(Json)!;
        Assert.Equal(ProtectionNeed.Normal, recorded.Confidentiality);
        Assert.Equal(ProtectionNeed.Normal, recorded.Integrity);
        Assert.Equal(ProtectionNeed.Normal, recorded.Availability);
    }

    [Fact]
    public void ASystemNeedChangedBeforeRatingsRequiresNormal()
    {
        var payload = JsonNode.Parse("""{"importance":"Helpful","note":null}""")!.AsObject();
        new SystemNeedChangedV1ToV2().Upcast(payload);
        var changed = payload.Deserialize<SystemNeed.Changed>(Json)!;
        Assert.Equal(ProtectionNeed.Normal, changed.Confidentiality);
        Assert.Equal(ProtectionNeed.Normal, changed.Availability);
    }

    [Fact]
    public void ASpaceAddedWithAProtectionLevelReadsWithoutIt()
    {
        var payload = JsonNode.Parse("""{"site":"0193f3c2-5a00-7000-8000-000000000001","parent":null,"type":"0193f3c2-5a00-7000-8000-000000000002","name":"HR offices","protection":"Restricted","owner":"0193f3c2-5a00-7000-8000-000000000003","description":null}""")!.AsObject();
        new SpaceAddedV1ToV2().Upcast(payload);
        var added = payload.Deserialize<Space.Added>(Json)!;
        Assert.Equal("HR offices", added.Name.Value);
    }

    [Fact]
    public void ASpaceChangedWithAProtectionLevelReadsWithoutIt()
    {
        var payload = JsonNode.Parse("""{"type":"0193f3c2-5a00-7000-8000-000000000002","protection":"HighSecurity","description":"Racks and the core switch."}""")!.AsObject();
        new SpaceChangedV1ToV2().Upcast(payload);
        var changed = payload.Deserialize<Space.Changed>(Json)!;
        Assert.Equal("Racks and the core switch.", changed.Description.GetValueOrThrow().Value);
    }

    [Fact]
    public void ARequirementRecordedBeforeAssetsAppliesToNone()
    {
        var payload = JsonNode.Parse("""{"party":"0193f3c2-5a00-7000-8000-000000000001","owner":"0193f3c2-5a00-7000-8000-000000000002","title":"Run a certified quality management system","description":null,"source":"Standard","reference":"ISO 9001:2015","addressed":true,"regime":null,"areas":[],"sites":["0193f3c2-5a00-7000-8000-000000000003"]}""")!.AsObject();
        new RequirementRecordedV2ToV3().Upcast(payload);
        var recorded = payload.Deserialize<Requirement.Recorded>(Json)!;
        Assert.Single(recorded.Sites);
        Assert.Empty(recorded.Spaces);
        Assert.Empty(recorded.SpaceTypes);
        Assert.Empty(recorded.Systems);
        Assert.Empty(recorded.SystemTypes);
    }

    [Fact]
    public void ARequirementChangedBeforeAssetsAppliesToNone()
    {
        var payload = JsonNode.Parse("""{"title":"Run a certified quality management system","description":null,"source":"Standard","reference":null,"addressed":true,"regime":null,"areas":[],"sites":[]}""")!.AsObject();
        new RequirementChangedV2ToV3().Upcast(payload);
        var changed = payload.Deserialize<Requirement.Changed>(Json)!;
        Assert.Empty(changed.Spaces);
        Assert.Empty(changed.SpaceTypes);
        Assert.Empty(changed.Systems);
        Assert.Empty(changed.SystemTypes);
    }

    [Fact]
    public void ASiteOpenedWithAKindIsUsedAsNoCategory()
    {
        var payload = JsonNode.Parse("""{"owner":"0193f3c2-5a00-7000-8000-000000000001","name":"HAM","kind":"Depot","address":null,"description":null}""")!.AsObject();
        new SiteOpenedV1ToV2().Upcast(payload);
        var opened = payload.Deserialize<Site.Opened>(Json)!;
        Assert.Equal("HAM", opened.Name.Value);
        Assert.Empty(opened.Categories);
    }

    [Fact]
    public void ASiteChangedWithAKindReadsWithoutIt()
    {
        var payload = JsonNode.Parse("""{"kind":"Office","address":"Beispielkai 1, 20457 Hamburg","description":null}""")!.AsObject();
        new SiteChangedV1ToV2().Upcast(payload);
        var changed = payload.Deserialize<Site.Changed>(Json)!;
        Assert.Equal("Beispielkai 1, 20457 Hamburg", changed.Address.GetValueOrThrow().Value);
    }
}
