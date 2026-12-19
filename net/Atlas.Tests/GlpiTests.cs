using System.Net;
using System.Text.Json.Nodes;
using Atlas.Hosting.Glpi;

namespace Atlas.Tests;

/// <summary>
/// The GLPI that Atlas pushes to (D-44 … D-46), started by <see cref="GlpiFixture"/>, through Atlas's <see cref="GlpiClient"/>:
/// the newer API writes and reads, a wrong secret gets no token, the older API writes what the newer one can't (an operating
/// system entry, a contract's supplier, an item into an appliance) and the Atlas id, which finds its item and which only
/// Atlas's profile may write; GraphQL reads a ticket's items. Nothing in Atlas syncs yet; these prove the way the sync takes.
/// </summary>
[Trait("Category", "Integration")]
public sealed class GlpiTests(GlpiFixture glpi) : IClassFixture<GlpiFixture>
{
    private static CancellationToken Cancel => TestContext.Current.CancellationToken;

    [Fact]
    public async Task A_location_written_through_the_newer_API_reads_back()
    {
        var name = Unique("Atlas probe");
        var id = await glpi.Client.Create("Dropdowns/Location", new JsonObject { ["name"] = name, ["comment"] = "made by GlpiTests" }, Cancel);

        var location = await glpi.Client.Get($"Dropdowns/Location/{id}", Cancel);
        Assert.Equal(name, (string?)location["name"]);
        Assert.Equal("made by GlpiTests", (string?)location["comment"]);
    }

    [Fact]
    public async Task A_wrong_client_secret_gets_no_token()
    {
        var stranger = glpi.Connect(glpi.Options with { ClientSecret = "not-the-secret" });

        var refused = await Assert.ThrowsAsync<GlpiException>(() => stranger.Get("Dropdowns/Location", Cancel));
        Assert.Equal(HttpStatusCode.Unauthorized, refused.Status);
    }

    [Fact]
    public async Task An_operating_system_entry_written_through_the_older_API_names_a_computer_s_installation()
    {
        var name = Unique("Ubuntu");
        var os = await glpi.Client.AddItem("OperatingSystem", new JsonObject { ["name"] = name }, Cancel);
        var computer = await glpi.Client.Create("Assets/Computer", new JsonObject { ["name"] = Unique("host") }, Cancel);

        var installation = await glpi.Client.Create(
            $"Assets/Computer/{computer}/OSInstallation", new JsonObject { ["operatingsystem"] = new JsonObject { ["id"] = os } }, Cancel);

        var read = await glpi.Client.Get($"Assets/Computer/{computer}/OSInstallation/{installation}", Cancel);
        Assert.Equal(name, (string?)read["operatingsystem"]?["name"]);
    }

    [Fact]
    public async Task A_contract_s_supplier_is_written_through_the_older_API()
    {
        var supplier = await glpi.Client.Create("Management/Supplier", new JsonObject { ["name"] = Unique("Vendor") }, Cancel);
        var contract = await glpi.Client.Create("Management/Contract", new JsonObject { ["name"] = Unique("Contract") }, Cancel);

        await glpi.Client.AddItem("Contract_Supplier", new JsonObject { ["contracts_id"] = contract, ["suppliers_id"] = supplier }, Cancel);

        var suppliers = await glpi.Client.ListItems($"Contract/{contract}/Contract_Supplier", Cancel);
        Assert.Equal([supplier], suppliers.Select(row => (long)row!["suppliers_id"]!));
    }

    [Fact]
    public async Task An_item_put_into_an_appliance_through_the_older_API_reads_back_through_GraphQL()
    {
        var computer = await glpi.Client.Create("Assets/Computer", new JsonObject { ["name"] = Unique("db-host") }, Cancel);
        var database = await glpi.Client.Create("Management/DatabaseInstance",
            new JsonObject { ["name"] = Unique("db"), ["itemtype"] = "Computer", ["items_id"] = computer }, Cancel);
        var appliance = await glpi.Client.Create("Assets/Appliance", new JsonObject { ["name"] = Unique("System") }, Cancel);

        await glpi.Client.AddItem("Appliance_Item",
            new JsonObject { ["appliances_id"] = appliance, ["itemtype"] = "DatabaseInstance", ["items_id"] = database }, Cancel);

        var data = await glpi.Client.Query("{ Appliance_Item { itemtype items_id appliance { id } } }", Cancel);
        Assert.Contains(data["Appliance_Item"]!.AsArray(), row =>
            (string?)row!["itemtype"] == "DatabaseInstance" && (long?)row["items_id"] == database && (long?)row["appliance"]?["id"] == appliance);
    }

    [Fact]
    public async Task A_ticket_s_items_read_through_GraphQL()
    {
        var computer = await glpi.Client.Create("Assets/Computer", new JsonObject { ["name"] = Unique("scale-pc") }, Cancel);
        var ticket = await glpi.Client.Create("Assistance/Ticket", new JsonObject { ["name"] = Unique("Scale offline"), ["content"] = "probe" }, Cancel);
        await glpi.Client.AddItem("Item_Ticket", new JsonObject { ["tickets_id"] = ticket, ["itemtype"] = "Computer", ["items_id"] = computer }, Cancel);

        var data = await glpi.Client.Query("{ Ticket_Item { itemtype items_id ticket { id status { id } } } }", Cancel);

        var link = Assert.Single(data["Ticket_Item"]!.AsArray(), row => (long?)row!["ticket"]?["id"] == ticket);
        Assert.Equal("Computer", (string?)link!["itemtype"]);
        Assert.Equal(computer, (long?)link["items_id"]);
    }

    [Fact]
    public async Task The_Atlas_id_finds_its_item()
    {
        var computer = await glpi.Client.Create("Assets/Computer", new JsonObject { ["name"] = Unique("tms-app") }, Cancel);
        var atlasId = "atlas:" + Guid.NewGuid();

        await glpi.Client.UpdateItem("Computer", computer, new JsonObject { [GlpiClient.AtlasIdField] = atlasId }, Cancel);

        Assert.Equal([computer], await glpi.Client.FindByAtlasId("Computer", atlasId, Cancel));
        Assert.Empty(await glpi.Client.FindByAtlasId("Computer", "atlas:" + Guid.NewGuid(), Cancel));
        // the search is anchored: a prefix of the id finds nothing
        Assert.Empty(await glpi.Client.FindByAtlasId("Computer", atlasId[..^4], Cancel));
    }

    [Fact]
    public async Task Only_Atlas_s_profile_writes_the_Atlas_id()
    {
        var supplier = await glpi.Client.Create("Management/Supplier", new JsonObject { ["name"] = Unique("Vendor") }, Cancel);
        var atlasId = "atlas:" + Guid.NewGuid();
        await glpi.Client.UpdateItem("Supplier", supplier, new JsonObject { [GlpiClient.AtlasIdField] = atlasId }, Cancel);
        var admin = glpi.Connect(glpi.Options with { User = "glpi", Password = glpi.AdminPassword });

        // GLPI's Super-Admin may change the supplier, but the Atlas id stays as Atlas wrote it
        await admin.UpdateItem("Supplier", supplier, new JsonObject { [GlpiClient.AtlasIdField] = "atlas:changed-by-hand" }, Cancel);

        Assert.Equal([supplier], await glpi.Client.FindByAtlasId("Supplier", atlasId, Cancel));
        Assert.Empty(await glpi.Client.FindByAtlasId("Supplier", "atlas:changed-by-hand", Cancel));
    }

    /// <summary>
    /// D-94: the clean-up moves only the items whose Atlas id is stale to GLPI's trash, a dry run nothing; an item with a current
    /// Atlas id or none stays; a stale Location gets the Atlas id of its twin, a stale Group without one is left. What other
    /// tests wrote counts as current here, so only this test's items are stale.
    /// </summary>
    [Fact]
    public async Task The_clean_up_trashes_only_stale_items_and_re_keys_a_location_to_its_twin()
    {
        async Task<long> Add(string itemtype, string name, string? atlasId)
        {
            var input = new JsonObject { ["name"] = name };
            if (atlasId is not null)
                input[GlpiClient.AtlasIdField] = atlasId;
            return await glpi.Client.AddItem(itemtype, input, Cancel);
        }
        var run = Guid.NewGuid().ToString("N")[..8];
        var stale = await Add("Computer", Unique("old server"), $"atlas:Host:old-{run}");
        var staleSoftware = await Add(GlpiMappings.Software, Unique("old app"), $"atlas:Application:old-{run}");
        var staleProcess = await Add(GlpiMappings.Process, Unique("old process"), $"atlas:BusinessProcess:old-{run}");
        var current = await Add("Computer", Unique("server"), $"atlas:Host:new-{run}");
        var byHand = await Add("Computer", Unique("by hand"), null);
        var siteName = Unique("Hub");
        var staleSite = await Add("Location", siteName, $"atlas:Site:old-{run}");
        var staleGroup = await Add("Group", Unique("Old team"), $"atlas:Team:old-{run}");
        var others = new HashSet<string>(StringComparer.Ordinal);
        foreach (var type in GlpiCleanup.ItemTypes)
            foreach (var (_, atlasId) in await glpi.Client.ListAtlasIds(type, Cancel))
                if (!atlasId.Contains($"old-{run}", StringComparison.Ordinal))
                    others.Add(atlasId["atlas:".Length..]);
        var keys = new HashSet<string>(others, StringComparer.Ordinal) { $"Site:new-{run}" };
        GlpiItem[] items = [new($"Site:new-{run}", siteName, Tarol.Options.Option.None, Tarol.Options.Option.None, GlpiMappings.Location,
            "Dropdowns/Location", new JsonObject { ["name"] = siteName }, [])];
        var cleanup = new GlpiCleanup(glpi.Client);

        var planned = await cleanup.Run(keys, items, dryRun: true, Cancel);

        Assert.Equal(
            [(staleSite, GlpiCleanupAction.Rekey, $"Site:new-{run}"), (staleGroup, GlpiCleanupAction.Leave, (string?)null),
                (stale, GlpiCleanupAction.Trash, null), (staleSoftware, GlpiCleanupAction.Trash, null), (staleProcess, GlpiCleanupAction.Trash, null)],
            planned.Steps.Select(s => (s.Item.Id, s.Action, s.Key)));
        Assert.False(GlpiClient.InTrash(await glpi.Client.GetItem("Computer", stale, Cancel)));
        Assert.Equal([staleSite], await glpi.Client.FindByAtlasId("Location", $"atlas:Site:old-{run}", Cancel));

        var done = await cleanup.Run(keys, items, dryRun: false, Cancel);

        Assert.All(done.Steps, s => Assert.Null(s.Failure));
        Assert.True(GlpiClient.InTrash(await glpi.Client.GetItem("Computer", stale, Cancel)));
        Assert.True(GlpiClient.InTrash(await glpi.Client.GetItem(GlpiMappings.Software, staleSoftware, Cancel)));
        Assert.True(GlpiClient.InTrash(await glpi.Client.GetItem(GlpiMappings.Process, staleProcess, Cancel)));
        Assert.False(GlpiClient.InTrash(await glpi.Client.GetItem("Computer", current, Cancel)));
        Assert.False(GlpiClient.InTrash(await glpi.Client.GetItem("Computer", byHand, Cancel)));
        Assert.Equal([staleSite], await glpi.Client.FindByAtlasId("Location", $"atlas:Site:new-{run}", Cancel));
        Assert.Equal([staleGroup], await glpi.Client.FindByAtlasId("Group", $"atlas:Team:old-{run}", Cancel));
        // what is in the trash is no longer found: a second run has nothing left of this test's but the group
        var again = await cleanup.Run(keys, items, dryRun: true, Cancel);
        Assert.Equal([(staleGroup, GlpiCleanupAction.Leave)], again.Steps.Select(s => (s.Item.Id, s.Action)));
    }

    /// <summary>
    /// D-94: an item of every type the sync writes and GLPI has a trash for goes to the trash and stays there, restorable: a
    /// DELETE would have purged the PDU (GLPI 12.0.3 purges a non-dynamic item of a type with is_dynamic on a delete).
    /// </summary>
    [Theory]
    [InlineData("Computer"), InlineData("Cluster"), InlineData("Peripheral"), InlineData("NetworkEquipment"), InlineData("PDU"), InlineData("Rack")]
    [InlineData("Appliance"), InlineData("Supplier"), InlineData("Contract"), InlineData("Software"), InlineData("DatabaseInstance")]
    [InlineData(GlpiMappings.EquipmentAsset), InlineData(GlpiMappings.Process), InlineData(GlpiMappings.InterfaceAsset), InlineData(GlpiMappings.AccountAsset)]
    [InlineData(GlpiMappings.Cable)]
    public async Task An_item_goes_to_the_trash_and_stays_there(string itemtype)
    {
        var id = await glpi.Client.AddItem(itemtype, new JsonObject { ["name"] = Unique("Trashed") }, Cancel);

        await glpi.Client.TrashItem(itemtype, id, Cancel);

        Assert.True(GlpiClient.InTrash(await glpi.Client.GetItem(itemtype, id, Cancel)));
    }

    /// <summary>D-97: a network port goes to the trash too; it is added on an item, here a computer.</summary>
    [Fact]
    public async Task A_network_port_goes_to_the_trash_and_stays_there()
    {
        var computer = await glpi.Client.AddItem("Computer", new JsonObject { ["name"] = Unique("With a port") }, Cancel);
        var port = await glpi.Client.AddItem(GlpiMappings.NetworkPort, new JsonObject
        {
            ["name"] = "eth0", ["itemtype"] = "Computer", ["items_id"] = computer, ["instantiation_type"] = "NetworkPortEthernet",
        }, Cancel);

        await glpi.Client.TrashItem(GlpiMappings.NetworkPort, port, Cancel);

        Assert.True(GlpiClient.InTrash(await glpi.Client.GetItem(GlpiMappings.NetworkPort, port, Cancel)));
    }

    /// <summary>D-97: provision.php gives the network's four types the Atlas id, so the sync and the clean-up find them by it.</summary>
    [Theory]
    [InlineData(GlpiMappings.Vlan), InlineData(GlpiMappings.IpNetwork), InlineData(GlpiMappings.Cable), InlineData(GlpiMappings.NetworkPort)]
    public async Task The_network_s_types_carry_the_Atlas_id(string itemtype) =>
        Assert.Empty(await glpi.Client.FindByAtlasId(itemtype, $"atlas:None:{Guid.NewGuid()}", Cancel));

    [Fact]
    public async Task An_item_without_a_trash_is_never_deleted()
    {
        var location = await glpi.Client.AddItem("Location", new JsonObject { ["name"] = Unique("Kept") }, Cancel);

        await Assert.ThrowsAsync<GlpiException>(() => glpi.Client.TrashItem("Location", location, Cancel));

        Assert.Equal(location, (long)(await glpi.Client.GetItem("Location", location, Cancel))["id"]!);
    }

    private static string Unique(string name) => $"{name} {Guid.NewGuid().ToString("N")[..8]}";
}
