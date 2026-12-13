using System.Text.Json;
using Landscape;
using Tarol.Options;
using Tarol.StronglyTypedId;
using Tarol.Validations;

namespace Landscape.Tests;

/// <summary>
/// Events are stored with the same options they are read with: a value object as its bare value, and back. The context used
/// to keep System.Text.Json's fast path, which wrote <c>{"value":"x"}</c> past the value-object resolver; the seed then
/// failed to load <see cref="Link.LinkAdded" /> (Tarol-Language D-31).
/// </summary>
public sealed class EventJsonTests
{
    private static readonly JsonSerializerOptions Options = ValueObjectJson.Options(LandscapeJson.Default);

    [Fact]
    public void A_value_object_is_stored_as_its_value_and_read_back()
    {
        var changed = new SoftwareSystem.Renamed(SystemName.Create("Shop").GetValueOrThrow());

        var json = JsonSerializer.Serialize(changed, Options);

        Assert.Equal("""{"name":"Shop"}""", json);
        Assert.Equal(changed, JsonSerializer.Deserialize<SoftwareSystem.Renamed>(json, Options));
    }

    [Fact]
    public void An_optional_value_object_or_reference_is_stored_as_its_value_or_null_and_read_back()
    {
        var component = (Id<Component>)Guid.Parse("0193c1a0-0000-7000-8000-000000000002");
        var offered = new Interface.InterfaceAdded(component.Value, component, Option.None, InterfaceName.Create("https").GetValueOrThrow(),
            Protocol.Create("HTTPS").GetValueOrThrow(), Port.Create(443).GetValueOrThrow(), Transport.Tcp, Option.None, Exposure.Internet);
        var added = new Link.LinkAdded(component.Value, Option.None, Option.None, component, Option.None, Option.None, Option.None,
            (Id<Account>)Guid.Parse("0193c1a0-0000-7000-8000-000000000001"));

        var offeredJson = JsonSerializer.Serialize(offered, Options);
        var addedJson = JsonSerializer.Serialize(added, Options);

        Assert.Equal("""{"offeredBy":"0193c1a0-0000-7000-8000-000000000002","component":"0193c1a0-0000-7000-8000-000000000002","device":null,"name":"https","protocol":"HTTPS","port":443,"transport":"Tcp","description":null,"exposure":"Internet"}""", offeredJson);
        Assert.Equal(offered, JsonSerializer.Deserialize<Interface.InterfaceAdded>(offeredJson, Options));
        Assert.Equal("""{"target":"0193c1a0-0000-7000-8000-000000000002","sourceComponent":null,"sourceDevice":null,"targetComponent":"0193c1a0-0000-7000-8000-000000000002","targetDevice":null,"purpose":null,"authentication":null,"account":"0193c1a0-0000-7000-8000-000000000001"}""", addedJson);
        Assert.Equal(added, JsonSerializer.Deserialize<Link.LinkAdded>(addedJson, Options));
    }

    [Fact]
    public void An_interface_stored_before_its_exposure_reads_back_with_none()
    {
        // stored before D-27: no exposure; an optional field added to a stored event needs no upcast (internal only)
        const string stored = """{"component":"0193c1a0-0000-7000-8000-000000000002","name":"https","protocol":"HTTPS","port":443,"transport":"Tcp","description":null}""";

        var offered = JsonSerializer.Deserialize<Interface.InterfaceAdded>(stored, Options);

        Assert.NotNull(offered);
        Assert.True(offered.Exposure.IsNone);
    }

    [Fact]
    public void An_account_stored_with_an_owner_text_reads_back_with_no_team()
    {
        // stored before D-43 as version 2: the owner was text; version 3 names a team, which a text can't be
        var payload = System.Text.Json.Nodes.JsonNode.Parse("""{"name":"svc-shop-api","kind":"Service","system":null,"identityProvider":null,"owner":"E-Commerce","description":null}""")!.AsObject();
        var upcaster = new AccountCreatedV2ToV3();

        upcaster.Upcast(payload);
        var created = payload.Deserialize<Account.Created>(Options);

        Assert.Equal(2, upcaster.From.Version);
        Assert.NotNull(created);
        Assert.Equal("svc-shop-api", created.Name.Value);
        Assert.True(created.Team.IsNone);
    }

    [Fact]
    public void A_client_network_stored_with_an_owner_text_reads_back_with_no_team()
    {
        var payload = System.Text.Json.Nodes.JsonNode.Parse("""{"trust":"Internal","pool":[],"mfa":true,"identityProvider":null,"provider":null,"clients":null,"owner":"Sales IT","description":null}""")!.AsObject();

        new ClientNetworkChangedV2ToV3().Upcast(payload);
        var changed = payload.Deserialize<ClientNetwork.Changed>(Options);

        Assert.NotNull(changed);
        Assert.True(changed.Mfa);
        Assert.True(changed.Team.IsNone);
    }

    [Fact]
    public void A_system_planned_with_an_owner_text_reads_back_with_no_team_and_its_environment()
    {
        // stored before D-43 as version 2 of Planned: an owner text and the environment (D-34)
        var stored = System.Text.Json.Nodes.JsonNode.Parse("""{"name":"CRM","owner":"Sales IT","description":null,"confidentiality":"High","integrity":"High","availability":"Normal","environment":"QaTest"}""")!.AsObject();
        var upcaster = new SoftwareSystemPlannedV2ToV3();

        upcaster.Upcast(stored);
        var planned = stored.Deserialize<SoftwareSystem.Planned>(Options);

        Assert.Equal(2, upcaster.From.Version);
        Assert.NotNull(planned);
        Assert.True(planned.Team.IsNone);
        Assert.Equal(EnvironmentKind.QaTest, planned.Environment);
    }

    [Fact]
    public void An_interface_stored_before_devices_keeps_its_component_as_what_offers_it()
    {
        // stored before D-63 as version 1: offered by a component; the upcast renames it, the typed reference reads as none
        // (an upcast copies no field, upstream suggestion Tarol-Language 17)
        var stored = System.Text.Json.Nodes.JsonNode.Parse("""{"component":"0193c1a0-0000-7000-8000-000000000002","name":"https","protocol":"HTTPS","port":443,"transport":"Tcp","description":null,"exposure":null}""")!.AsObject();

        new InterfaceInterfaceAddedV1ToV2().Upcast(stored);
        var offered = stored.Deserialize<Interface.InterfaceAdded>(Options);

        Assert.NotNull(offered);
        Assert.Equal(Guid.Parse("0193c1a0-0000-7000-8000-000000000002"), offered.OfferedBy);
        Assert.True(offered.Device.IsNone);
        Assert.True(offered.Component.IsNone);
    }

    [Fact]
    public void A_link_stored_before_devices_keeps_its_ends_ids()
    {
        // stored before D-63 as version 1: source and target were components; their ids stay under the same names
        var started = System.Text.Json.Nodes.JsonNode.Parse("""{"source":"0193c1a0-0000-7000-8000-000000000003","interface":"0193c1a0-0000-7000-8000-000000000004","kind":"Calls"}""")!.AsObject();
        var added = System.Text.Json.Nodes.JsonNode.Parse("""{"target":"0193c1a0-0000-7000-8000-000000000002","purpose":null,"authentication":null,"account":null}""")!.AsObject();

        new LinkStartedV1ToV2().Upcast(started);
        new LinkLinkAddedV1ToV2().Upcast(added);
        var begun = started.Deserialize<Link.Started>(Options);
        var linked = added.Deserialize<Link.LinkAdded>(Options);

        Assert.NotNull(begun);
        Assert.Equal(Guid.Parse("0193c1a0-0000-7000-8000-000000000003"), begun.Source);
        Assert.NotNull(linked);
        Assert.Equal(Guid.Parse("0193c1a0-0000-7000-8000-000000000002"), linked.Target);
        Assert.True(linked.TargetDevice.IsNone);
    }
}
