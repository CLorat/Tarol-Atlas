using System.Text.Json;
using System.Text.Json.Nodes;
using Tarol.Validations;

namespace Atlas.Tests;

/// <summary>
/// Events stored before D-14 still read: a scope set for a standard drops it, a policy or role linked to scopes gets no
/// requirements; before D-17 a requirement asks for no regime; before D-19 a business area drops its kind and serves no
/// domain yet; before D-20 a site drops its kind and is used as no category; before D-21 a process is internal with normal needs and a space drops its protection level; before D-24 a person named as approver, chair, attendee or team lead reads as none, an area drops its head, and the events of people, issues, team members and filled roles read as nothing (the generated upcasters,
/// checked on payloads as the version before stored them). Before D-42 a space type and a space are fixed, a space and a system stand for one unit, a system type and a system are relevant to ISO 27001, and a system need keeps its ratings; a version upcasts only from the one before (Tarol-Language 32). Before D-43 a technical system's vendor and a cloud host's provider were texts: they are kept as notes and no vendor is chosen yet; a device's and an application's vendor text reads as before.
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
    public void APolicyDraftedWithAPersonAsApproverHasNoApprover()
    {
        var payload = JsonNode.Parse("""{"owner":"0193f3c2-5a00-7000-8000-000000000001","approver":"0193f3c2-5a00-7000-8000-000000000002","title":"Information security policy","description":null,"document":null,"reviewDays":365,"requirements":["0193f3c2-5a00-7000-8000-000000000003"],"areas":[],"sites":[]}""")!.AsObject();
        new PolicyDraftedV3ToV4().Upcast(payload);
        var drafted = payload.Deserialize<Policy.Drafted>(Json)!;
        Assert.Single(drafted.Requirements);
        Assert.True(drafted.Approver.IsNone);
    }

    [Fact]
    public void APolicyChangedWithAPersonAsApproverHasNoApprover()
    {
        var payload = JsonNode.Parse("""{"approver":"0193f3c2-5a00-7000-8000-000000000002","title":"Information security policy","description":null,"document":null,"reviewDays":365,"requirements":[],"areas":[],"sites":[]}""")!.AsObject();
        new PolicyChangedV3ToV4().Upcast(payload);
        Assert.True(payload.Deserialize<Policy.Changed>(Json)!.Approver.IsNone);
    }

    [Fact]
    public void AnAreaEstablishedWithAHeadReadsWithoutIt()
    {
        var payload = JsonNode.Parse("""{"owner":"0193f3c2-5a00-7000-8000-000000000001","name":"Transport","domains":[],"head":"0193f3c2-5a00-7000-8000-000000000002","description":null}""")!.AsObject();
        new BusinessAreaEstablishedV2ToV3().Upcast(payload);
        Assert.Equal("Transport", payload.Deserialize<BusinessArea.Established>(Json)!.Name.Value);
    }

    [Fact]
    public void AnAreaChangedWithAHeadReadsWithoutIt()
    {
        var payload = JsonNode.Parse("""{"head":"0193f3c2-5a00-7000-8000-000000000002","description":"Sites, buildings and rooms."}""")!.AsObject();
        new BusinessAreaChangedV2ToV3().Upcast(payload);
        Assert.Equal("Sites, buildings and rooms.", payload.Deserialize<BusinessArea.Changed>(Json)!.Description.GetValueOrThrow().Value);
    }

    [Fact]
    public void ADomainDefinedBeforeSubdomainsIsTopLevel()
    {
        var payload = JsonNode.Parse("""{"name":"Transport","description":null}""")!.AsObject();
        new BusinessDomainDefinedV1ToV2().Upcast(payload);
        var defined = payload.Deserialize<BusinessDomain.Defined>(Json)!;
        Assert.Equal("Transport", defined.Name.Value);
        Assert.True(defined.Parent.IsNone);
    }

    [Fact]
    public void ASystemAddedWithAVendorTextKeepsItAsANote()
    {
        var payload = JsonNode.Parse("""{"name":"TMS","type":"0193f3c2-5a00-7000-8000-000000000001","vendor":"SAP","owner":"0193f3c2-5a00-7000-8000-000000000002","description":null,"parent":null,"units":null,"isoRelevant":true}""")!.AsObject();
        new TechnicalSystemAddedV3ToV4().Upcast(payload);
        var added = payload.Deserialize<TechnicalSystem.Added>(Json)!;
        Assert.Equal("TMS", added.Name.Value);
        Assert.True(added.Vendor.IsNone);
        Assert.Equal("SAP", added.VendorText.GetValueOrThrow().Value);
    }

    [Fact]
    public void ASystemChangedWithAVendorTextKeepsItAsANote()
    {
        var payload = JsonNode.Parse("""{"type":"0193f3c2-5a00-7000-8000-000000000001","vendor":"Carrier Transicold","description":null}""")!.AsObject();
        new TechnicalSystemChangedV1ToV2().Upcast(payload);
        var changed = payload.Deserialize<TechnicalSystem.Changed>(Json)!;
        Assert.True(changed.Vendor.IsNone);
        Assert.Equal("Carrier Transicold", changed.VendorText.GetValueOrThrow().Value);
    }

    [Fact]
    public void ACloudHostAddedOrMovedWithAProviderTextKeepsItAsANote()
    {
        var added = JsonNode.Parse("""{"name":"telematics-portal","kind":"Cloud","operatingSystem":null,"runsOn":null,"space":null,"provider":"AWS","region":"eu-central-1","owner":"0193f3c2-5a00-7000-8000-000000000002","description":null}""")!.AsObject();
        new HostAddedV1ToV2().Upcast(added);
        var host = added.Deserialize<Host.Added>(Json)!;
        Assert.True(host.Provider.IsNone);
        Assert.Equal("AWS", host.ProviderText.GetValueOrThrow().Value);

        var moved = JsonNode.Parse("""{"runsOn":null,"space":null,"provider":"Microsoft Azure","region":"West Europe"}""")!.AsObject();
        new HostMovedV1ToV2().Upcast(moved);
        var move = moved.Deserialize<Host.Moved>(Json)!;
        Assert.True(move.Provider.IsNone);
        Assert.Equal("Microsoft Azure", move.ProviderText.GetValueOrThrow().Value);
    }

    [Fact]
    public void ADeviceOrApplicationKeepsItsVendorText()
    {
        var device = JsonNode.Parse("""{"system":"0193f3c2-5a00-7000-8000-000000000001","name":"Scale 1","kind":"Scale","vendor":"Mettler Toledo","model":null,"space":null,"owner":"0193f3c2-5a00-7000-8000-000000000002","description":null}""")!.AsObject();
        new DeviceAddedV1ToV2().Upcast(device);
        Assert.Equal("Mettler Toledo", device.Deserialize<Device.Added>(Json)!.Vendor.GetValueOrThrow().Value);

        var application = JsonNode.Parse("""{"vendor":"SAP","release":"2025","description":null}""")!.AsObject();
        new ApplicationChangedV1ToV2().Upcast(application);
        Assert.Equal("SAP", application.Deserialize<Application.Changed>(Json)!.Vendor.GetValueOrThrow().Value);
    }

    [Fact]
    public void ASystemTypeDefinedBeforeD42IsIsoRelevant()
    {
        var payload = JsonNode.Parse("""{"name":"IT system","description":null}""")!.AsObject();
        new SystemTypeDefinedV1ToV2().Upcast(payload);
        Assert.True(payload.Deserialize<SystemType.Defined>(Json)!.IsoRelevant);
    }

    [Fact]
    public void ASpaceTypeDefinedBeforeD42IsFixed()
    {
        var payload = JsonNode.Parse("""{"name":"Hall","description":null}""")!.AsObject();
        new SpaceTypeDefinedV1ToV2().Upcast(payload);
        Assert.Equal(Mobility.Fixed, payload.Deserialize<SpaceType.Defined>(Json)!.Mobility);
    }

    [Fact]
    public void ATeamFormedWithAPersonAsLeadAndMembersHasNoLead()
    {
        var payload = JsonNode.Parse("""{"name":"Transport","description":null,"lead":"0193f3c2-5a00-7000-8000-000000000002","mail":null,"chat":null,"phone":null,"onCall":null,"onCallSchedule":null,"members":["0193f3c2-5a00-7000-8000-000000000002"]}""")!.AsObject();
        new TeamFormedV1ToV2().Upcast(payload);
        var formed = payload.Deserialize<Team.Formed>(Json)!;
        Assert.Equal("Transport", formed.Name.Value);
        Assert.True(formed.Lead.IsNone);
    }

    [Fact]
    public void ATeamChangedWithAPersonAsLeadHasNoLead()
    {
        var payload = JsonNode.Parse("""{"description":null,"lead":"0193f3c2-5a00-7000-8000-000000000002","mail":null,"chat":null,"phone":null,"onCall":null,"onCallSchedule":null}""")!.AsObject();
        new TeamChangedV1ToV2().Upcast(payload);
        Assert.True(payload.Deserialize<Team.Changed>(Json)!.Lead.IsNone);
    }

    [Fact]
    public void AReviewPlannedWithAPersonAsChairHasNoChair()
    {
        var payload = JsonNode.Parse("""{"title":"Management review 2026","plannedOn":"2026-11-20","chair":"0193f3c2-5a00-7000-8000-000000000002","regimes":[]}""")!.AsObject();
        new ManagementReviewPlannedV1ToV2().Upcast(payload);
        Assert.True(payload.Deserialize<ManagementReview.Planned>(Json)!.Chair.IsNone);
    }

    [Fact]
    public void AReviewHeldWithPeopleAttendingHasNoAttendingRoles()
    {
        var payload = JsonNode.Parse("""{"heldOn":"2026-11-20","attendees":["0193f3c2-5a00-7000-8000-000000000002"],"inputs":null,"decisions":null,"actions":null}""")!.AsObject();
        new ManagementReviewHeldV1ToV2().Upcast(payload);
        Assert.Empty(payload.Deserialize<ManagementReview.Held>(Json)!.Attendees);
    }

    [Fact]
    public void EventsOfPeopleIssuesMembersAndFilledRolesStillRead()
    {
        var added = JsonNode.Parse("""{"name":"Anna Berg","jobTitle":null,"mail":null,"phone":null,"login":null}""")!.AsObject();
        new PersonAddedV1ToV2().Upcast(added);
        Assert.NotNull(added.Deserialize<Person.Added>(Json));
        var raised = JsonNode.Parse("""{"owner":"0193f3c2-5a00-7000-8000-000000000001","title":"NIS2","kind":"External","description":null,"source":null,"areas":[],"sites":[],"reviewOn":null}""")!.AsObject();
        new IssueRaisedV1ToV2().Upcast(raised);
        Assert.NotNull(raised.Deserialize<Issue.Raised>(Json));
        var members = JsonNode.Parse("""{"members":["0193f3c2-5a00-7000-8000-000000000002"]}""")!.AsObject();
        new TeamMembersSetV1ToV2().Upcast(members);
        Assert.NotNull(members.Deserialize<Team.MembersSet>(Json));
        var filled = JsonNode.Parse("""{"person":"0193f3c2-5a00-7000-8000-000000000002","team":null,"deputy":null}""")!.AsObject();
        new ManagementRoleFilledV1ToV2().Upcast(filled);
        Assert.NotNull(filled.Deserialize<ManagementRole.Filled>(Json));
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
    public void ASystemNeedRecordedBeforeD42KeepsItsRatings()
    {
        var payload = JsonNode.Parse("""{"process":"0193f3c2-5a00-7000-8000-000000000001","technicalSystem":"0193f3c2-5a00-7000-8000-000000000002","importance":"Needed","confidentiality":"High","integrity":"Normal","availability":"VeryHigh","note":null}""")!.AsObject();
        new SystemNeedRecordedV2ToV3().Upcast(payload);
        var recorded = payload.Deserialize<SystemNeed.Recorded>(Json)!;
        Assert.Equal(ProtectionNeed.High, recorded.Confidentiality.GetValueOrThrow());
        Assert.Equal(ProtectionNeed.Normal, recorded.Integrity.GetValueOrThrow());
        Assert.Equal(ProtectionNeed.VeryHigh, recorded.Availability.GetValueOrThrow());
    }

    [Fact]
    public void ASystemNeedChangedBeforeD42KeepsItsRatings()
    {
        var payload = JsonNode.Parse("""{"importance":"Helpful","confidentiality":"Normal","integrity":"High","availability":"Normal","note":null}""")!.AsObject();
        new SystemNeedChangedV2ToV3().Upcast(payload);
        var changed = payload.Deserialize<SystemNeed.Changed>(Json)!;
        Assert.Equal(ProtectionNeed.High, changed.Integrity.GetValueOrThrow());
    }

    [Fact]
    public void ASpaceAddedBeforeD42IsFixedAndSingle()
    {
        var payload = JsonNode.Parse("""{"site":"0193f3c2-5a00-7000-8000-000000000001","parent":null,"type":"0193f3c2-5a00-7000-8000-000000000002","name":"HR offices","owner":"0193f3c2-5a00-7000-8000-000000000003","description":null}""")!.AsObject();
        new SpaceAddedV2ToV3().Upcast(payload);
        var added = payload.Deserialize<Space.Added>(Json)!;
        Assert.Equal("HR offices", added.Name.Value);
        Assert.Equal(Mobility.Fixed, added.Mobility);
        Assert.True(added.Units.IsNone);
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
