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
        var changed = new SoftwareSystem.OwnerChanged(Owner.Create("Team Shop").GetValueOrThrow());

        var json = JsonSerializer.Serialize(changed, Options);

        Assert.Equal("""{"owner":"Team Shop"}""", json);
        Assert.Equal(changed, JsonSerializer.Deserialize<SoftwareSystem.OwnerChanged>(json, Options));
    }

    [Fact]
    public void An_optional_value_object_or_reference_is_stored_as_its_value_or_null_and_read_back()
    {
        var added = new Link.LinkAdded(Option.None, Protocol.Create("HTTPS").GetValueOrThrow(), Port.Create(443).GetValueOrThrow(),
            Transport.Tcp, Option.None, (Id<Account>)Guid.Parse("0193c1a0-0000-7000-8000-000000000001"));

        var json = JsonSerializer.Serialize(added, Options);

        Assert.Equal("""{"purpose":null,"protocol":"HTTPS","port":443,"transport":"Tcp","authentication":null,"account":"0193c1a0-0000-7000-8000-000000000001"}""", json);
        Assert.Equal(added, JsonSerializer.Deserialize<Link.LinkAdded>(json, Options));
    }
}
