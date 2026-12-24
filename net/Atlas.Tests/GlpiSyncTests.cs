using System.Net;
using System.Text;
using System.Text.Json.Nodes;
using Atlas.Hosting;
using Atlas.Hosting.Glpi;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Tarol.Changes;
using Tarol.Kernel;
using Tarol.Options;
using Tarol.Persistence;
using Tarol.Primitives;
using Tarol.Queries;
using Tarol.Results;
using Tarol.Security;
using Tarol.StronglyTypedId;
using Tarol.Validations;

namespace Atlas.Tests;

/// <summary>
/// The sync of sites and spaces to GLPI Locations (D-47) against a real GLPI (<see cref="GlpiFixture"/>) and Atlas's real
/// change pipeline on an in-memory store: the tree is written, a dry run writes nothing and records the differences, a
/// second run records nothing new, a change made by hand in GLPI is reported and overwritten, a rename keeps the GLPI item,
/// and an ended site stays in GLPI with "Ended in Atlas.". Every run uses its own sites, so the tests share one GLPI.
/// </summary>
[Trait("Category", "Integration")]
public sealed class GlpiSyncTests(GlpiFixture glpi) : IClassFixture<GlpiFixture>
{
    private static CancellationToken Cancel => TestContext.Current.CancellationToken;

    [Fact]
    public async Task A_site_and_its_spaces_become_locations_in_their_tree()
    {
        var atlas = await Organisation.Start();
        var site = await atlas.Site("Hamburg Hub", "Am Hafen 1");
        var store = await atlas.Space(site, "Cold store");
        var bay = await atlas.SubSpace(store, "Bay 3");

        var counts = await atlas.Sync(glpi, dryRun: false);

        Assert.Equal(new GlpiSyncCounts(3 + 1, 0, 0), counts); // and the organisation's team
        var location = await Location(site);
        Assert.Equal(atlas.Name(site), (string?)location["name"]);
        Assert.Equal("Am Hafen 1", (string?)location["address"]);
        var bayLocation = await Location(bay);
        Assert.Equal($"{atlas.Name(site)} > {atlas.Name(store)} > {atlas.Name(bay)}", (string?)bayLocation["completename"]);
        Assert.All(await atlas.Links(), link => Assert.Equal(GlpiStatus.InSync, link.Status));
        Assert.Equal((int)(long)location["id"]!, (await atlas.Link(site)).GlpiId);
        // the code stays free for GLPI's own use: it shows in every location dropdown (D-48)
        Assert.True(string.IsNullOrEmpty((string?)location["code"]));
    }

    [Fact]
    public async Task A_dry_run_writes_nothing_and_records_the_differences()
    {
        var atlas = await Organisation.Start();
        var site = await atlas.Site("Bremen Depot");
        var yard = await atlas.Space(site, "Yard");

        var counts = await atlas.Sync(glpi, dryRun: true);

        Assert.Equal(new GlpiSyncCounts(0, 2 + 1, 0), counts); // and the organisation's team
        Assert.Empty(await Locations(site));
        Assert.Equal(GlpiStatus.Differs, (await atlas.Link(site)).Status);
        Assert.Equal("Not in GLPI yet.", (await atlas.Link(site)).Note);
        Assert.Equal("Its parent is not in GLPI yet.", (await atlas.Link(yard)).Note);
    }

    [Fact]
    public async Task A_second_run_records_nothing_new()
    {
        var atlas = await Organisation.Start();
        var site = await atlas.Site("Kiel Office");
        await atlas.Sync(glpi, dryRun: false);
        var events = atlas.Events;

        var counts = await atlas.Sync(glpi, dryRun: false);

        Assert.Equal(new GlpiSyncCounts(1 + 1, 0, 0), counts); // and the organisation's team
        Assert.Equal(events, atlas.Events);
        await Location(site);
    }

    [Fact]
    public async Task A_change_by_hand_in_GLPI_is_reported_by_a_dry_run_and_overwritten_by_a_run()
    {
        var atlas = await Organisation.Start();
        var site = await atlas.Site("Lübeck Hub");
        await atlas.Sync(glpi, dryRun: false);
        var id = (long)(await Locations(site))[0]!["id"]!;
        await glpi.Client.Update($"Dropdowns/Location/{id}", new JsonObject { ["name"] = "Renamed by hand" }, Cancel);

        await atlas.Sync(glpi, dryRun: true);
        var link = await atlas.Link(site);
        Assert.Equal(GlpiStatus.Differs, link.Status);
        Assert.Contains($"name 'Renamed by hand' instead of '{atlas.Name(site)}'", link.Note, StringComparison.Ordinal);

        await atlas.Sync(glpi, dryRun: false);
        Assert.Equal(atlas.Name(site), (string?)(await glpi.Client.Get($"Dropdowns/Location/{id}", Cancel))["name"]);
        Assert.Equal(GlpiStatus.InSync, (await atlas.Link(site)).Status);
    }

    [Fact]
    public async Task A_renamed_site_keeps_its_GLPI_location()
    {
        var atlas = await Organisation.Start();
        var site = await atlas.Site("Rostock Port");
        await atlas.Sync(glpi, dryRun: false);
        var id = (await atlas.Link(site)).GlpiId;

        var renamed = await atlas.Rename(site, "Rostock Seaport");
        await atlas.Sync(glpi, dryRun: false);

        var location = await Location(site);
        Assert.Equal(id, (int)(long)location["id"]!);
        Assert.Equal(renamed, (string?)location["name"]);
    }

    [Fact]
    public async Task An_ended_site_stays_in_GLPI_and_says_so()
    {
        var atlas = await Organisation.Start();
        var site = await atlas.Site("Flensburg Store", description: "Closed for the winter.");
        await atlas.Sync(glpi, dryRun: false);

        await atlas.Close(site);
        await atlas.Sync(glpi, dryRun: false);

        var location = await Location(site);
        Assert.Equal("Closed for the winter.\n\n" + GlpiMappings.Ended, ((string?)location["comment"])?.Replace("\r\n", "\n", StringComparison.Ordinal));
    }

    [Fact]
    public async Task A_location_of_the_same_name_made_in_GLPI_is_a_to_do_and_the_run_goes_on()
    {
        var atlas = await Organisation.Start();
        var taken = await atlas.Site("Kiel \"Nord\", Pier 3; East");
        var takenToo = await atlas.Site("O'Neill \"Yard\"");
        var other = await atlas.Site("Husum Depot");
        var byHand = await glpi.Client.Create("Dropdowns/Location", new JsonObject { ["name"] = atlas.Name(taken) }, Cancel);
        await glpi.Client.Create("Dropdowns/Location", new JsonObject { ["name"] = atlas.Name(takenToo) }, Cancel);

        var counts = await atlas.Sync(glpi, dryRun: false);

        Assert.Equal(new GlpiSyncCounts(InSync: 1 + 1, Differs: 2, Refused: 0), counts); // and the organisation's team
        Assert.Equal(GlpiStatus.Differs, (await atlas.Link(takenToo)).Status);
        var link = await atlas.Link(taken);
        Assert.Equal(GlpiStatus.Differs, link.Status);
        Assert.Contains($"already holds '{atlas.Name(taken)}' here (id {byHand})", link.Note, StringComparison.Ordinal);
        Assert.Empty(await Locations(taken));
        Assert.Equal(GlpiStatus.InSync, (await atlas.Link(other)).Status);
    }

    [Fact]
    public async Task A_location_keyed_by_its_old_code_is_taken_over_without_a_duplicate()
    {
        // what the test site holds since the first runs (before D-48): the Atlas id in the code
        var atlas = await Organisation.Start();
        var site = await atlas.Site("Lübeck Store");
        var room = await atlas.Space(site, "Back room");
        var siteId = await glpi.Client.Create("Dropdowns/Location", new JsonObject
        {
            ["name"] = atlas.Name(site),
            ["code"] = GlpiMappings.AtlasId(GlpiMappings.Key("Site", site.Value)),
        }, Cancel);
        var roomId = await glpi.Client.Create("Dropdowns/Location", new JsonObject
        {
            ["name"] = atlas.Name(room),
            ["code"] = GlpiMappings.AtlasId(GlpiMappings.Key("Space", room.Value)),
            ["parent"] = new JsonObject { ["id"] = siteId },
        }, Cancel);

        await atlas.Sync(glpi, dryRun: true);
        Assert.StartsWith("GLPI holds Atlas's id in the code instead of the field Atlas id", (await atlas.Link(site)).Note, StringComparison.Ordinal);
        Assert.Empty(await Locations(site));

        var counts = await atlas.Sync(glpi, dryRun: false);

        Assert.Equal(new GlpiSyncCounts(2 + 1, 0, 0), counts); // and the organisation's team
        var location = await Location(site);
        Assert.Equal(siteId, (long)location["id"]!);
        Assert.True(string.IsNullOrEmpty((string?)location["code"]));
        Assert.Equal(roomId, (long)(await Location(room))["id"]!);
        Assert.Empty(await glpi.Client.Search("Dropdowns/Location", $"code=={GlpiMappings.AtlasId(GlpiMappings.Key("Site", site.Value))}", Cancel));
        Assert.Single(await glpi.Client.Search("Dropdowns/Location", $"name==\"{atlas.Name(site)}\"", Cancel));

        var events = atlas.Events;
        Assert.Equal(new GlpiSyncCounts(2 + 1, 0, 0), await atlas.Sync(glpi, dryRun: false));
        Assert.Equal(events, atlas.Events);
    }

    [Fact]
    public async Task A_code_given_in_GLPI_stays()
    {
        var atlas = await Organisation.Start();
        var site = await atlas.Site("Wismar Yard");
        await atlas.Sync(glpi, dryRun: false);
        var id = (long)(await Location(site))["id"]!;
        await glpi.Client.Update($"Dropdowns/Location/{id}", new JsonObject { ["code"] = "WIS-01" }, Cancel);

        var events = atlas.Events;
        await atlas.Sync(glpi, dryRun: false);

        Assert.Equal("WIS-01", (string?)(await Location(site))["code"]);
        Assert.Equal(events, atlas.Events);
    }

    [Fact]
    public async Task A_team_becomes_a_group_with_its_description_and_Atlas_id()
    {
        var atlas = await Organisation.Start();
        var team = await atlas.FormTeam("Warehouse IT", "Runs the scanners.");

        await atlas.Sync(glpi, dryRun: false);

        var group = await Group(team);
        Assert.Equal(atlas.Name(team), (string?)group["name"]);
        Assert.Equal("Runs the scanners.", (string?)group["comment"]);
        var link = await atlas.Link(team);
        Assert.Equal((GlpiStatus.InSync, GlpiMappings.Group, (int)(long)group["id"]!), (link.Status, link.GlpiType, link.GlpiId));
        Assert.True(string.IsNullOrEmpty((string?)group["code"]));
    }

    [Fact]
    public async Task A_renamed_team_keeps_its_group_and_a_disbanded_one_stays_and_says_so()
    {
        var atlas = await Organisation.Start();
        var team = await atlas.FormTeam("Night shift");
        await atlas.Sync(glpi, dryRun: false);
        var id = (long)(await Group(team))["id"]!;

        var renamed = await atlas.Rename(team, "Late shift");
        await atlas.Disband(team);
        await atlas.Sync(glpi, dryRun: false);

        var group = await Group(team);
        Assert.Equal((id, renamed, GlpiMappings.Ended), ((long)group["id"]!, (string?)group["name"], (string?)group["comment"]));
    }

    [Fact]
    public async Task A_group_of_the_same_name_made_in_GLPI_is_a_to_do_not_a_second_group()
    {
        var atlas = await Organisation.Start();
        var team = await atlas.FormTeam("Dispatch");
        var byHand = await glpi.Client.Create("Administration/Group", new JsonObject { ["name"] = atlas.Name(team) }, Cancel);

        await atlas.Sync(glpi, dryRun: false);

        var link = await atlas.Link(team);
        Assert.Equal(GlpiStatus.Differs, link.Status);
        Assert.Contains($"already holds '{atlas.Name(team)}' here (id {byHand})", link.Note, StringComparison.Ordinal);
        Assert.Single(await glpi.Client.Search("Administration/Group", $"name==\"{atlas.Name(team)}\"", Cancel));
    }

    [Fact]
    public async Task A_host_becomes_a_computer_of_its_kind_in_its_space_with_its_team_as_technical_group()
    {
        var atlas = await Organisation.Start();
        var site = await atlas.Site("Kassel Depot");
        var room = await atlas.Space(site, "Server room");
        var server = await atlas.Host("srv", HostKind.Physical, space: room, description: "The depot's file server.");
        var vm = await atlas.Host("vm", HostKind.Virtual, runsOn: server);
        var cloud = await atlas.Host("tms", HostKind.Cloud, region: "eu-central-1");

        await atlas.Sync(glpi, dryRun: false);

        var computer = await Item(GlpiMappings.Computer, "Assets/Computer", "Host", server.Value);
        Assert.Equal(atlas.Name(server), (string?)computer["name"]);
        Assert.Equal("Physical server", (string?)computer["type"]?["name"]);
        Assert.Equal((long)(await Location(room))["id"]!, (long?)computer["location"]?["id"]);
        Assert.Equal([(long)(await Group(atlas.Team))["id"]!], (computer["group_tech"] as JsonArray)!.Select(g => (long)g!["id"]!));
        Assert.Equal("The depot's file server.", (string?)computer["comment"]);
        Assert.Equal(GlpiMappings.Operational, (string?)computer["status"]?["name"]); // in use (D-68)
        Assert.Equal("Virtual machine", (string?)(await Item(GlpiMappings.Computer, "Assets/Computer", "Host", vm.Value))["type"]?["name"]);
        var instance = await Item(GlpiMappings.Computer, "Assets/Computer", "Host", cloud.Value);
        Assert.Equal(("Cloud instance", "Region: eu-central-1"), ((string?)instance["type"]?["name"], (string?)instance["comment"]));
        Assert.Equal((GlpiStatus.InSync, GlpiMappings.Computer), ((await atlas.Link(server)).Status, (await atlas.Link(server)).GlpiType));

        var events = atlas.Events;
        await atlas.Sync(glpi, dryRun: false);
        Assert.Equal(events, atlas.Events);
        // a list entry is found again by its name, never added twice
        Assert.Single(await glpi.Client.Search("Dropdowns/ComputerType", "name==\"Physical server\"", Cancel));
    }

    // D-91: the maker chosen from the list of manufacturers is GLPI's Manufacturer, not the text noted before
    [Fact]
    public async Task A_devices_maker_from_the_list_is_its_manufacturer_in_GLPI()
    {
        var atlas = await Organisation.Start();
        var scanner = await atlas.Device("Gate scanner", DeviceKind.Scanner, "Zebra Technologies Corp.", "MC9300");
        var zebra = await atlas.Maker(scanner, "Zebra");

        await atlas.Sync(glpi, dryRun: false);

        var peripheral = await Item(GlpiMappings.Peripheral, "Assets/Peripheral", "Device", scanner.Value);
        Assert.Equal(zebra, (string?)peripheral["manufacturer"]?["name"]);
    }

    [Fact]
    public async Task A_container_platform_becomes_a_cluster()
    {
        var atlas = await Organisation.Start();
        var platform = await atlas.Host("k8s", HostKind.Container);

        await atlas.Sync(glpi, dryRun: false);

        var cluster = await Item(GlpiMappings.Cluster, "Management/Cluster", "Host", platform.Value);
        Assert.Equal((atlas.Name(platform), "Container platform"), ((string?)cluster["name"], (string?)cluster["type"]?["name"]));
        Assert.Single((cluster["group_tech"] as JsonArray)!);
    }

    [Fact]
    public async Task A_device_becomes_a_peripheral_with_its_type_maker_model_and_place()
    {
        var atlas = await Organisation.Start();
        var site = await atlas.Site("Fulda Hub");
        var dock = await atlas.Space(site, "Dock 2");
        var scanner = await atlas.Device("Gate scanner", DeviceKind.Scanner, "Zebra", "MC9300", dock);

        await atlas.Sync(glpi, dryRun: false);

        var peripheral = await Item(GlpiMappings.Peripheral, "Assets/Peripheral", "Device", scanner.Value);
        Assert.Equal((atlas.Name(scanner), "Scanner", "Zebra", "MC9300"), ((string?)peripheral["name"], (string?)peripheral["type"]?["name"],
            (string?)peripheral["manufacturer"]?["name"], (string?)peripheral["model"]?["name"]));
        Assert.Equal((long)(await Location(dock))["id"]!, (long?)peripheral["location"]?["id"]);
        Assert.Single((peripheral["group_tech"] as JsonArray)!);
    }

    [Fact]
    public async Task A_host_is_Planned_then_Operational_then_Decommissioned_and_a_planned_application_says_so()
    {
        var atlas = await Organisation.Start();
        var host = await atlas.PlanHost("next", HostKind.Physical);
        var app = await atlas.PlanApplication("Next app");
        await atlas.Sync(glpi, dryRun: false);
        async Task<string?> Status() => (string?)(await Item(GlpiMappings.Computer, "Assets/Computer", "Host", host.Value))["status"]?["name"];
        Assert.Equal(GlpiMappings.Planned, await Status());
        Assert.EndsWith(GlpiMappings.PlannedLine, (string?)(await Item(GlpiMappings.Software, "Assets/Software", "Application", app.Value))["comment"], StringComparison.Ordinal);
        // a Software takes a Change too (D-69): GLPI lets it into a Change's items
        Assert.NotNull(Assert.Single(await atlas.Links(atlas.Name(app))).Change);

        await atlas.PutIntoUse(host);
        await atlas.PutIntoUse(app);
        await atlas.Sync(glpi, dryRun: false);
        Assert.Equal(GlpiMappings.Operational, await Status());
        Assert.DoesNotContain(GlpiMappings.PlannedLine, (string?)(await Item(GlpiMappings.Software, "Assets/Software", "Application", app.Value))["comment"] ?? "", StringComparison.Ordinal);

        await atlas.Retire(host);
        await atlas.Sync(glpi, dryRun: false);
        Assert.Equal(GlpiMappings.Decommissioned, await Status());
    }

    [Fact]
    public async Task A_planned_host_gets_a_change_in_GLPI_whose_end_is_a_to_do_until_it_is_in_use()
    {
        var atlas = await Organisation.Start();
        var host = await atlas.PlanHost("change", HostKind.Physical);

        await atlas.Sync(glpi, dryRun: true);
        Assert.Null((await atlas.Link(host)).Change);

        await atlas.Sync(glpi, dryRun: false);
        var link = await atlas.Link(host);
        var change = Assert.IsType<int>(link.Change);
        Assert.False(link.ChangeDone);
        var opened = await glpi.Client.Get($"Assistance/Change/{change}", Cancel);
        Assert.Equal($"Put into use: {atlas.Name(host)}", (string?)opened["name"]);
        var computer = (long)(await Item(GlpiMappings.Computer, "Assets/Computer", "Host", host.Value))["id"]!;
        Assert.Contains(await glpi.Client.ListItems($"Change/{change}/Change_Item", Cancel),
            i => (string?)i?["itemtype"] == GlpiMappings.Computer && (long?)i?["items_id"] == computer);

        // a second run finds the same Change and records nothing new
        var events = atlas.Events;
        await atlas.Sync(glpi, dryRun: false);
        Assert.Equal(events, atlas.Events);

        // IT closes it in GLPI: the planned host is a to-do until someone puts it into use in Atlas
        await glpi.Client.Update($"Assistance/Change/{change}", new JsonObject { ["status"] = new JsonObject { ["id"] = 6 } }, Cancel);
        await atlas.Sync(glpi, dryRun: false);
        link = await atlas.Link(host);
        Assert.True(link.ChangeDone);
        Assert.Equal("Closed", link.ChangeStatus);
        Assert.Equal(GlpiMappings.Planned, (string?)(await Item(GlpiMappings.Computer, "Assets/Computer", "Host", host.Value))["status"]?["name"]);

        await atlas.PutIntoUse(host);
        await atlas.Sync(glpi, dryRun: false);
        link = await atlas.Link(host);
        Assert.False(link.ChangeDone);
        Assert.Equal(change, link.Change);
        Assert.Single(await glpi.Client.ListItems($"Computer/{computer}/Change_Item", Cancel));
    }

    [Fact]
    public async Task A_retired_host_or_device_gets_the_status_Decommissioned_and_stays()
    {
        var atlas = await Organisation.Start();
        var host = await atlas.Host("old", HostKind.Physical);
        var device = await atlas.Device("Old printer", DeviceKind.Printer);
        await atlas.Sync(glpi, dryRun: false);

        await atlas.Retire(host);
        await atlas.Retire(device);
        await atlas.Sync(glpi, dryRun: false);

        Assert.Equal(GlpiMappings.Decommissioned, (string?)(await Item(GlpiMappings.Computer, "Assets/Computer", "Host", host.Value))["status"]?["name"]);
        Assert.Equal(GlpiMappings.Decommissioned, (string?)(await Item(GlpiMappings.Peripheral, "Assets/Peripheral", "Device", device.Value))["status"]?["name"]);
    }

    [Fact]
    public async Task A_technical_group_changed_in_GLPI_is_reported_by_a_dry_run_and_set_back_by_a_run()
    {
        var atlas = await Organisation.Start();
        var host = await atlas.Host("grp", HostKind.Physical);
        await atlas.Sync(glpi, dryRun: false);
        var computer = await Item(GlpiMappings.Computer, "Assets/Computer", "Host", host.Value);
        var other = await glpi.Client.Create("Administration/Group", new JsonObject { ["name"] = "Someone else " + Guid.NewGuid().ToString("N")[..6] }, Cancel);
        await glpi.Client.Update($"Assets/Computer/{(long)computer["id"]!}", new JsonObject { ["group_tech"] = new JsonArray(other) }, Cancel);

        await atlas.Sync(glpi, dryRun: true);
        Assert.Contains("another group_tech", (await atlas.Link(host)).Note, StringComparison.Ordinal);

        await atlas.Sync(glpi, dryRun: false);
        var groups = ((await Item(GlpiMappings.Computer, "Assets/Computer", "Host", host.Value))["group_tech"] as JsonArray)!;
        Assert.Equal((long)(await Group(atlas.Team))["id"]!, (long)Assert.Single(groups)!["id"]!);
    }

    [Fact]
    public async Task An_application_becomes_software_with_its_release_installed_on_its_hosts()
    {
        var atlas = await Organisation.Start();
        var first = await atlas.Host("app1", HostKind.Physical);
        var second = await atlas.Host("app2", HostKind.Physical);
        var platform = await atlas.Host("k8s-app", HostKind.Container);
        var wms = await atlas.Application("WMS", "SAP", "4.2", first, second, platform);
        var tool = await atlas.Application("Label tool", null, null, first);

        await atlas.Sync(glpi, dryRun: false);

        var software = await Item(GlpiMappings.Software, "Assets/Software", "Application", wms.Value);
        Assert.Equal((atlas.Name(wms), "SAP"), ((string?)software["name"], (string?)software["manufacturer"]?["name"]));
        var versionItem = Assert.Single(await glpi.Client.List($"Assets/Software/{(long)software["id"]!}/Version", Cancel))!;
        Assert.Equal("4.2", (string?)versionItem["name"]);
        var version = (long)versionItem["id"]!;
        // a container platform is a Cluster, which GLPI installs nothing on: neither refused nor put on a Computer of its id
        Assert.Equal(GlpiStatus.InSync, (await atlas.Links(atlas.Name(wms))).Single().Status);
        var clusterId = (long)(await Item(GlpiMappings.Cluster, "Management/Cluster", "Host", platform.Value))["id"]!;
        var hostComputers = new List<long>();
        foreach (var host in new[] { first, second })
            hostComputers.Add((long)(await Item(GlpiMappings.Computer, "Assets/Computer", "Host", host.Value))["id"]!);
        if (!hostComputers.Contains(clusterId) && (await glpi.Client.Search("Assets/Computer", $"id=={clusterId}", Cancel)).Count == 1)
            Assert.DoesNotContain(await glpi.Client.List($"Assets/Computer/{clusterId}/SoftwareInstallation", Cancel),
                i => (long?)i!["softwareversion"]?["id"] == version);
        foreach (var host in new[] { first, second })
        {
            var computer = (long)(await Item(GlpiMappings.Computer, "Assets/Computer", "Host", host.Value))["id"]!;
            Assert.Single(await glpi.Client.List($"Assets/Computer/{computer}/SoftwareInstallation", Cancel),
                i => (long?)i!["softwareversion"]?["id"] == version);
        }
        var unknown = await Item(GlpiMappings.Software, "Assets/Software", "Application", tool.Value);
        Assert.Equal(GlpiMappings.UnknownRelease,
            (string?)Assert.Single(await glpi.Client.List($"Assets/Software/{(long)unknown["id"]!}/Version", Cancel))!["name"]);

        var events = atlas.Events;
        await atlas.Sync(glpi, dryRun: false);
        Assert.Equal(events, atlas.Events);
        Assert.Single(await glpi.Client.List($"Assets/Software/{(long)software["id"]!}/Version", Cancel));
        var firstComputer = (long)(await Item(GlpiMappings.Computer, "Assets/Computer", "Host", first.Value))["id"]!;
        Assert.Single(await glpi.Client.List($"Assets/Computer/{firstComputer}/SoftwareInstallation", Cancel),
            i => (long?)i!["softwareversion"]?["id"] == version);
    }

    [Fact]
    public async Task A_softwares_technical_group_is_its_team_and_set_back_when_changed_in_GLPI()
    {
        var atlas = await Organisation.Start();
        var app = await atlas.Application("Yard app", null, "1.0");
        await atlas.Sync(glpi, dryRun: false);
        var team = (long)(await Group(atlas.Team))["id"]!;
        var software = await Item(GlpiMappings.Software, "Assets/Software", "Application", app.Value);
        Assert.Equal(team, (long)Assert.Single((software["group_tech"] as JsonArray)!)!["id"]!);

        var other = await glpi.Client.Create("Administration/Group", new JsonObject { ["name"] = "Someone else " + Guid.NewGuid().ToString("N")[..6] }, Cancel);
        await glpi.Client.UpdateItem(GlpiMappings.Software, (long)software["id"]!, new JsonObject { ["groups_id_tech"] = new JsonArray(other) }, Cancel);
        await atlas.Sync(glpi, dryRun: true);
        Assert.Contains("another group_tech", (await atlas.Links(atlas.Name(app))).Single().Note, StringComparison.Ordinal);

        await atlas.Sync(glpi, dryRun: false);
        var groups = ((await Item(GlpiMappings.Software, "Assets/Software", "Application", app.Value))["group_tech"] as JsonArray)!;
        Assert.Equal(team, (long)Assert.Single(groups)!["id"]!);
        var events = atlas.Events;
        await atlas.Sync(glpi, dryRun: false);
        Assert.Equal(events, atlas.Events);
    }

    [Fact]
    public async Task A_retired_application_stays_and_says_so()
    {
        var atlas = await Organisation.Start();
        var app = await atlas.Application("Old portal", null, "1.0");
        await atlas.Sync(glpi, dryRun: false);

        await atlas.Retire(app);
        await atlas.Sync(glpi, dryRun: false);

        Assert.Equal(GlpiMappings.Ended, (string?)(await Item(GlpiMappings.Software, "Assets/Software", "Application", app.Value))["comment"]);
    }

    [Fact]
    public async Task A_database_is_an_instance_on_each_host_and_a_file_share_stays_in_Atlas()
    {
        var atlas = await Organisation.Start();
        var server = await atlas.Host("db1", HostKind.Physical);
        var platform = await atlas.Host("k8s-db", HostKind.Container);
        var database = await atlas.DataStore("Orders DB", StoreKind.Database, "PostgreSQL 16", server, platform);
        var share = await atlas.DataStore("Scans share", StoreKind.FileShare, "SMB", server);

        await atlas.Sync(glpi, dryRun: false);

        var onServer = await Instance(database, server);
        Assert.Equal((atlas.Name(database), "PostgreSQL 16", GlpiMappings.Computer), ((string?)onServer["name"], (string?)onServer["version"], (string?)onServer["itemtype"]));
        Assert.Equal((long)(await Item(GlpiMappings.Computer, "Assets/Computer", "Host", server.Value))["id"]!, (long)onServer["items_id"]!);
        var onPlatform = await Instance(database, platform);
        Assert.Equal((GlpiMappings.Cluster, (long)(await Item(GlpiMappings.Cluster, "Management/Cluster", "Host", platform.Value))["id"]!),
            ((string?)onPlatform["itemtype"], (long)onPlatform["items_id"]!));
        Assert.Equal(2, (await atlas.Links(atlas.Name(database))).Count);
        Assert.Empty(await atlas.Links(atlas.Name(share)));

        await atlas.Retire(database);
        var events = atlas.Events;
        await atlas.Sync(glpi, dryRun: false);
        Assert.NotEqual(events, atlas.Events);
        Assert.Equal(GlpiMappings.Decommissioned, (string?)(await Instance(database, server))["state"]?["name"]);
    }

    [Fact]
    public async Task A_vendor_becomes_a_supplier_of_its_kind_and_an_ended_one_says_so()
    {
        var atlas = await Organisation.Start();
        var vendor = await atlas.Vendor("Transporeon", "Software vendor");

        await atlas.Sync(glpi, dryRun: false);

        var supplier = await Item(GlpiMappings.Supplier, "Management/Supplier", "Vendor", vendor.Value);
        Assert.Equal(atlas.Name(vendor), (string?)supplier["name"]);
        Assert.StartsWith("Software vendor", (string?)supplier["type"]?["name"], StringComparison.Ordinal);

        await atlas.End(vendor);
        await atlas.Sync(glpi, dryRun: false);
        Assert.Equal(GlpiMappings.Ended, (string?)(await Item(GlpiMappings.Supplier, "Management/Supplier", "Vendor", vendor.Value))["comment"]);
    }

    [Fact]
    public async Task A_technical_system_becomes_one_appliance_with_its_type_place_team_and_supplier()
    {
        var atlas = await Organisation.Start();
        var site = await atlas.Site("Erfurt Hub");
        var room = await atlas.Space(site, "IT room");
        var vendor = await atlas.Vendor("Siemens", "Manufacturer");
        var system = await atlas.TechnicalSystem("Conveyor control", "Conveyor", vendor, room, "Controls the conveyors.");

        await atlas.Sync(glpi, dryRun: false);

        var appliance = await Item(GlpiMappings.Appliance, "Assets/Appliance", "TechnicalSystem", system.Value);
        Assert.Equal((atlas.Name(system), "Controls the conveyors."), ((string?)appliance["name"], (string?)appliance["comment"]));
        Assert.StartsWith("Conveyor", (string?)appliance["type"]?["name"], StringComparison.Ordinal);
        Assert.Equal((long)(await Location(room))["id"]!, (long?)appliance["location"]?["id"]);
        Assert.Equal((long)(await Group(atlas.Team))["id"]!, (long)Assert.Single((appliance["group_tech"] as JsonArray)!)!["id"]!);
        var supplier = (long)(await Item(GlpiMappings.Supplier, "Management/Supplier", "Vendor", vendor.Value))["id"]!;
        Assert.Equal(supplier, (long?)(await glpi.Client.Get($"Assets/Appliance/{(long)appliance["id"]!}/Infocom", Cancel))["supplier"]?["id"]);

        var events = atlas.Events;
        await atlas.Sync(glpi, dryRun: false);
        Assert.Equal(events, atlas.Events);

        await atlas.Retire(system);
        await atlas.Sync(glpi, dryRun: false);
        Assert.Equal(GlpiMappings.Decommissioned, (string?)(await Item(GlpiMappings.Appliance, "Assets/Appliance", "TechnicalSystem", system.Value))["status"]?["name"]);
    }

    [Fact]
    public async Task A_contract_becomes_a_contract_in_months_with_its_supplier()
    {
        var atlas = await Organisation.Start();
        var vendor = await atlas.Vendor("Webfleet", "Telematics");
        var whole = await atlas.Contract(vendor, "Telematics service", new DateOnly(2025, 4, 1), new DateOnly(2027, 3, 31), 90, true, true);
        var odd = await atlas.Contract(vendor, "Trial", new DateOnly(2025, 4, 1), new DateOnly(2025, 6, 15), 45, false, false);

        await atlas.Sync(glpi, dryRun: false);

        var contract = await Item(GlpiMappings.ContractItemtype, "Management/Contract", "Contract", whole.Value);
        Assert.Equal((atlas.Name(whole), "2025-04-01", 24L, 3L, 1L), ((string?)contract["name"], (string?)contract["date_begin"],
            (long)contract["duration"]!, (long)contract["notice_period"]!, (long)contract["renewal_type"]!));
        Assert.Equal("Data processing agreement: yes.", (string?)contract["comment"]);
        var supplier = (long)(await Item(GlpiMappings.Supplier, "Management/Supplier", "Vendor", vendor.Value))["id"]!;
        Assert.Single(await glpi.Client.ListItems($"Contract/{(long)contract["id"]!}/Contract_Supplier", Cancel),
            link => (long?)link!["suppliers_id"] == supplier);
        var trial = await Item(GlpiMappings.ContractItemtype, "Management/Contract", "Contract", odd.Value);
        Assert.Equal((3L, 2L, 0L), ((long)trial["duration"]!, (long)trial["notice_period"]!, (long)trial["renewal_type"]!));
        Assert.Equal("Ends on 2025-06-15.\n\nNotice: 45 days.\n\nData processing agreement: no.",
            ((string?)trial["comment"])?.Replace("\r\n", "\n", StringComparison.Ordinal));

        var events = atlas.Events;
        await atlas.Sync(glpi, dryRun: false);
        Assert.Equal(events, atlas.Events);
        Assert.Single(await glpi.Client.ListItems($"Contract/{(long)contract["id"]!}/Contract_Supplier", Cancel));

        await atlas.End(whole);
        await atlas.Sync(glpi, dryRun: false);
        Assert.Equal(GlpiMappings.Decommissioned, (string?)(await Item(GlpiMappings.ContractItemtype, "Management/Contract", "Contract", whole.Value))["status"]?["name"]);
    }

    [Fact]
    public async Task A_systems_parts_and_the_computers_they_run_on_are_in_its_appliance_and_a_part_system_in_its_parents()
    {
        var atlas = await Organisation.Start();
        var server = await atlas.Host("parts", HostKind.Physical);
        var device = await atlas.Device("Handheld", DeviceKind.Scanner);
        var app = await atlas.Application("Scanner app", null, "3.1", server);
        // the database on a server of its own: it is in the Appliance because the database runs on it
        var dbServer = await atlas.Host("parts-db", HostKind.Physical);
        var store = await atlas.DataStore("Scans DB", StoreKind.Database, "PostgreSQL 16", dbServer);
        var system = await atlas.Operations();
        var part = await atlas.Subsystem(system, "Charging station");

        await atlas.Sync(glpi, dryRun: false);

        var appliance = (long)(await Item(GlpiMappings.Appliance, "Assets/Appliance", "TechnicalSystem", system.Value))["id"]!;
        var members = await Members(appliance);
        Assert.Contains((GlpiMappings.Peripheral, (long)(await Item(GlpiMappings.Peripheral, "Assets/Peripheral", "Device", device.Value))["id"]!), members);
        Assert.Contains((GlpiMappings.Software, (long)(await Item(GlpiMappings.Software, "Assets/Software", "Application", app.Value))["id"]!), members);
        Assert.Contains((GlpiMappings.DatabaseInstance, (long)(await Instance(store, dbServer))["id"]!), members);
        Assert.Contains((GlpiMappings.Computer, (long)(await Item(GlpiMappings.Computer, "Assets/Computer", "Host", server.Value))["id"]!), members);
        Assert.Contains((GlpiMappings.Computer, (long)(await Item(GlpiMappings.Computer, "Assets/Computer", "Host", dbServer.Value))["id"]!), members);
        Assert.Contains((GlpiMappings.Appliance, (long)(await Item(GlpiMappings.Appliance, "Assets/Appliance", "TechnicalSystem", part.Value))["id"]!), members);
        Assert.Equal(6, members.Count);

        var events = atlas.Events;
        await atlas.Sync(glpi, dryRun: false);
        Assert.Equal(events, atlas.Events);
        Assert.Equal(6, (await Members(appliance)).Count);
    }

    [Fact]
    public async Task A_systems_business_criticality_is_written_and_follows_a_change()
    {
        var atlas = await Organisation.Start();
        var system = await atlas.TechnicalSystem("Cold chain monitoring", "Monitoring");

        await atlas.Sync(glpi, dryRun: false, new Dictionary<Guid, string> { [system.Value] = "High" });

        var appliance = (long)(await Item(GlpiMappings.Appliance, "Assets/Appliance", "TechnicalSystem", system.Value))["id"]!;
        Assert.Equal("High", (string?)(await glpi.Client.Get($"Assets/Appliance/{appliance}/Infocom", Cancel))["business_criticity"]?["name"]);
        var events = atlas.Events;
        await atlas.Sync(glpi, dryRun: false, new Dictionary<Guid, string> { [system.Value] = "High" });
        Assert.Equal(events, atlas.Events);

        await atlas.Sync(glpi, dryRun: true, new Dictionary<Guid, string> { [system.Value] = "Very high" });
        Assert.Contains("business criticality", (await atlas.Links(atlas.Name(system))).Single().Note, StringComparison.Ordinal);
        await atlas.Sync(glpi, dryRun: false, new Dictionary<Guid, string> { [system.Value] = "Very high" });
        Assert.Equal("Very high", (string?)(await glpi.Client.Get($"Assets/Appliance/{appliance}/Infocom", Cancel))["business_criticity"]?["name"]);
    }

    [Fact]
    public void A_systems_criticality_is_its_highest_derived_need_or_none()
    {
        TechnicalSystemsRow Row(ProtectionNeed? c, ProtectionNeed? i, ProtectionNeed? a) =>
            new(Guid.NewGuid(), "TMS", null, Guid.NewGuid(), Guid.NewGuid(), true, TechnicalSystemState.InUse) { Confidentiality = c, Integrity = i, Availability = a };

        Assert.Equal("Very high", GlpiMappings.Criticality(Row(ProtectionNeed.High, null, ProtectionNeed.VeryHigh)));
        Assert.Equal("High", GlpiMappings.Criticality(Row(ProtectionNeed.Normal, ProtectionNeed.High, null)));
        Assert.Equal("Normal", GlpiMappings.Criticality(Row(ProtectionNeed.Normal, null, null)));
        Assert.Null(GlpiMappings.Criticality(Row(null, null, null)));
    }

    [Fact]
    public async Task A_contract_is_linked_to_what_it_covers()
    {
        var atlas = await Organisation.Start();
        var vendor = await atlas.Vendor("Zebra", "Manufacturer");
        var server = await atlas.Host("covered", HostKind.Physical);
        var device = await atlas.Device("Printer", DeviceKind.Printer);
        var app = await atlas.Application("Label app", null, "1.0", server);
        var store = await atlas.DataStore("Labels DB", StoreKind.Database, "SQLite", server);
        var system = await atlas.Operations();
        var contract = await atlas.Covering(vendor, "Support", [system], [app], [store], [device], [server]);

        await atlas.Sync(glpi, dryRun: false);

        var id = (long)(await Item(GlpiMappings.ContractItemtype, "Management/Contract", "Contract", contract.Value))["id"]!;
        async Task Linked(string route, JsonObject item) =>
            Assert.Single(await glpi.Client.List($"{route}/{(long)item["id"]!}/Contract", Cancel), l => (long?)l!["contract"]?["id"] == id);
        await Linked("Assets/Appliance", await Item(GlpiMappings.Appliance, "Assets/Appliance", "TechnicalSystem", system.Value));
        await Linked("Assets/Software", await Item(GlpiMappings.Software, "Assets/Software", "Application", app.Value));
        await Linked("Management/DatabaseInstance", await Instance(store, server));
        await Linked("Assets/Peripheral", await Item(GlpiMappings.Peripheral, "Assets/Peripheral", "Device", device.Value));
        await Linked("Assets/Computer", await Item(GlpiMappings.Computer, "Assets/Computer", "Host", server.Value));

        var events = atlas.Events;
        await atlas.Sync(glpi, dryRun: false);
        Assert.Equal(events, atlas.Events);
        await Linked("Assets/Peripheral", await Item(GlpiMappings.Peripheral, "Assets/Peripheral", "Device", device.Value));
    }

    private async Task<List<(string, long)>> Members(long appliance) =>
        [.. (await glpi.Client.ListItems($"Appliance/{appliance}/Appliance_Item", Cancel)).Select(i => ((string)i!["itemtype"]!, (long)i["items_id"]!))];

    private async Task<JsonObject> Instance(Id<DataStore> store, Id<Host> host)
    {
        var key = $"{GlpiMappings.Key("DataStore", store.Value)}/{GlpiMappings.Key("Host", host.Value)}";
        var found = Assert.Single(await glpi.Client.FindByAtlasId(GlpiMappings.DatabaseInstance, GlpiMappings.AtlasId(key), Cancel));
        return await glpi.Client.Get($"Management/DatabaseInstance/{found}", Cancel);
    }

    private async Task<JsonObject> Item(string itemtype, string route, string kind, Guid id)
    {
        var found = Assert.Single(await glpi.Client.FindByAtlasId(itemtype, GlpiMappings.AtlasId(GlpiMappings.Key(kind, id)), Cancel));
        return await glpi.Client.Get($"{route}/{found}", Cancel);
    }

    [Fact]
    public async Task A_process_becomes_a_Process_and_a_host_its_system_needs_affects_it_in_impact_analysis()
    {
        var atlas = await Organisation.Start();
        var server = await atlas.Host("impact", HostKind.Physical);
        var app = await atlas.Application("Dispatch app", null, "1.0", server);
        var system = await atlas.Operations();
        var part = await atlas.Subsystem(system, "Yard sensors");
        var haul = await atlas.Process("Line haul", "Transport");
        await atlas.Need(haul, system);
        var unrelated = await atlas.Process("Payroll", "HR");

        await atlas.Sync(glpi, dryRun: false);

        var process = await Item(GlpiMappings.Process, "Assets/Custom/Process", "BusinessProcess", haul.Value);
        Assert.Equal(atlas.Name(haul), (string?)process["name"]);
        Assert.Equal(atlas.AreaName(haul), (string?)process["type"]?["name"]);
        Assert.Equal((long)(await Group(atlas.Team))["id"]!, (long?)Assert.Single(process["group_tech"]!.AsArray())?["id"]);
        var processId = (long)process["id"]!;
        var computer = (long)(await Item(GlpiMappings.Computer, "Assets/Computer", "Host", server.Value))["id"]!;
        var software = (long)(await Item(GlpiMappings.Software, "Assets/Software", "Application", app.Value))["id"]!;
        var appliance = (long)(await Item(GlpiMappings.Appliance, "Assets/Appliance", "TechnicalSystem", system.Value))["id"]!;
        var partAppliance = (long)(await Item(GlpiMappings.Appliance, "Assets/Appliance", "TechnicalSystem", part.Value))["id"]!;
        var payroll = (long)(await Item(GlpiMappings.Process, "Assets/Custom/Process", "BusinessProcess", unrelated.Value))["id"]!;

        // the owner's question: if this host restarts, which processes are affected
        var relations = await Impacts();
        Assert.Contains((GlpiMappings.Process, processId), Affected(relations, (GlpiMappings.Computer, computer)));
        Assert.Contains((GlpiMappings.Process, processId), Affected(relations, (GlpiMappings.Software, software)));
        Assert.Contains((GlpiMappings.Process, processId), Affected(relations, (GlpiMappings.Appliance, partAppliance)));
        Assert.DoesNotContain((GlpiMappings.Process, payroll), Affected(relations, (GlpiMappings.Computer, computer)));
        Assert.Contains((GlpiMappings.Appliance, appliance, GlpiMappings.Process, processId), relations);

        var events = atlas.Events;
        var count = relations.Count;
        await atlas.Sync(glpi, dryRun: false);
        Assert.Equal(events, atlas.Events);
        Assert.Equal(count, (await Impacts()).Count);
    }

    [Fact]
    public async Task A_dry_run_writes_no_impact_and_reports_it_and_a_dropped_need_removes_the_relation_the_sync_wrote()
    {
        var atlas = await Organisation.Start();
        var system = await atlas.Operations();
        var haul = await atlas.Process("Cross-dock", "Warehousing");
        var need = await atlas.Need(haul, system);
        var before = (await Impacts()).Count;

        await atlas.Sync(glpi, dryRun: true);

        Assert.Equal(before, (await Impacts()).Count);
        var link = Assert.Single(await atlas.Links(atlas.Name(haul)));
        Assert.Equal((GlpiStatus.Differs, null, GlpiMappings.Process), (link.Status, link.GlpiId, link.GlpiType));

        await atlas.Sync(glpi, dryRun: false);
        var process = (long)(await Item(GlpiMappings.Process, "Assets/Custom/Process", "BusinessProcess", haul.Value))["id"]!;
        var appliance = (long)(await Item(GlpiMappings.Appliance, "Assets/Appliance", "TechnicalSystem", system.Value))["id"]!;
        Assert.Contains((GlpiMappings.Appliance, appliance, GlpiMappings.Process, process), await Impacts());

        // D-77 (P-6): the sync recorded the relation it wrote, and removes it once the need is dropped; a dry run only reports it.
        // A relation made by hand in GLPI (here the Appliance affecting the process's twin) is never on the record, so it stays
        Assert.Single(Assert.Single(await atlas.Links(atlas.Name(haul))).Impacts);
        var payroll = await atlas.Process("Payroll", "HR");
        await atlas.Sync(glpi, dryRun: false);
        var other = (long)(await Item(GlpiMappings.Process, "Assets/Custom/Process", "BusinessProcess", payroll.Value))["id"]!;
        await glpi.Client.AddItem("ImpactRelation", new JsonObject
        {
            ["itemtype_source"] = GlpiMappings.Appliance, ["items_id_source"] = appliance,
            ["itemtype_impacted"] = GlpiMappings.Process, ["items_id_impacted"] = other,
        }, Cancel);
        await atlas.Drop(need);
        await atlas.Sync(glpi, dryRun: true);
        Assert.Contains((GlpiMappings.Appliance, appliance, GlpiMappings.Process, process), await Impacts());
        await atlas.Sync(glpi, dryRun: false);
        var after = await Impacts();
        Assert.DoesNotContain((GlpiMappings.Appliance, appliance, GlpiMappings.Process, process), after);
        Assert.Contains((GlpiMappings.Appliance, appliance, GlpiMappings.Process, other), after);
        Assert.Empty(Assert.Single(await atlas.Links(atlas.Name(haul))).Impacts);

        // a relation the sync wrote but a person removed in GLPI is forgotten, not written again by a removal
        var events = atlas.Events;
        await atlas.Sync(glpi, dryRun: false);
        Assert.Equal(events, atlas.Events);
    }

    [Fact]
    public async Task Only_a_needed_system_affects_a_process_in_impact_analysis_not_a_helpful_one()
    {
        // D-77 (P-3): a process can do without a helpful system for a while
        var atlas = await Organisation.Start();
        var system = await atlas.Operations();
        var haul = await atlas.Process("Night haul", "Transport");
        await atlas.Need(haul, system, NeedImportance.Helpful);

        await atlas.Sync(glpi, dryRun: false);

        var process = (long)(await Item(GlpiMappings.Process, "Assets/Custom/Process", "BusinessProcess", haul.Value))["id"]!;
        Assert.DoesNotContain(await Impacts(), r => r.Item3 == GlpiMappings.Process && r.Item4 == process);
    }

    [Fact]
    public void Processes_come_last_and_a_retired_process_or_a_dropped_need_affects_nothing()
    {
        var team = Guid.NewGuid();
        var area = Guid.NewGuid();
        var system = new GlpiSystemsRow(Guid.NewGuid(), "TMS", null, Guid.NewGuid(), null, team, null, null, TechnicalSystemState.InUse);
        var active = new GlpiProcessesRow(Guid.NewGuid(), "Line haul", area, team, "Between hubs.", BusinessProcessState.Active);
        var retired = new GlpiProcessesRow(Guid.NewGuid(), "Old haul", area, team, null, BusinessProcessState.Retired);
        var dropped = new GlpiProcessesRow(Guid.NewGuid(), "Inventory", area, team, null, BusinessProcessState.Active);
        SystemNeedsRow Need(GlpiProcessesRow p, SystemNeedState state) =>
            new(Guid.NewGuid(), p.Id, system.Id, NeedImportance.Needed, null, null, null, state);

        var items = GlpiMappings.Items([], [], [], systems: [system], processes: [active, retired, dropped],
            areas: new Dictionary<Guid, string> { [area] = "Transport" },
            systemNeeds: [Need(active, SystemNeedState.Active), Need(retired, SystemNeedState.Active), Need(dropped, SystemNeedState.Dropped)]);

        Assert.Equal(GlpiMappings.Key("TechnicalSystem", system.Id), items[0].Key);
        var haul = items.Single(i => i.Key == GlpiMappings.Key("BusinessProcess", active.Id));
        Assert.Equal([GlpiMappings.Key("TechnicalSystem", system.Id)], haul.ImpactedBy);
        Assert.Equal("Transport", Assert.Single(haul.Vocabulary).Name);
        var old = items.Single(i => i.Key == GlpiMappings.Key("BusinessProcess", retired.Id));
        Assert.Null(old.ImpactedBy);
        Assert.EndsWith(GlpiMappings.Ended, (string?)old.Fields["comment"], StringComparison.Ordinal);
        Assert.Empty(items.Single(i => i.Key == GlpiMappings.Key("BusinessProcess", dropped.Id)).ImpactedBy!);
    }

    [Fact]
    public async Task A_virtualization_cluster_holds_its_servers_and_reaches_the_processes_of_its_machines_in_impact_analysis()
    {
        var atlas = await Organisation.Start();
        var vsan = await atlas.Host("vsan", HostKind.Cluster);
        var esx1 = await atlas.Host("esx1", HostKind.Physical);
        var esx2 = await atlas.Host("esx2", HostKind.Physical);
        await atlas.Join(esx1, vsan);
        await atlas.Join(esx2, vsan);
        var vm = await atlas.Host("tms", HostKind.Virtual, runsOn: vsan);
        var app = await atlas.Application("Dispatch app", null, "1.0", vm);
        var system = await atlas.Operations();
        var haul = await atlas.Process("Cluster haul", "Transport");
        await atlas.Need(haul, system);

        // a dry run writes neither the Cluster's items nor an impact, and says so
        await atlas.Sync(glpi, dryRun: true);
        Assert.Contains(await atlas.Links(atlas.Name(esx1)), l => l.Status == GlpiStatus.Differs);

        await atlas.Sync(glpi, dryRun: false);

        var cluster = await Item(GlpiMappings.Cluster, "Management/Cluster", "Host", vsan.Value);
        Assert.Equal((atlas.Name(vsan), "Virtualization cluster"), ((string?)cluster["name"], (string?)cluster["type"]?["name"]));
        var clusterId = (long)cluster["id"]!;
        var computer1 = (long)(await Item(GlpiMappings.Computer, "Assets/Computer", "Host", esx1.Value))["id"]!;
        var computer2 = (long)(await Item(GlpiMappings.Computer, "Assets/Computer", "Host", esx2.Value))["id"]!;
        var vmComputer = (long)(await Item(GlpiMappings.Computer, "Assets/Computer", "Host", vm.Value))["id"]!;
        var members = (await glpi.Client.ListItems($"Cluster/{clusterId}/Item_Cluster", Cancel))
            .Select(i => ((string)i!["itemtype"]!, (long)i["items_id"]!)).Order().ToList();
        // GLPI's ids follow the order the hosts are written in, which is no order of the test's
        Assert.Equal(new[] { (GlpiMappings.Computer, computer1), (GlpiMappings.Computer, computer2) }.Order(), members);

        // the owner's question: if this ESX server fails, which machines and processes are affected (HA and vMotion aside)
        var process = (long)(await Item(GlpiMappings.Process, "Assets/Custom/Process", "BusinessProcess", haul.Value))["id"]!;
        var relations = await Impacts();
        Assert.Contains((GlpiMappings.Computer, computer1, GlpiMappings.Cluster, clusterId), relations);
        Assert.Contains((GlpiMappings.Cluster, clusterId, GlpiMappings.Computer, vmComputer), relations);
        Assert.Contains((GlpiMappings.Computer, vmComputer), Affected(relations, (GlpiMappings.Computer, computer2)));
        Assert.Contains((GlpiMappings.Process, process), Affected(relations, (GlpiMappings.Computer, computer1)));
        Assert.Contains((GlpiMappings.Process, process), Affected(relations, (GlpiMappings.Computer, computer2)));
        // the per-server virtualization list is not used for a machine on a cluster
        Assert.Empty(await glpi.Client.List($"Assets/Computer/{computer1}/VirtualMachine", Cancel));

        // a second run adds nothing, and a server that leaves stays an item and a source in GLPI (added once, never removed)
        var events = atlas.Events;
        var count = relations.Count;
        await atlas.Sync(glpi, dryRun: false);
        Assert.Equal(events, atlas.Events);
        Assert.Equal(count, (await Impacts()).Count);
        Assert.Equal(2, (await glpi.Client.ListItems($"Cluster/{clusterId}/Item_Cluster", Cancel)).Count);
    }

    [Fact]
    public async Task A_clusters_vCenter_is_named_on_its_Cluster_and_affects_it_in_impact_analysis()
    {
        var atlas = await Organisation.Start();
        var vsan = await atlas.Host("vsan-managed", HostKind.Cluster);
        var vcsa = await atlas.Host("vcsa", HostKind.Virtual, runsOn: vsan);
        var vcenter = await atlas.Application("vCenter Server", "VMware", "8.0", vcsa);
        await atlas.Manage(vsan, vcenter);

        await atlas.Sync(glpi, dryRun: false);

        var cluster = await Item(GlpiMappings.Cluster, "Management/Cluster", "Host", vsan.Value);
        Assert.EndsWith($"Managed by: {atlas.Name(vcenter)}", (string?)cluster["comment"], StringComparison.Ordinal);
        var software = (long)(await Item(GlpiMappings.Software, "Assets/Software", "Application", vcenter.Value))["id"]!;
        Assert.Contains((GlpiMappings.Software, software, GlpiMappings.Cluster, (long)cluster["id"]!), await Impacts());
    }

    [Fact]
    public async Task The_frameworks_an_application_is_built_on_end_its_Softwares_comment()
    {
        var atlas = await Organisation.Start();
        var net = await atlas.Framework(".NET 8", FrameworkFamily.DotNet);
        var node = await atlas.Framework("Node.js 22", FrameworkFamily.NodeJs);
        var app = await atlas.Application("Portal", null, "2.0");
        await atlas.BuiltOn(app, net, node);

        await atlas.Sync(glpi, dryRun: false);

        var software = await Item(GlpiMappings.Software, "Assets/Software", "Application", app.Value);
        Assert.EndsWith($"Built on: {atlas.Name(net)}, {atlas.Name(node)}", (string?)software["comment"], StringComparison.Ordinal);
    }

    [Fact]
    public void An_applications_frameworks_are_named_in_its_comment_before_its_state()
    {
        var team = Guid.NewGuid();
        var net = Guid.NewGuid();
        var php = Guid.NewGuid();
        var names = new Dictionary<Guid, string> { [net] = ".NET 8", [php] = "PHP 8.3" };
        var planned = new GlpiApplicationsRow(Guid.NewGuid(), "Portal", Guid.NewGuid(), null, null, null, [], [php, net], team, "Customers.", ApplicationState.Planned);
        var plain = new GlpiApplicationsRow(Guid.NewGuid(), "Tool", Guid.NewGuid(), null, null, null, [], [], team, null, ApplicationState.InUse);

        var items = GlpiMappings.Items([], [], [], applications: [planned, plain], frameworkNames: names);

        Assert.Equal($"Customers.\n\nBuilt on: .NET 8, PHP 8.3\n\n{GlpiMappings.PlannedLine}",
            (string?)items.Single(i => i.Key == GlpiMappings.Key("Application", planned.Id)).Fields["comment"]);
        Assert.Equal("", (string?)items.Single(i => i.Key == GlpiMappings.Key("Application", plain.Id)).Fields["comment"]);
    }

    [Fact]
    public void A_service_account_says_where_it_lives_and_how_it_is_rotated_and_affects_the_applications_that_run_as_it()
    {
        var team = Guid.NewGuid();
        var app = new GlpiApplicationsRow(Guid.NewGuid(), "Backup server", Guid.NewGuid(), null, null, null, [], [], team, null, ApplicationState.InUse);
        var gone = Guid.NewGuid();
        var byHand = new GlpiAccountsRow(Guid.NewGuid(), "svc-backup", null, AccountKind.AdService, AccountDirectory.ActiveDirectory, null, team,
            [app.Id, gone], false, 180, new DateOnly(2026, 12, 14), "Runs the nightly backup.", AccountState.Active);
        var api = new GlpiAccountsRow(Guid.NewGuid(), "api-glpi-sync", null, AccountKind.ApiUser, AccountDirectory.InSystem, "GLPI", null,
            [], true, null, null, null, AccountState.Retired);

        var items = GlpiMappings.Items([], [], [], applications: [app], accounts: [byHand, api]);

        var account = items.Single(i => i.Key == GlpiMappings.Key("Account", byHand.Id));
        Assert.Equal((GlpiMappings.AccountAsset, "Assets/Custom/Account"), (account.Type, account.Route));
        Assert.Equal("Runs the nightly backup.\n\nLives in: Active Directory\nRotation: every 180 days, last on 2026-12-14", (string?)account.Fields["comment"]);
        Assert.Equal([GlpiMappings.Key("Application", app.Id)], account.Impacts);
        Assert.Contains(account.Vocabulary, t => t.Field == "type" && t.Name == "AD service account");
        Assert.Contains(account.Vocabulary, t => t.Field == "status" && t.Name == GlpiMappings.Operational);
        // after the application it affects
        Assert.True(items.ToList().FindIndex(i => i.Key == account.Key) > items.ToList().FindIndex(i => i.Key == GlpiMappings.Key("Application", app.Id)));
        var retired = items.Single(i => i.Key == GlpiMappings.Key("Account", api.Id));
        Assert.Equal("Lives in: GLPI\nRotation: automatic", (string?)retired.Fields["comment"]);
        Assert.Contains(retired.Vocabulary, t => t.Field == "status" && t.Name == GlpiMappings.Decommissioned);
        Assert.Null(retired.Impacts);
        Assert.Empty(retired.References);
    }

    [Fact]
    public async Task A_service_account_is_an_Account_in_GLPI_that_affects_the_software_running_as_it()
    {
        var atlas = await Organisation.Start();
        var app = await atlas.Application("Backup", null, null);
        var account = await atlas.Account("gmsa-backup", app);

        await atlas.Sync(glpi, dryRun: false);

        var item = await Item(GlpiMappings.AccountAsset, "Assets/Custom/Account", "Account", account.Value);
        Assert.Equal(("gMSA", "Operational"), ((string?)item["type"]?["name"], (string?)item["status"]?["name"]));
        Assert.Equal("Lives in: Active Directory\nRotation: automatic", (string?)item["comment"]);
        var software = (long)(await Item(GlpiMappings.Software, "Assets/Software", "Application", app.Value))["id"]!;
        var relations = await Impacts();
        Assert.Contains((GlpiMappings.AccountAsset, (long)item["id"]!, GlpiMappings.Software, software), relations);

        var events = atlas.Events;
        var count = relations.Count;
        await atlas.Sync(glpi, dryRun: false);
        Assert.Equal(events, atlas.Events);
        Assert.Equal(count, (await Impacts()).Count);

        // retired: Decommissioned, and the relation it wrote goes (D-77)
        await atlas.Retire(account);
        await atlas.Sync(glpi, dryRun: false);
        item = await Item(GlpiMappings.AccountAsset, "Assets/Custom/Account", "Account", account.Value);
        Assert.Equal("Decommissioned", (string?)item["status"]?["name"]);
        Assert.DoesNotContain((GlpiMappings.AccountAsset, (long)item["id"]!, GlpiMappings.Software, software), await Impacts());
    }

    [Fact]
    public void An_assets_type_name_is_GLPIs_type_and_its_kind_without_one()
    {
        var team = Guid.NewGuid();
        var vmware = Guid.NewGuid();
        var core = Guid.NewGuid();
        var gmsa = Guid.NewGuid();
        var typed = new GlpiHostsRow(Guid.NewGuid(), "tms-app-01", vmware, HostKind.Virtual, null, null, null, null, [], team, null, null, HostState.InUse);
        var plain = new GlpiHostsRow(Guid.NewGuid(), "tms-app-02", null, HostKind.Virtual, null, null, null, null, [], team, null, null, HostState.InUse);
        var sw = new GlpiEquipmentRow(Guid.NewGuid(), "core-sw", core, EquipmentKind.Switch, null, null, null, null, [], null, team, null, EquipmentState.InUse);
        var account = new GlpiAccountsRow(Guid.NewGuid(), "gmsa-tms$", gmsa, AccountKind.Gmsa, AccountDirectory.ActiveDirectory, null, team, [], true, null, null, null, AccountState.Active);

        var items = GlpiMappings.Items([], [], [], hosts: [typed, plain], equipment: [sw], accounts: [account],
            typeNames: new Dictionary<Guid, string> { [vmware] = "VMware VM", [core] = "Core switch", [gmsa] = "gMSA for services" });

        string? TypeOf(string key) => items.Single(i => i.Key == key).Vocabulary.Single(t => t.Field == "type").Name;
        Assert.Equal("VMware VM", TypeOf(GlpiMappings.Key("Host", typed.Id)));
        Assert.Equal("Virtual machine", TypeOf(GlpiMappings.Key("Host", plain.Id)));
        Assert.Equal("Core switch", TypeOf(GlpiMappings.Key("Equipment", sw.Id)));
        Assert.Equal("gMSA for services", TypeOf(GlpiMappings.Key("Account", account.Id)));
        // the GLPI class is still the kind's
        Assert.Equal(GlpiMappings.Computer, items.Single(i => i.Key == GlpiMappings.Key("Host", typed.Id)).Type);
        Assert.Equal(GlpiMappings.NetworkEquipment, items.Single(i => i.Key == GlpiMappings.Key("Equipment", sw.Id)).Type);
    }

    [Fact]
    public async Task A_hosts_type_is_its_computer_type_in_GLPI()
    {
        var atlas = await Organisation.Start();
        var server = await atlas.Host("typed-server", HostKind.Physical);
        await atlas.Typed(server, "Rack server", HostKind.Physical);

        await atlas.Sync(glpi, dryRun: false);

        var computer = await Item(GlpiMappings.Computer, "Assets/Computer", "Host", server.Value);
        Assert.StartsWith("Rack server", (string?)computer["type"]?["name"], StringComparison.Ordinal);
        var events = atlas.Events;
        await atlas.Sync(glpi, dryRun: false);
        Assert.Equal(events, atlas.Events);
    }

    // D-92: the database engine chosen from the frameworks is the instance's version; the technology text only until then
    [Fact]
    public void A_databases_engine_is_its_instances_version_in_GLPI()
    {
        var host = Guid.NewGuid();
        var pg16 = Guid.NewGuid();
        var db = new GlpiDataStoresRow(Guid.NewGuid(), "History", Guid.NewGuid(), StoreKind.Database, "Postgres", pg16, [host], Guid.NewGuid(), null, DataStoreState.InUse);
        var noted = db with { Engine = null };

        var named = Assert.Single(GlpiMappings.Items([], [], [], dataStores: [db], frameworkNames: new Dictionary<Guid, string> { [pg16] = "PostgreSQL 16" }),
            i => i.Type == GlpiMappings.DatabaseInstance);
        var asText = Assert.Single(GlpiMappings.Items([], [], [], dataStores: [noted]), i => i.Type == GlpiMappings.DatabaseInstance);

        Assert.Equal(("PostgreSQL 16", "Postgres"), ((string?)named.Fields["version"], (string?)asText.Fields["version"]));
    }

    [Fact]
    public void An_interface_names_its_ends_and_sits_in_the_impact_chain_between_them()
    {
        var team = Guid.NewGuid();
        var host = Guid.NewGuid();
        var sensor = new GlpiDevicesRow(Guid.NewGuid(), "Probe", Guid.NewGuid(), DeviceKind.Sensor, null, null, null, null, team, null, DeviceState.InUse);
        var app = new GlpiApplicationsRow(Guid.NewGuid(), "Monitoring", Guid.NewGuid(), null, null, null, [host], [], team, null, ApplicationState.InUse);
        var db = new GlpiDataStoresRow(Guid.NewGuid(), "History", Guid.NewGuid(), StoreKind.Database, "PostgreSQL 16", null, [host], team, null, DataStoreState.InUse);
        var readings = Guid.NewGuid();
        GlpiInterfacesRow Row(string name, Guid? fromDevice, Guid? fromApp, Guid? toApp, Guid? toStore, string? toExternal,
            TransferKind kind = TransferKind.Automatic, InterfaceState state = InterfaceState.Active) =>
            new(Guid.NewGuid(), name, kind, fromDevice, fromApp, null, null, null, toApp, toStore, toExternal,
                kind == TransferKind.Automatic ? "MQTT" : null, kind == TransferKind.Automatic ? "8883/tcp" : null, "Readings.", [readings],
                kind == TransferKind.Automatic ? null : team, null, kind == TransferKind.Automatic ? null : TransferFrequency.Monthly, team, state);
        var toApp = Row("Probe to monitoring", sensor.Id, null, app.Id, null, null);
        var toDb = Row("Monitoring to history", null, app.Id, null, db.Id, null);
        var upload = Row("Report to the authority", null, app.Id, null, null, "Authority portal", TransferKind.FileTransfer);
        var retired = Row("Old feed", sensor.Id, null, app.Id, null, null, state: InterfaceState.Retired);

        var items = GlpiMappings.Items([], [], [new GlpiTeamsRow(team, "Warehouse IT", null, null, TeamState.Active)], devices: [sensor],
            applications: [app], dataStores: [db], interfaces: [toApp, toDb, upload, retired],
            dataCategoryNames: new Dictionary<Guid, string> { [readings] = "Temperature readings" });

        GlpiItem Of(GlpiInterfacesRow r) => items.Single(i => i.Key == GlpiMappings.Key("Interface", r.Id));
        var first = Of(toApp);
        Assert.Equal((GlpiMappings.InterfaceAsset, "Assets/Custom/Interface"), (first.Type, first.Route));
        Assert.Equal("Readings.\n\nFrom: Probe\nTo: Monitoring\nProtocol: MQTT, ports 8883/tcp\nCarries: Temperature readings", (string?)first.Fields["comment"]);
        Assert.Equal([GlpiMappings.Key("Device", sensor.Id)], first.ImpactedBy);
        Assert.Equal([GlpiMappings.Key("Application", app.Id)], first.Impacts);
        Assert.Contains(first.Vocabulary, t => t.Field == "type" && t.Name == "Automatic");
        // a database's GLPI items are its instances on each host
        Assert.Equal([$"{GlpiMappings.Key("DataStore", db.Id)}/{GlpiMappings.Key("Host", host)}"], Of(toDb).Impacts);
        // an end outside Atlas has no GLPI item: only the comment names it
        var manual = Of(upload);
        Assert.Null(manual.Impacts);
        Assert.Equal("Readings.\n\nFrom: Monitoring\nTo: Authority portal (external)\nCarries: Temperature readings\nPerformed by: Warehouse IT, monthly",
            (string?)manual.Fields["comment"]);
        Assert.Contains(manual.Vocabulary, t => t.Field == "type" && t.Name == "Manual file transfer");
        // retired: Decommissioned, in no impact chain
        Assert.Null(Of(retired).Impacts);
        Assert.Null(Of(retired).ImpactedBy);
        Assert.Contains(Of(retired).Vocabulary, t => t.Field == "status" && t.Name == GlpiMappings.Decommissioned);
    }

    [Fact]
    public async Task An_interface_is_an_Interface_in_GLPI_between_the_items_at_its_ends()
    {
        var atlas = await Organisation.Start();
        var probe = await atlas.Device("probe", DeviceKind.Sensor);
        var app = await atlas.Application("Monitoring", null, null);
        var feed = await atlas.Interface("Probe feed", fromDevice: probe, toApplication: app);
        var upload = await atlas.Interface("Authority upload", fromApplication: app, toExternal: "Authority portal");

        await atlas.Sync(glpi, dryRun: false);

        var item = await Item(GlpiMappings.InterfaceAsset, "Assets/Custom/Interface", "Interface", feed.Value);
        Assert.Equal(("Automatic", "Operational"), ((string?)item["type"]?["name"], (string?)item["status"]?["name"]));
        var id = (long)item["id"]!;
        var peripheral = (long)(await Item(GlpiMappings.Peripheral, "Assets/Peripheral", "Device", probe.Value))["id"]!;
        var software = (long)(await Item(GlpiMappings.Software, "Assets/Software", "Application", app.Value))["id"]!;
        var relations = await Impacts();
        Assert.Contains((GlpiMappings.Peripheral, peripheral, GlpiMappings.InterfaceAsset, id), relations);
        Assert.Contains((GlpiMappings.InterfaceAsset, id, GlpiMappings.Software, software), relations);
        // the owner's question: if the probe fails, what is affected, through the interface
        Assert.Contains((GlpiMappings.Software, software), Affected(relations, (GlpiMappings.Peripheral, peripheral)));
        var manual = await Item(GlpiMappings.InterfaceAsset, "Assets/Custom/Interface", "Interface", upload.Value);
        Assert.Equal("Manual file transfer", (string?)manual["type"]?["name"]);
        Assert.Contains("To: Authority portal (external)", (string?)manual["comment"], StringComparison.Ordinal);
        Assert.DoesNotContain(relations, r => r.Item1 == GlpiMappings.InterfaceAsset && r.Item2 == (long)manual["id"]!);

        var events = atlas.Events;
        var count = relations.Count;
        await atlas.Sync(glpi, dryRun: false);
        Assert.Equal(events, atlas.Events);
        Assert.Equal(count, (await Impacts()).Count);

        // retired: Decommissioned, and the relations it wrote go (D-77)
        await atlas.Retire(feed);
        await atlas.Sync(glpi, dryRun: false);
        item = await Item(GlpiMappings.InterfaceAsset, "Assets/Custom/Interface", "Interface", feed.Value);
        Assert.Equal("Decommissioned", (string?)item["status"]?["name"]);
        var after = await Impacts();
        Assert.DoesNotContain((GlpiMappings.Peripheral, peripheral, GlpiMappings.InterfaceAsset, id), after);
        Assert.DoesNotContain((GlpiMappings.InterfaceAsset, id, GlpiMappings.Software, software), after);
    }

    [Fact]
    public async Task Equipment_takes_GLPIs_types_and_affects_what_depends_on_it_down_to_the_host()
    {
        var atlas = await Organisation.Start();
        var ups = await atlas.Equipment("ups", EquipmentKind.Ups);
        var pdu = await atlas.Equipment("pdu", EquipmentKind.Pdu, ups);
        var sw = await atlas.Equipment("core-sw", EquipmentKind.Switch, pdu);
        var esx = await atlas.Host("esx-dep", HostKind.Physical);
        await atlas.DependsOn(esx, sw, pdu);

        await atlas.Sync(glpi, dryRun: false);

        var upsItem = await Item(GlpiMappings.EquipmentAsset, "Assets/Custom/Equipment", "Equipment", ups.Value);
        Assert.Equal(("UPS", "Operational", "APC"), ((string?)upsItem["type"]?["name"], (string?)upsItem["status"]?["name"], (string?)upsItem["manufacturer"]?["name"]));
        Assert.Equal("Model: Smart-UPS", (string?)upsItem["comment"]);
        var pduItem = await Item(GlpiMappings.Pdu, "Assets/PDU", "Equipment", pdu.Value);
        Assert.Equal("Operational", (string?)pduItem["state"]?["name"]);
        var swItem = await Item(GlpiMappings.NetworkEquipment, "Assets/NetworkEquipment", "Equipment", sw.Value);
        Assert.Equal(("Network switch", "Operational"), ((string?)swItem["type"]?["name"], (string?)swItem["status"]?["name"]));
        var computer = (long)(await Item(GlpiMappings.Computer, "Assets/Computer", "Host", esx.Value))["id"]!;

        // the owner's question: if the UPS fails, what is affected, down to the host
        var relations = await Impacts();
        Assert.Contains((GlpiMappings.Pdu, (long)pduItem["id"]!, GlpiMappings.Computer, computer), relations);
        Assert.Contains((GlpiMappings.Computer, computer), Affected(relations, (GlpiMappings.EquipmentAsset, (long)upsItem["id"]!)));
        Assert.Contains((GlpiMappings.NetworkEquipment, (long)swItem["id"]!), Affected(relations, (GlpiMappings.EquipmentAsset, (long)upsItem["id"]!)));

        var events = atlas.Events;
        var count = relations.Count;
        await atlas.Sync(glpi, dryRun: false);
        Assert.Equal(events, atlas.Events);
        Assert.Equal(count, (await Impacts()).Count);
    }

    [Fact]
    public void Both_of_a_redundant_pair_name_the_other_in_their_comment()
    {
        var team = Guid.NewGuid();
        var b = new GlpiEquipmentRow(Guid.NewGuid(), "pdu-b", null, EquipmentKind.Pdu, null, null, "AP8959", null, [], null, team, null, EquipmentState.InUse);
        var a = new GlpiEquipmentRow(Guid.NewGuid(), "pdu-a", null, EquipmentKind.Pdu, null, null, null, null, [], b.Id, team, null, EquipmentState.InUse);
        var single = new GlpiEquipmentRow(Guid.NewGuid(), "ups", null, EquipmentKind.Ups, null, null, null, null, [], null, team, null, EquipmentState.InUse);

        var items = GlpiMappings.Items([], [], [], equipment: [a, b, single]);

        string? Comment(GlpiEquipmentRow e) => (string?)items.Single(i => i.Key == GlpiMappings.Key("Equipment", e.Id)).Fields["comment"];
        Assert.Equal("Redundant with: pdu-b", Comment(a));
        Assert.Equal("Model: AP8959\n\nRedundant with: pdu-a", Comment(b));
        Assert.Equal("", Comment(single));
    }

    [Fact]
    public async Task A_rack_becomes_a_GLPI_Rack_at_its_rooms_Location_and_what_stands_in_it_names_it()
    {
        var atlas = await Organisation.Start();
        var site = await atlas.Site("Rack site");
        var room = await atlas.Space(site, $"Server room {Guid.NewGuid():N}"[..20]);
        var rack = await atlas.Rack(room, $"Rack A01 {Guid.NewGuid():N}"[..17]);
        var esx = await atlas.Host("esx-rack", HostKind.Physical, space: rack);
        var pdu = await atlas.EquipmentIn(rack, "pdu-rack", EquipmentKind.Pdu);

        await atlas.Sync(glpi, dryRun: false);

        var roomLocation = (long)(await Item(GlpiMappings.Location, "Dropdowns/Location", "Space", room.Value))["id"]!;
        var glpiRack = await Item(GlpiMappings.Rack, "Assets/Rack", "Space", rack.Value);
        Assert.Equal((atlas.Name(rack), roomLocation, "Operational"),
            ((string?)glpiRack["name"], (long?)glpiRack["location"]?["id"], (string?)glpiRack["state"]?["name"]));
        var computer = await Item(GlpiMappings.Computer, "Assets/Computer", "Host", esx.Value);
        Assert.Equal(roomLocation, (long?)computer["location"]?["id"]);
        Assert.EndsWith($"Rack: {atlas.Name(rack)}", (string?)computer["comment"], StringComparison.Ordinal);
        var pduItem = await Item(GlpiMappings.Pdu, "Assets/PDU", "Equipment", pdu.Value);
        Assert.Equal(roomLocation, (long?)pduItem["location"]?["id"]);
        // nothing is placed in the rack: GLPI's Item_Rack needs a position in units, which Atlas doesn't record
        Assert.Empty(await glpi.Client.ListItems($"Rack/{(long)glpiRack["id"]!}/Item_Rack", Cancel));

        var events = atlas.Events;
        await atlas.Sync(glpi, dryRun: false);
        Assert.Equal(events, atlas.Events);
    }

    [Fact]
    public async Task A_segment_becomes_a_VLAN_and_an_IP_network_and_a_link_a_cable_between_two_connected_ports()
    {
        // D-97: GLPI 12.0.3 has a newer-API route for a Cable only; the VLAN, the IP network and the ports go through the older API
        var atlas = await Organisation.Start();
        var net = $"10.{Random.Shared.Next(1, 255)}.{Random.Shared.Next(0, 255)}";
        var srv = await atlas.Segment("SRV", 20, $"{net}.0/24", $"{net}.1");
        var mgmt = await atlas.Segment("MGMT", 10, null, null);
        var sw = await atlas.Equipment("core-sw", EquipmentKind.Switch);
        var esx = await atlas.Host("esx-net", HostKind.Physical);
        var link = await atlas.Connect(sw, "Te1/0/1", esx, "vmnic0", PortMode.Trunk, srv, mgmt);

        await atlas.Sync(glpi, dryRun: false);

        var vlanId = Assert.Single(await glpi.Client.FindByAtlasId(GlpiMappings.Vlan, GlpiMappings.AtlasId(GlpiMappings.Key("Segment", srv.Value)), Cancel));
        var vlan = await glpi.Client.GetItem(GlpiMappings.Vlan, vlanId, Cancel);
        Assert.Equal((atlas.Name(srv), 20L), ((string?)vlan["name"], (long?)vlan["tag"]));
        Assert.Matches("^Zone: Server [0-9a-f]{6} \\(trust high\\)$", (string?)vlan["comment"]);
        var networkId = Assert.Single(await glpi.Client.FindByAtlasId(GlpiMappings.IpNetwork, GlpiMappings.AtlasId($"{GlpiMappings.Key("Segment", srv.Value)}/IPNetwork"), Cancel));
        var network = await glpi.Client.GetItem(GlpiMappings.IpNetwork, networkId, Cancel);
        Assert.Equal(($"{net}.0", "255.255.255.0", $"{net}.1"), ((string?)network["address"], (string?)network["netmask"], (string?)network["gateway"]));
        // a segment without a subnet is a VLAN only
        Assert.Empty(await glpi.Client.FindByAtlasId(GlpiMappings.IpNetwork, GlpiMappings.AtlasId($"{GlpiMappings.Key("Segment", mgmt.Value)}/IPNetwork"), Cancel));

        var switchId = (long)(await Item(GlpiMappings.NetworkEquipment, "Assets/NetworkEquipment", "Equipment", sw.Value))["id"]!;
        var computerId = (long)(await Item(GlpiMappings.Computer, "Assets/Computer", "Host", esx.Value))["id"]!;
        var cable = await Item(GlpiMappings.Cable, "Assets/Cable", "NetworkLink", link.Value);
        Assert.Equal((atlas.Name(link), "NetworkEquipment", switchId, "Computer", computerId),
            ((string?)cable["name"], (string?)cable["itemtype_endpoint_a"], (long?)cable["items_id_endpoint_a"], (string?)cable["itemtype_endpoint_b"], (long?)cable["items_id_endpoint_b"]));
        Assert.Contains("10 Gbit/s, trunk: ", (string?)cable["comment"], StringComparison.Ordinal);

        async Task<(long Id, JsonObject Port)> Port(string end)
        {
            var id = Assert.Single(await glpi.Client.FindByAtlasId(GlpiMappings.NetworkPort, GlpiMappings.AtlasId($"{GlpiMappings.Key("NetworkLink", link.Value)}/{end}"), Cancel));
            return (id, await glpi.Client.GetItem(GlpiMappings.NetworkPort, id, Cancel));
        }
        var (fromId, from) = await Port("from");
        var (toId, to) = await Port("to");
        Assert.Equal(("Te1/0/1", "NetworkEquipment", switchId), ((string?)from["name"], (string?)from["itemtype"], (long?)from["items_id"]));
        Assert.Equal(("vmnic0", "Computer", computerId), ((string?)to["name"], (string?)to["itemtype"], (long?)to["items_id"]));
        Assert.Equal(10_000L, (long?)(await glpi.Client.ListItems($"NetworkPort/{fromId}/NetworkPortEthernet", Cancel)).Single()?["speed"]);
        var vlans = await glpi.Client.ListItems($"NetworkPort_Vlan?searchText[networkports_id]=^{fromId}$", Cancel);
        Assert.Equal(2, vlans.Count);
        Assert.All(vlans, v => Assert.Equal(1L, (long?)v?["tagged"]));
        async Task<JsonArray> Connections() => await glpi.Client.ListItems($"NetworkPort_NetworkPort?searchText[networkports_id_1]=^{fromId}$", Cancel);
        Assert.Equal(toId, (long?)Assert.Single(await Connections())?["networkports_id_2"]);

        // in sync: a second run records nothing new
        var events = atlas.Events;
        await atlas.Sync(glpi, dryRun: false);
        Assert.Equal(events, atlas.Events);

        // a removed link: its ports are disconnected, the cable's comment says it ended
        await atlas.Remove(link);
        await atlas.Sync(glpi, dryRun: false);
        Assert.Empty(await Connections());
        Assert.EndsWith(GlpiMappings.Ended, (string?)(await Item(GlpiMappings.Cable, "Assets/Cable", "NetworkLink", link.Value))["comment"], StringComparison.Ordinal);
    }

    [Fact]
    public void A_link_is_a_cable_and_two_ports_with_the_VLANs_tagged_on_a_trunk()
    {
        var sw = Guid.NewGuid();
        var host = Guid.NewGuid();
        var srv = new GlpiSegmentsRow(Guid.NewGuid(), "HAM-SRV", Guid.NewGuid(), null, 20, "10.10.20.0/24", "10.10.20.1", null, SegmentState.Active);
        var vpc = new GlpiSegmentsRow(Guid.NewGuid(), "AWS-VPC", Guid.NewGuid(), null, null, "10.50.0.0/16", null, null, SegmentState.Active);
        GlpiNetworkLinksRow Link(PortMode mode, NetworkLinkState state = NetworkLinkState.Active) =>
            new(Guid.NewGuid(), "C-1", sw, "Te1/0/1", null, host, null, "vmnic0", LinkSpeed.Gbit10, mode, [srv.Id, vpc.Id], LinkPurpose.Edge, null, null, state);

        // a cloud subnet has no VLAN, only an IP network
        Assert.Equal([GlpiMappings.Vlan, GlpiMappings.IpNetwork], GlpiMappings.Segment(srv, "Server (trust high)", "HAM").Select(i => i.Type));
        Assert.Equal([GlpiMappings.IpNetwork], GlpiMappings.Segment(vpc, "Cloud (trust medium)", null).Select(i => i.Type));

        var trunk = GlpiMappings.Link(Link(PortMode.Trunk), "ham-core-sw-01", "ham-esx-01", "C-2", ["HAM-SRV (20)", "AWS-VPC"], [GlpiMappings.Key("Segment", srv.Id)]).ToList();
        Assert.Equal([GlpiMappings.Cable, GlpiMappings.NetworkPort, GlpiMappings.NetworkPort], trunk.Select(i => i.Type));
        Assert.Equal("From: ham-core-sw-01 Te1/0/1\nTo: ham-esx-01 vmnic0\n10 Gbit/s, trunk: HAM-SRV (20), AWS-VPC\nPurpose: edge\nRedundant with: C-2",
            (string?)trunk[0].Fields["comment"]);
        Assert.Equal([GlpiMappings.Key("Equipment", sw), GlpiMappings.Key("Host", host)], trunk[0].References.Select(r => r.Key));
        Assert.All(trunk.Skip(1), port => Assert.Equal([new GlpiPortVlan(GlpiMappings.Key("Segment", srv.Id), true)], port.PortVlans));
        Assert.Equal(10_000, trunk[1].PortSpeed);
        Assert.Null(trunk[1].Connection);
        Assert.Equal(new GlpiConnection($"{trunk[0].Key}/from", true), trunk[2].Connection);
        // an access port's VLAN is untagged; a removed link's ports are disconnected
        var access = GlpiMappings.Link(Link(PortMode.Access, NetworkLinkState.Removed), "sw", "esx", null, [], [GlpiMappings.Key("Segment", srv.Id)]).ToList();
        Assert.False(access[1].PortVlans![0].Tagged);
        Assert.False(access[2].Connection!.Connected);
        Assert.EndsWith(GlpiMappings.Ended, (string?)access[0].Fields["comment"], StringComparison.Ordinal);
    }

    [Theory]
    [InlineData("10.10.20.0", "255.255.255.0", "10.10.20.0/24")]
    [InlineData("2001:db8:10::", "ffff:ffff:ffff:ffff::", "2001:db8:10::/64")]
    [InlineData(null, null, null)]
    public void An_IP_network_is_compared_in_CIDR_notation(string? address, string? netmask, string? cidr)
    {
        Assert.Equal(cidr, GlpiMappings.Cidr(address, netmask));
        if (cidr is not null)
            Assert.Equal(cidr, GlpiMappings.Cidr(cidr.ToUpperInvariant()));
    }

    [Fact]
    public void Equipment_comes_before_what_depends_on_it_and_affects_it()
    {
        var team = Guid.NewGuid();
        GlpiEquipmentRow Row(string name, EquipmentKind kind, params Guid[] on) =>
            new(Guid.NewGuid(), name, null, kind, null, null, null, null, on, null, team, null, EquipmentState.InUse);
        var ups = Row("ups", EquipmentKind.Ups);
        var pdu = Row("pdu", EquipmentKind.Pdu, ups.Id);
        var sw = Row("sw", EquipmentKind.Firewall, pdu.Id);
        var host = new GlpiHostsRow(Guid.NewGuid(), "esx", null, HostKind.Physical, null, null, null, null, [sw.Id], team, null, null, HostState.InUse);

        var items = GlpiMappings.Items([], [], [], hosts: [host], equipment: [sw, pdu, ups]);

        var keys = items.Select(i => i.Key).ToList();
        Assert.True(keys.IndexOf(GlpiMappings.Key("Equipment", ups.Id)) < keys.IndexOf(GlpiMappings.Key("Equipment", pdu.Id)));
        Assert.True(keys.IndexOf(GlpiMappings.Key("Equipment", pdu.Id)) < keys.IndexOf(GlpiMappings.Key("Equipment", sw.Id)));
        Assert.True(keys.IndexOf(GlpiMappings.Key("Equipment", sw.Id)) < keys.IndexOf(GlpiMappings.Key("Host", host.Id)));
        Assert.Equal([GlpiMappings.Key("Equipment", sw.Id)], items.Single(i => i.Key == GlpiMappings.Key("Host", host.Id)).ImpactedBy);
        Assert.Equal([GlpiMappings.Key("Equipment", ups.Id)], items.Single(i => i.Key == GlpiMappings.Key("Equipment", pdu.Id)).ImpactedBy);
        Assert.Equal((GlpiMappings.Pdu, null), (items.Single(i => i.Key == GlpiMappings.Key("Equipment", pdu.Id)).Type,
            items.Single(i => i.Key == GlpiMappings.Key("Equipment", pdu.Id)).Vocabulary.FirstOrDefault(t => t.Field == "type")));
        Assert.Equal((GlpiMappings.NetworkEquipment, "Firewall"), (items.Single(i => i.Key == GlpiMappings.Key("Equipment", sw.Id)).Type,
            items.Single(i => i.Key == GlpiMappings.Key("Equipment", sw.Id)).Vocabulary.Single(t => t.Field == "type").Name));
        Assert.Equal("state", items.Single(i => i.Key == GlpiMappings.Key("Equipment", pdu.Id)).Vocabulary.Single(t => t.Name == GlpiMappings.Operational).Field);
    }

    [Fact]
    public void Clusters_come_first_a_member_is_their_item_and_a_machine_on_one_is_affected_by_it()
    {
        var team = Guid.NewGuid();
        GlpiHostsRow Row(string name, HostKind kind, Guid? runsOn = null, Guid? memberOf = null) =>
            new(Guid.NewGuid(), name, null, kind, null, runsOn, memberOf, null, [], team, null, null, HostState.InUse);
        var esx = Row("esx-01", HostKind.Physical);
        var cluster = Row("vsan", HostKind.Cluster);
        esx = esx with { MemberOf = cluster.Id };
        var vm = Row("vm-01", HostKind.Virtual, runsOn: cluster.Id);
        var onServer = Row("vm-02", HostKind.Virtual, runsOn: esx.Id);
        var notACluster = Row("esx-02", HostKind.Physical, memberOf: esx.Id);

        var items = GlpiMappings.Items([], [], [], hosts: [esx, vm, cluster, onServer, notACluster]);

        var key = GlpiMappings.Key("Host", cluster.Id);
        Assert.Equal(key, items[0].Key);
        Assert.Equal((GlpiMappings.Cluster, "Virtualization cluster"), (items[0].Type, Assert.Single(items[0].Vocabulary, t => t.Field == "type").Name));
        var member = items.Single(i => i.Key == GlpiMappings.Key("Host", esx.Id));
        Assert.Equal(key, member.ClusterKey);
        Assert.Equal([key], member.Impacts);
        Assert.Equal([key], items.Single(i => i.Key == GlpiMappings.Key("Host", vm.Id)).ImpactedBy);
        Assert.Null(items.Single(i => i.Key == GlpiMappings.Key("Host", onServer.Id)).ImpactedBy);
        Assert.Null(items.Single(i => i.Key == GlpiMappings.Key("Host", notACluster.Id)).ClusterKey);
    }

    [Fact]
    public void A_clusters_manager_is_in_its_comment_and_affects_it_and_a_server_names_none()
    {
        var team = Guid.NewGuid();
        var system = Guid.NewGuid();
        var vcenter = new GlpiApplicationsRow(Guid.NewGuid(), "vCenter Server", system, null, null, null, [], [], team, null, ApplicationState.InUse);
        var cluster = new GlpiHostsRow(Guid.NewGuid(), "vsan", null, HostKind.Cluster, null, null, null, vcenter.Id, [], team, null, "Hamburg.", HostState.InUse);
        var server = new GlpiHostsRow(Guid.NewGuid(), "esx-01", null, HostKind.Physical, null, null, null, vcenter.Id, [], team, null, null, HostState.InUse);

        var items = GlpiMappings.Items([], [], [], hosts: [cluster, server], applications: [vcenter]);

        Assert.Equal("Hamburg.\n\nManaged by: vCenter Server", (string?)items.Single(i => i.Key == GlpiMappings.Key("Host", cluster.Id)).Fields["comment"]);
        Assert.Equal("", (string?)items.Single(i => i.Key == GlpiMappings.Key("Host", server.Id)).Fields["comment"]);
        Assert.Equal([GlpiMappings.Key("TechnicalSystem", system), GlpiMappings.Key("Host", cluster.Id)],
            items.Single(i => i.Key == GlpiMappings.Key("Application", vcenter.Id)).Impacts);
    }

    // every impact relation in GLPI, through the older API (the newer one has none)
    private async Task<List<(string, long, string, long)>> Impacts() =>
        [.. (await glpi.Client.ListItems("ImpactRelation?range=0-999999", Cancel)).Select(r => ((string)r!["itemtype_source"]!, (long)r["items_id_source"]!,
            (string)r["itemtype_impacted"]!, (long)r["items_id_impacted"]!))];

    // what an item's failure reaches, following the relations as GLPI's impact graph does
    private static HashSet<(string, long)> Affected(List<(string, long, string, long)> relations, (string, long) start)
    {
        var reached = new HashSet<(string, long)>();
        var next = new Queue<(string, long)>([start]);
        while (next.TryDequeue(out var item))
            foreach (var (st, si, it, ii) in relations)
                if ((st, si) == item && reached.Add((it, ii)))
                    next.Enqueue((it, ii));
        return reached;
    }

    [Fact]
    public async Task Teams_inside_teams_become_a_group_tree()
    {
        var atlas = await Organisation.Start();
        var it = await atlas.FormTeam("IT");
        var operations = await atlas.FormSubTeam(it, "System Operations");
        var infrastructure = await atlas.FormSubTeam(operations, "Infrastructure");

        await atlas.Sync(glpi, dryRun: false);

        var group = await Group(infrastructure);
        Assert.Equal($"{atlas.Name(it)} > {atlas.Name(operations)} > {atlas.Name(infrastructure)}", (string?)group["completename"]);
        Assert.Equal((long)(await Group(operations))["id"]!, (long?)group["parent"]?["id"]);
        Assert.Null((await Group(it))["parent"]);

        var events = atlas.Events;
        await atlas.Sync(glpi, dryRun: false);
        Assert.Equal(events, atlas.Events);
    }

    [Fact]
    public void Parents_come_before_their_teams_and_a_loop_is_placed_all_the_same()
    {
        var it = Guid.NewGuid();
        var operations = Guid.NewGuid();
        var a = Guid.NewGuid();
        var b = Guid.NewGuid();
        GlpiTeamsRow Row(Guid id, string name, Guid? partOf) => new(id, name, partOf, null, TeamState.Active);

        var items = GlpiMappings.Items([], [], [Row(operations, "Ops", it), Row(it, "IT", null), Row(a, "A", b), Row(b, "B", a)]);

        Assert.Equal(["IT", "Ops"], items.Take(2).Select(i => i.Name));
        Assert.Equal(["A", "B"], items.Skip(2).Select(i => i.Name).Order());
    }

    [Fact]
    public async Task Roles_become_groups_under_roles_that_hold_no_items()
    {
        var atlas = await Organisation.Start();
        var dispatcher = await atlas.EstablishOperationalRole("Dispatcher", "Plans the tours.");
        var head = await atlas.EstablishRole("Head of IT", "Answers for IT.");

        await atlas.Sync(glpi, dryRun: false);

        var roles = await glpi.Client.Get($"Administration/Group/{Assert.Single(await glpi.Client.FindByAtlasId(GlpiMappings.Group, GlpiMappings.AtlasId(GlpiMappings.RolesKey), Cancel))}", Cancel);
        Assert.Null(roles["parent"]);
        Assert.False((bool?)roles["may_contain_items"]);
        var group = await Group(dispatcher);
        Assert.Equal($"Roles > {atlas.Name(dispatcher)}", (string?)group["completename"]);
        Assert.False((bool?)group["may_contain_items"]);
        Assert.True((bool?)group["may_contain_users"]);
        Assert.Equal("Operational role. Plans the tours.", (string?)group["comment"]);
        Assert.Equal("Management role. Answers for IT.", (string?)(await Group(head))["comment"]);

        var events = atlas.Events;
        await atlas.Sync(glpi, dryRun: false);
        Assert.Equal(events, atlas.Events);
    }

    [Fact]
    public async Task A_role_group_that_holds_items_again_differs_and_a_retired_role_is_marked()
    {
        var atlas = await Organisation.Start();
        var driver = await atlas.EstablishOperationalRole("Driver", "Drives the tours.");
        await atlas.Sync(glpi, dryRun: false);
        var id = (long)(await Group(driver))["id"]!;
        await glpi.Client.Update($"Administration/Group/{id}", new JsonObject { ["may_contain_items"] = true }, Cancel);

        await atlas.Sync(glpi, dryRun: true);
        var link = (await atlas.Links()).Single(l => l.Name == atlas.Name(driver));
        Assert.Equal(GlpiStatus.Differs, link.Status);
        Assert.Contains("may_contain_items on instead of off", link.Note, StringComparison.Ordinal);

        await atlas.Retire(driver);
        await atlas.Sync(glpi, dryRun: false);
        var group = await Group(driver);
        Assert.False((bool?)group["may_contain_items"]);
        Assert.EndsWith(GlpiMappings.Ended, (string?)group["comment"], StringComparison.Ordinal);
    }

    [Fact]
    public async Task A_role_shows_how_many_hold_it_in_GLPI_and_never_who()
    {
        var atlas = await Organisation.Start();
        var dispatcher = await atlas.EstablishOperationalRole("Dispatcher", "Plans the tours.");

        await atlas.Sync(glpi, dryRun: false);
        Assert.Equal(0, (await atlas.Role(dispatcher)).Holders);

        // GLPI's people put a user into the role's Group (the Super-Admin glpi is user 2)
        var group = (long)(await Group(dispatcher))["id"]!;
        await glpi.Client.AddItem("Group_User", new JsonObject { ["groups_id"] = group, ["users_id"] = 2 }, Cancel);
        await atlas.Sync(glpi, dryRun: true);

        var row = await atlas.Role(dispatcher);
        Assert.Equal(1, row.Holders);
        var events = atlas.Events;
        await atlas.Sync(glpi, dryRun: false);
        Assert.Equal(events, atlas.Events);
    }

    [Fact]
    public async Task A_site_shows_its_open_tickets_in_GLPI_and_not_the_closed_ones()
    {
        var atlas = await Organisation.Start();
        var site = await atlas.Site("Ticket hub");
        await atlas.Sync(glpi, dryRun: false);
        Assert.Equal(0, (await atlas.Link(site)).OpenTickets);

        var location = (long)(await Location(site))["id"]!;
        Task<long> Ticket(string name) => glpi.Client.Create("Assistance/Ticket",
            new JsonObject { ["name"] = name, ["content"] = "From GLPI's service desk.", ["location"] = new JsonObject { ["id"] = location } }, Cancel);
        await Ticket("The gate is stuck");
        var closed = await Ticket("The light is out");
        await glpi.Client.Update($"Assistance/Ticket/{closed}", new JsonObject { ["status"] = 6 }, Cancel);
        await atlas.Sync(glpi, dryRun: true);

        Assert.Equal(1, (await atlas.Link(site)).OpenTickets);
        var events = atlas.Events;
        await atlas.Sync(glpi, dryRun: false);
        Assert.Equal(events, atlas.Events);
    }

    [Fact]
    public void The_group_roles_comes_only_with_roles_and_before_them()
    {
        Assert.DoesNotContain(GlpiMappings.Items([], [], []), i => i.Key == GlpiMappings.RolesKey);

        var driver = Guid.NewGuid();
        var items = GlpiMappings.Items([], [], [], roles: [new GlpiRolesRow(driver, "Driver", RoleKind.Operational, "Drives.", ManagementRoleState.Active)]);

        Assert.Equal([GlpiMappings.RolesKey, GlpiMappings.Key("Role", driver)], items.Select(i => i.Key));
        Assert.Equal(GlpiMappings.RolesKey, items[1].ParentKey);
    }

    private async Task<JsonObject> Group(Id<ManagementRole> role)
    {
        var id = Assert.Single(await glpi.Client.FindByAtlasId(GlpiMappings.Group, GlpiMappings.AtlasId(GlpiMappings.Key("Role", role.Value)), Cancel));
        return await glpi.Client.Get($"Administration/Group/{id}", Cancel);
    }

    private async Task<JsonObject> Group(Id<Team> team)
    {
        var id = Assert.Single(await glpi.Client.FindByAtlasId(GlpiMappings.Group, GlpiMappings.AtlasId(GlpiMappings.Key("Team", team.Value)), Cancel));
        return await glpi.Client.Get($"Administration/Group/{id}", Cancel);
    }

    private async Task<JsonObject> Location(Id<Site> site) => Assert.Single(await Locations(site))!.AsObject();

    private async Task<JsonObject> Location(Id<Space> space) => Assert.Single(await Locations(space))!.AsObject();

    private Task<JsonArray> Locations(Id<Site> site) => Locations(GlpiMappings.Key("Site", site.Value));

    private Task<JsonArray> Locations(Id<Space> space) => Locations(GlpiMappings.Key("Space", space.Value));

    // by the Atlas id in the Fields plugin's field (D-48), as the sync finds them
    private async Task<JsonArray> Locations(string key)
    {
        var found = new JsonArray();
        foreach (var id in await glpi.Client.FindByAtlasId(GlpiMappings.Location, GlpiMappings.AtlasId(key), Cancel))
            found.Add(await glpi.Client.Get($"Dropdowns/Location/{id}", Cancel));
        return found;
    }

    /// <summary>An organisation in Atlas's real change pipeline on an in-memory store, with its own names for this run.</summary>
    internal sealed class Organisation
    {
        private static readonly System.Text.Json.JsonSerializerOptions Json = ValueObjectJson.Options(AtlasJson.Default);
        private readonly Id<ITenant> tenant = Id<ITenant>.New();
        private readonly string suffix = Guid.NewGuid().ToString("N")[..6];
        private readonly Dictionary<Guid, string> names = [];
        private ChangeTest test = null!;
        private Id<Team> team;
        private Id<SpaceType> type;
        private Id<TechnicalSystem>? system;
        private Id<NetworkZone>? zone;

        public int Events => test.Store.Recorded.Count;

        public static async Task<Organisation> Start()
        {
            var organisation = new Organisation();
            organisation.test = ChangeTest.At(TimeProvider.System.GetUtcNow(), Json).InTenant(organisation.tenant);
            organisation.team = await organisation.FormTeam("Facility");
            organisation.type = await organisation.Create(new DefineSpaceType(SpaceTypeName.Create("Store").GetValueOrThrow(), Option.None, Mobility.Fixed));
            return organisation;
        }

        public async Task<Id<Host>> Host(string name, HostKind kind, Id<Space>? space = null, Id<Host>? runsOn = null, string? region = null, string? description = null)
        {
            var id = await Create(new AddHost(runsOn is { } host ? host : Option.None, Option.None, team, Option.None,
                HostName.Create($"{name}-{suffix}").GetValueOrThrow(), kind, space is { } where ? where : Option.None,
                region is null ? Option.None : CloudRegion.Create(region).GetValueOrThrow(),
                description is null ? Option.None : Description.Create(description).GetValueOrThrow()));
            names[id.Value] = $"{name}-{suffix}";
            return id;
        }

        public async Task Join(Id<Host> server, Id<Host> cluster) =>
            Succeed(await test.When(new JoinCluster(server, cluster), Actor.User("ada")));

        public async Task Manage(Id<Host> cluster, Id<Application> manager) =>
            Succeed(await test.When(new NameClusterManager(cluster, manager), Actor.User("ada")));

        public async Task<Id<Framework>> Framework(string name, FrameworkFamily family)
        {
            var id = await Create(new DefineFramework(FrameworkName.Create($"{name} {suffix}").GetValueOrThrow(), family, null));
            names[id.Value] = $"{name} {suffix}";
            return id;
        }

        public async Task BuiltOn(Id<Application> application, params Id<Framework>[] frameworks) =>
            Succeed(await test.When(new AssignApplicationFrameworks(application, frameworks), Actor.User("ada")));

        public async Task<Id<Equipment>> Equipment(string name, EquipmentKind kind, params Id<Equipment>[] dependsOn)
        {
            var id = await Create(new AddEquipment(team, Option.None, EquipmentName.Create($"{name}-{suffix}").GetValueOrThrow(), kind,
                Manufacturer.Create("APC").GetValueOrThrow(), DeviceModel.Create("Smart-UPS").GetValueOrThrow(), Option.None));
            if (dependsOn.Length > 0)
                Succeed(await test.When(new AssignEquipmentDependencies(id, dependsOn), Actor.User("ada")));
            names[id.Value] = $"{name}-{suffix}";
            return id;
        }

        public async Task<Id<Account>> Account(string name, params Id<Application>[] usedBy)
        {
            var id = await Create(new AddAccount(AccountName.Create($"{name}-{suffix}").GetValueOrThrow(), AccountKind.Gmsa, AccountDirectory.ActiveDirectory,
                Option.None, team, usedBy, [], [], true, Option.None, Option.None));
            names[id.Value] = $"{name}-{suffix}";
            return id;
        }

        public async Task Retire(Id<Account> account) => Succeed(await test.When(new RetireAccount(account), Actor.User("ada")));

        public async Task<Id<Interface>> Interface(string name, Id<Device>? fromDevice = null, Id<Application>? fromApplication = null,
            Id<Application>? toApplication = null, string? toExternal = null)
        {
            var data = await Create(new DefineDataCategory(DataCategoryName.Create($"Readings of {name} {suffix}").GetValueOrThrow(), Option.None, null, null, []));
            var manual = toExternal is not null;
            var id = await Create(new AddInterface(team, InterfaceName.Create($"{name} {suffix}").GetValueOrThrow(), manual ? TransferKind.FileTransfer : null,
                fromDevice is { } dv ? dv : Option.None, fromApplication is { } ap ? ap : Option.None, Option.None, Option.None,
                Option.None, toApplication is { } to ? to : Option.None, Option.None,
                toExternal is null ? Option.None : ExternalSystemName.Create(toExternal).GetValueOrThrow(),
                manual ? Option.None : Protocol.Create("MQTT").GetValueOrThrow(), manual ? Option.None : Ports.Create("8883/tcp").GetValueOrThrow(),
                InterfacePurpose.Create("Readings.").GetValueOrThrow(), [data], manual ? team : Option.None, Option.None,
                manual ? TransferFrequency.Monthly : null));
            names[id.Value] = $"{name} {suffix}";
            return id;
        }

        public async Task Retire(Id<Interface> i) => Succeed(await test.When(new RetireInterface(i), Actor.User("ada")));

        public async Task Typed(Id<Host> host, string type, HostKind behaviour)
        {
            var id = await Create(new DefineHostType(HostTypeName.Create($"{type} {suffix}").GetValueOrThrow(), Option.None, behaviour));
            Succeed(await test.When(new SetHostType(host, id), Actor.User("ada")));
        }

        public async Task DependsOn(Id<Host> host, params Id<Equipment>[] equipment) =>
            Succeed(await test.When(new AssignHostDependencies(host, equipment), Actor.User("ada")));

        public Task<Id<TechnicalSystem>> Operations() => System();

        public async Task<Id<TechnicalSystem>> Subsystem(Id<TechnicalSystem> parent, string name)
        {
            var systemType = await Create(new DefineSystemType(SystemTypeName.Create($"Part {suffix}").GetValueOrThrow(), Option.None, false));
            var id = await Create(new AddSubsystem(parent, team, systemType, Option.None, SystemName.Create($"{name} {suffix}").GetValueOrThrow(), Option.None, Option.None));
            names[id.Value] = $"{name} {suffix}";
            return id;
        }

        public async Task<Id<Contract>> Covering(Id<Vendor> vendor, string subject, Id<TechnicalSystem>[] systems, Id<Application>[] applications,
            Id<DataStore>[] stores, Id<Device>[] devices, Id<Host>[] hosts)
        {
            var id = await Create(new ConcludeContract(vendor, team, ContractSubject.Create($"{subject} {suffix}").GetValueOrThrow(), new DateOnly(2026, 1, 1), null,
                Option.None, false, false, systems, applications, stores, devices, hosts, [], [], Option.None));
            names[id.Value] = $"{subject} {suffix}";
            return id;
        }

        // the technical system parts belong to, one per organisation
        private async Task<Id<TechnicalSystem>> System()
        {
            if (system is { } known)
                return known;
            var systemType = await Create(new DefineSystemType(SystemTypeName.Create($"Operations {suffix}").GetValueOrThrow(), Option.None, false));
            system = await Create(new AddTechnicalSystem(team, systemType, Option.None, SystemName.Create($"Operations {suffix}").GetValueOrThrow(), Option.None, Option.None));
            return system.Value;
        }

        public async Task<Id<Application>> Application(string name, string? vendor, string? release, params Id<Host>[] hosts)
        {
            var id = await Create(new AddApplication(await System(), team, ComponentName.Create($"{name} {suffix}").GetValueOrThrow(),
                vendor is null ? Option.None : Manufacturer.Create(vendor).GetValueOrThrow(),
                release is null ? Option.None : ApplicationVersion.Create(release).GetValueOrThrow(), Option.None));
            if (hosts.Length > 0)
                Succeed(await test.When(new AssignApplicationHosts(id, hosts), Actor.User("ada")));
            names[id.Value] = $"{name} {suffix}";
            return id;
        }

        public async Task<Id<DataStore>> DataStore(string name, StoreKind kind, string? technology, params Id<Host>[] hosts)
        {
            var id = await Create(new AddDataStore(await System(), team, ComponentName.Create($"{name} {suffix}").GetValueOrThrow(), kind,
                technology is null ? Option.None : StoreTechnology.Create(technology).GetValueOrThrow(), Option.None));
            if (hosts.Length > 0)
                Succeed(await test.When(new AssignDataStoreHosts(id, hosts), Actor.User("ada")));
            names[id.Value] = $"{name} {suffix}";
            return id;
        }

        public async Task<Id<TechnicalSystem>> TechnicalSystem(string name, string type, Id<Vendor>? vendor = null, Id<Space>? location = null, string? description = null)
        {
            var systemType = await Create(new DefineSystemType(SystemTypeName.Create($"{type} {suffix}").GetValueOrThrow(), Option.None, true));
            names[systemType.Value] = $"{type} {suffix}";
            var id = await Create(new AddTechnicalSystem(team, systemType, vendor is { } v ? v : Option.None,
                SystemName.Create($"{name} {suffix}").GetValueOrThrow(), description is null ? Option.None : Description.Create(description).GetValueOrThrow(), Option.None));
            if (location is { } space)
                Succeed(await test.When(new LocateTechnicalSystem(id, space), Actor.User("ada")));
            names[id.Value] = $"{name} {suffix}";
            return id;
        }

        // retiring a system asks whether a process still needs it: the system needs list answers it
        public async Task Retire(Id<TechnicalSystem> system)
        {
            var needs = ProjectionTest<SystemNeedsRow>.Over(test.Store);
            test.WithServices(needs.Services);
            await needs.CatchUp();
            Succeed(await test.When(new RetireTechnicalSystem(system), Actor.User("ada")));
        }

        public string Name(Id<TechnicalSystem> system) => names[system.Value];

        public async Task<Id<Vendor>> Vendor(string name, string kind)
        {
            var vendorKind = await Create(new DefineVendorKind(VendorKindName.Create($"{kind} {suffix}").GetValueOrThrow(), Option.None));
            names[vendorKind.Value] = $"{kind} {suffix}";
            var id = await Create(new AddVendor(vendorKind, team, VendorName.Create($"{name} {suffix}").GetValueOrThrow(), [], false, Option.None));
            names[id.Value] = $"{name} {suffix}";
            return id;
        }

        public async Task<Id<Contract>> Contract(Id<Vendor> vendor, string subject, DateOnly starts, DateOnly? ends, int? noticeDays, bool autoRenews, bool dpa)
        {
            var id = await Create(new ConcludeContract(vendor, team, ContractSubject.Create($"{subject} {suffix}").GetValueOrThrow(), starts, ends,
                noticeDays is null ? Option.None : NoticeDays.Create(noticeDays.Value).GetValueOrThrow(), autoRenews, dpa, [], [], [], [], [], [], [], Option.None));
            names[id.Value] = $"{subject} {suffix}";
            return id;
        }

        public async Task End(Id<Contract> contract) => Succeed(await test.When(new EndContract(contract), Actor.User("ada")));

        // ending a vendor asks whether a contract with it is still in force: the contracts list answers it
        public async Task End(Id<Vendor> vendor)
        {
            var contracts = ProjectionTest<ContractsRow>.Over(test.Store);
            test.WithServices(contracts.Services);
            await contracts.CatchUp();
            Succeed(await test.When(new EndVendor(vendor), Actor.User("ada")));
        }

        public string Name(Id<Vendor> vendor) => names[vendor.Value];

        public string Name(Id<Segment> segment) => names[segment.Value];

        public string Name(Id<NetworkLink> link) => names[link.Value];

        public string Name(Id<Framework> framework) => names[framework.Value];

        public string Name(Id<Equipment> equipment) => names[equipment.Value];

        public string Name(Id<Contract> contract) => names[contract.Value];

        public string KindName(Guid kind) => names[kind];

        public async Task Retire(Id<Application> application) => Succeed(await test.When(new RetireApplication(application), Actor.User("ada")));

        public async Task Retire(Id<DataStore> store) => Succeed(await test.When(new RetireDataStore(store), Actor.User("ada")));

        public async Task<IReadOnlyList<GlpiLinksRow>> Links(string name) => [.. (await Links()).Where(l => l.Name == name)];

        public string Name(Id<Application> application) => names[application.Value];

        public string Name(Id<DataStore> store) => names[store.Value];

        public async Task<Id<Device>> Device(string name, DeviceKind kind, string? vendor = null, string? model = null, Id<Space>? space = null)
        {
            var system = await System();
            var id = await Create(new AddDevice(system, team, ComponentName.Create($"{name} {suffix}").GetValueOrThrow(), kind,
                vendor is null ? Option.None : Manufacturer.Create(vendor).GetValueOrThrow(),
                model is null ? Option.None : DeviceModel.Create(model).GetValueOrThrow(), space is { } where ? where : Option.None, Option.None));
            names[id.Value] = $"{name} {suffix}";
            return id;
        }

        // D-91: a manufacturer from the list, named per run, chosen as a device's maker
        public async Task<string> Maker(Id<Device> device, string name)
        {
            var named = $"{name} {suffix}";
            var maker = await Create(new DefineMaker(MakerName.Create(named).GetValueOrThrow(), Option.None));
            Succeed(await test.When(new SetDeviceMaker(device, maker), Actor.User("ada")));
            return named;
        }

        // a process of an area of its own, in a domain of its own: names are unique per run
        public async Task<Id<BusinessProcess>> Process(string name, string area)
        {
            var domain = await Create(new DefineBusinessDomain(BusinessDomainName.Create($"Domain {area} {suffix}").GetValueOrThrow(), Option.None));
            var areaId = await Create(new EstablishBusinessArea(team, BusinessAreaName.Create($"{area} {suffix}").GetValueOrThrow(), [domain], Option.None));
            names[areaId.Value] = $"{area} {suffix}";
            var id = await Create(new DefineProcess(areaId, team, ProcessName.Create($"{name} {suffix}").GetValueOrThrow(), ProcessKind.ValueCreating,
                [domain], Option.None, Option.None, Option.None, Option.None, [], []));
            names[id.Value] = $"{name} {suffix}";
            processAreas[id.Value] = $"{area} {suffix}";
            return id;
        }

        private readonly Dictionary<Guid, string> processAreas = [];

        public string AreaName(Id<BusinessProcess> process) => processAreas[process.Value];

        public Task<Id<SystemNeed>> Need(Id<BusinessProcess> process, Id<TechnicalSystem> system, NeedImportance importance = NeedImportance.Needed) =>
            Create(new RecordSystemNeed(process, system, importance, null, null, null, Option.None));

        public async Task Drop(Id<SystemNeed> need) => Succeed(await test.When(new DropSystemNeed(need), Actor.User("ada")));

        public string Name(Id<BusinessProcess> process) => names[process.Value];

        public async Task<Id<Host>> PlanHost(string name, HostKind kind)
        {
            var id = await Create(new PlanHost(Option.None, Option.None, team, Option.None, HostName.Create($"{name}-{suffix}").GetValueOrThrow(), kind,
                Option.None, Option.None, Option.None));
            names[id.Value] = $"{name}-{suffix}";
            return id;
        }

        public async Task<Id<Application>> PlanApplication(string name)
        {
            var id = await Create(new PlanApplication(await System(), team, ComponentName.Create($"{name} {suffix}").GetValueOrThrow(), Option.None, Option.None, Option.None));
            names[id.Value] = $"{name} {suffix}";
            return id;
        }

        public async Task PutIntoUse(Id<Host> host) => Succeed(await test.When(new PutHostIntoUse(host), Actor.User("ada")));

        public async Task PutIntoUse(Id<Application> application) => Succeed(await test.When(new PutApplicationIntoUse(application), Actor.User("ada")));

        public async Task Retire(Id<Host> host) => Succeed(await test.When(new RetireHost(host), Actor.User("ada")));

        public async Task Retire(Id<Device> device) => Succeed(await test.When(new RetireDevice(device), Actor.User("ada")));

        public string Name(Id<Host> host) => names[host.Value];

        public string Name(Id<Device> device) => names[device.Value];

        public async Task<GlpiLinksRow> Link(Id<Host> host) => (await Links()).Single(l => l.Name == names[host.Value]);

        public async Task<Id<ManagementRole>> EstablishRole(string name, string responsibilities)
        {
            var unique = $"{name} {suffix}";
            var id = await Create(new EstablishRole(RoleName.Create(unique).GetValueOrThrow(), RoleText.Create(responsibilities).GetValueOrThrow(), Option.None, []));
            names[id.Value] = unique;
            return id;
        }

        public async Task<Id<ManagementRole>> EstablishOperationalRole(string name, string responsibilities)
        {
            var unique = $"{name} {suffix}";
            var id = await Create(new EstablishOperationalRole(team, RoleName.Create(unique).GetValueOrThrow(), RoleText.Create(responsibilities).GetValueOrThrow(), Option.None, []));
            names[id.Value] = unique;
            return id;
        }

        public async Task<ManagementRolesRow> Role(Id<ManagementRole> role) => (await Rows<ManagementRolesRow>()).Single(r => r.Id == role.Value);

        public async Task Retire(Id<ManagementRole> role) => Succeed(await test.When(new RetireRole(role), Actor.User("ada")));

        public string Name(Id<ManagementRole> role) => names[role.Value];

        public Id<Team> Team => team;

        public string Name(Id<Site> site) => names[site.Value];

        public string Name(Id<Team> team) => names[team.Value];

        public async Task<Id<Team>> FormTeam(string name, string? description = null)
        {
            var unique = $"{name} {suffix}";
            var id = await Create(new FormTeam(TeamName.Create(unique).GetValueOrThrow(),
                description is null ? Option.None : Description.Create(description).GetValueOrThrow(),
                Option.None, Option.None, Option.None, Option.None, Option.None, Option.None));
            names[id.Value] = unique;
            return id;
        }

        public async Task<Id<Team>> FormSubTeam(Id<Team> parent, string name)
        {
            var unique = $"{name} {suffix}";
            var id = await Create(new FormSubTeam(parent, TeamName.Create(unique).GetValueOrThrow(), Option.None, Option.None,
                Option.None, Option.None, Option.None, Option.None, Option.None));
            names[id.Value] = unique;
            return id;
        }

        public async Task<string> Rename(Id<Team> team, string name)
        {
            var unique = $"{name} {suffix}";
            Succeed(await test.When(new RenameTeam(team, TeamName.Create(unique).GetValueOrThrow()), Actor.User("ada")));
            names[team.Value] = unique;
            return unique;
        }

        // disbanding asks whether the team still owns an open site: the sites list answers it, as in the model's tests
        public async Task Disband(Id<Team> team)
        {
            var sites = ProjectionTest<SitesRow>.Over(test.Store);
            test.WithServices(sites.Services);
            await sites.CatchUp();
            Succeed(await test.When(new DisbandTeam(team), Actor.User("ada")));
        }

        public async Task<GlpiLinksRow> Link(Id<Team> team) => (await Links()).Single(l => l.Name == names[team.Value]);

        public string Name(Id<Space> space) => names[space.Value];

        public async Task<Id<Site>> Site(string name, string? address = null, string? description = null)
        {
            var unique = $"{name} {suffix}";
            var id = await Create(new OpenSite(team, SiteName.Create(unique).GetValueOrThrow(), [],
                address is null ? Option.None : Address.Create(address).GetValueOrThrow(), description is null ? Option.None : Description.Create(description).GetValueOrThrow()));
            names[id.Value] = unique;
            return id;
        }

        public async Task<Id<Space>> Space(Id<Site> site, string name)
        {
            var id = await Create(new AddSpace(site, team, type, SpaceName.Create(name).GetValueOrThrow(), Option.None, Option.None));
            names[id.Value] = name;
            return id;
        }

        public async Task<Id<Space>> Rack(Id<Space> room, string name)
        {
            var rackType = await Create(new DefineSpaceType(SpaceTypeName.Create($"Rack {suffix}").GetValueOrThrow(), Option.None, Mobility.Fixed));
            Succeed(await test.When(new SetSpaceTypeRack(rackType, true), Actor.User("ada")));
            var id = await Create(new AddSubSpace(room, team, rackType, SpaceName.Create(name).GetValueOrThrow(), Option.None, Option.None));
            names[id.Value] = name;
            return id;
        }

        // D-97: a zone, a segment in it and a link from a switch to a host
        public async Task<Id<Segment>> Segment(string name, int? vlan, string? subnet, string? gateway)
        {
            zone ??= await Create(new DefineNetworkZone(ZoneName.Create($"Server {suffix}").GetValueOrThrow(), TrustLevel.High, Option.None));
            var id = await Create(new AddSegment(zone.Value, Option.None, team, SegmentName.Create($"{name}-{suffix}").GetValueOrThrow(),
                vlan is { } v ? VlanId.Create(v).GetValueOrThrow() : Option.None, subnet is null ? Option.None : Subnet.Create(subnet).GetValueOrThrow(),
                gateway is null ? Option.None : IpAddress.Create(gateway).GetValueOrThrow(), Option.None));
            names[id.Value] = $"{name}-{suffix}";
            return id;
        }

        public async Task<Id<NetworkLink>> Connect(Id<Equipment> from, string fromPort, Id<Host> to, string toPort, PortMode mode, params Id<Segment>[] segments)
        {
            var id = await Create(new ConnectLink(from, to, Option.None, LinkName.Create($"C-{suffix}-{fromPort}").GetValueOrThrow(),
                PortName.Create(fromPort).GetValueOrThrow(), Option.None, PortName.Create(toPort).GetValueOrThrow(), LinkSpeed.Gbit10, mode,
                segments, LinkPurpose.Edge, Option.None));
            names[id.Value] = $"C-{suffix}-{fromPort}";
            return id;
        }

        public async Task Remove(Id<NetworkLink> link) => Succeed(await test.When(new RemoveLink(link), Actor.User("ada")));

        public async Task<Id<Equipment>> EquipmentIn(Id<Space> space, string name, EquipmentKind kind)
        {
            var id = await Create(new AddEquipment(team, space, EquipmentName.Create($"{name}-{suffix}").GetValueOrThrow(), kind, Option.None, Option.None, Option.None));
            names[id.Value] = $"{name}-{suffix}";
            return id;
        }

        public async Task<Id<Space>> SubSpace(Id<Space> parent, string name)
        {
            var id = await Create(new AddSubSpace(parent, team, type, SpaceName.Create(name).GetValueOrThrow(), Option.None, Option.None));
            names[id.Value] = name;
            return id;
        }

        public async Task<string> Rename(Id<Site> site, string name)
        {
            var unique = $"{name} {suffix}";
            Succeed(await test.When(new RenameSite(site, SiteName.Create(unique).GetValueOrThrow()), Actor.User("ada")));
            names[site.Value] = unique;
            return unique;
        }

        public async Task Close(Id<Site> site) => Succeed(await test.When(new CloseSite(site), Actor.User("ada")));

        public async Task<GlpiSyncCounts> Sync(GlpiFixture glpi, bool dryRun, IReadOnlyDictionary<Guid, string>? criticality = null)
        {
            var sites = await Rows<GlpiSitesRow>();
            var spaces = await Rows<GlpiSpacesRow>();
            var teams = await Rows<GlpiTeamsRow>();
            var roles = await Rows<GlpiRolesRow>();
            var hosts = await Rows<GlpiHostsRow>();
            var devices = await Rows<GlpiDevicesRow>();
            var applications = await Rows<GlpiApplicationsRow>();
            var dataStores = await Rows<GlpiDataStoresRow>();
            var vendors = await Rows<GlpiVendorsRow>();
            var vendorKinds = (await Rows<VendorKindsRow>()).ToDictionary(k => k.Id, k => k.Name);
            var contracts = await Rows<GlpiContractsRow>();
            var systems = await Rows<GlpiSystemsRow>();
            var systemTypes = (await Rows<SystemTypesRow>()).ToDictionary(t => t.Id, t => t.Name);
            var processes = await Rows<GlpiProcessesRow>();
            var areas = (await Rows<BusinessAreasRow>()).ToDictionary(a => a.Id, a => a.Name);
            var systemNeeds = await Rows<SystemNeedsRow>();
            var frameworks = (await Rows<FrameworksRow>()).ToDictionary(f => f.Id, f => f.Name);
            var equipment = await Rows<GlpiEquipmentRow>();
            var accounts = await Rows<GlpiAccountsRow>();
            var interfaces = await Rows<GlpiInterfacesRow>();
            var dataCategories = (await Rows<DataCategoriesRow>()).ToDictionary(c => c.Id, c => c.Name);
            var typeNames = (await Rows<HostTypesRow>()).Select(t => (t.Id, t.Name))
                .Concat((await Rows<EquipmentTypesRow>()).Select(t => (t.Id, t.Name)))
                .Concat((await Rows<AccountTypesRow>()).Select(t => (t.Id, t.Name)))
                .ToDictionary(t => t.Id, t => t.Name);
            return await new GlpiSync(glpi.Client, TimeProvider.System).Run(
                GlpiMappings.Items(sites, spaces, teams, hosts, devices, applications, dataStores, vendors, vendorKinds, contracts, systems, systemTypes, criticality, roles,
                    processes, areas, systemNeeds, frameworks, equipment, accounts, interfaces, dataCategories, typeNames,
                    (await Rows<MakersRow>()).ToDictionary(m => m.Id, m => m.Name),
                    await Rows<GlpiSegmentsRow>(), (await Rows<NetworkZonesRow>()).ToDictionary(z => z.Id, GlpiMappings.ZoneName),
                    await Rows<GlpiNetworkLinksRow>()), dryRun,
                async (change, _) => Succeed(await test.When(change, Actor.System("Glpi.Sync"))),
                Cancel,
                async (role, count, _) => Succeed(await test.When(
                    new RecordRoleHolders(Id<ManagementRole>.From(role), HolderCount.Create(count).GetValueOrThrow(), TimeProvider.System.GetUtcNow()), Actor.System("Glpi.Sync"))),
                async (key, count, _) => Succeed(await test.When(
                    new RecordGlpiTickets(AtlasItem.Create(key).GetValueOrThrow(), TicketCount.Create(count).GetValueOrThrow()), Actor.System("Glpi.Sync"))),
                async (key, change, _) => Succeed(change is { } c
                    ? await test.When(new RecordGlpiChange(AtlasItem.Create(key).GetValueOrThrow(), GlpiId.Create((int)c.Id).GetValueOrThrow(),
                        GlpiChangeStatus.Create(c.Status).GetValueOrThrow(), c.Done), Actor.System("Glpi.Sync"))
                    : await test.When(new EndGlpiChangeWait(AtlasItem.Create(key).GetValueOrThrow()), Actor.System("Glpi.Sync"))),
                (await Rows<GlpiLinksRow>()).Where(l => l.Impacts.Length > 0).ToDictionary(l => l.Item, l => (IReadOnlyList<string>)l.Impacts, StringComparer.Ordinal),
                async (key, refs, _) => Succeed(await test.When(new RecordGlpiImpacts(AtlasItem.Create(key).GetValueOrThrow(),
                    [.. refs.Select(r => GlpiImpactRef.Create(r).GetValueOrThrow())]), Actor.System("Glpi.Sync"))));
        }

        public async Task<IReadOnlyList<GlpiLinksRow>> Links() => await Rows<GlpiLinksRow>();

        public async Task<GlpiLinksRow> Link(Id<Site> site) => (await Links()).Single(l => l.Site == site.Value);

        public async Task<GlpiLinksRow> Link(Id<Space> space) => (await Links()).Single(l => l.Space == space.Value);

        private async Task<IReadOnlyList<TRow>> Rows<TRow>() where TRow : class, IProjection<TRow>
        {
            var rows = ProjectionTest<TRow>.Over(test.Store);
            await rows.CatchUp();
            return (await rows.Search(new ListQuery(tenant.Value) { Limit = ListQuery.MaxLimit })).GetValueOrThrow().Items;
        }

        private async Task<Id<T>> Create<T>(ICreation<T> creation) where T : Tarol.Primitives.AggregateRoot<T>, Tarol.Primitives.IAggregateRoot<T>
        {
            var outcome = await test.When(creation, Actor.User("ada"));
            return (Id<T>)outcome.Result.GetValueOrThrow().StreamId;
        }

        private static void Succeed(ChangeTestOutcome outcome) =>
            Assert.True(outcome.Result.IsSuccess, outcome.Result.TryGetValue(out Violation? v) ? v.ToString() : "");
    }
}

/// <summary>
/// The sync without a GLPI: an item GLPI refuses is recorded as refused and the run goes on; a GLPI that refuses the sign-in
/// fails the run; the host reads GLPI's address and sign-in from configuration, or knows that it has none.
/// </summary>
public sealed class GlpiSyncRefusalTests
{
    private static CancellationToken Cancel => TestContext.Current.CancellationToken;

    [Fact]
    public async Task An_item_GLPI_refuses_is_recorded_and_the_run_goes_on()
    {
        var recorded = new List<object>();
        using var http = new HttpClient(new FakeGlpi(create: HttpStatusCode.BadRequest));
        await using var client = new GlpiClient(http, Options);
        var items = GlpiMappings.Items(
            [new GlpiSitesRow(Guid.NewGuid(), "A", null, null, SiteState.Open), new GlpiSitesRow(Guid.NewGuid(), "B", null, null, SiteState.Open)],
            [], []);

        var counts = await new GlpiSync(client, TimeProvider.System).Run(items, false, (change, _) =>
        {
            recorded.Add(change);
            return ValueTask.CompletedTask;
        }, Cancel);

        Assert.Equal(new GlpiSyncCounts(0, 0, 2), counts);
        Assert.All(recorded, change => Assert.IsType<RecordGlpiRefusal>(change));
        Assert.Contains("400", ((RecordGlpiRefusal)recorded[0]).Note.Value, StringComparison.Ordinal);
    }

    [Fact]
    public async Task A_refused_sign_in_fails_the_run()
    {
        using var http = new HttpClient(new FakeGlpi(token: HttpStatusCode.Unauthorized));
        await using var client = new GlpiClient(http, Options);
        var items = GlpiMappings.Items([new GlpiSitesRow(Guid.NewGuid(), "A", null, null, SiteState.Open)], [], []);

        var failure = await Assert.ThrowsAsync<GlpiException>(() =>
            new GlpiSync(client, TimeProvider.System).Run(items, false, (_, _) => ValueTask.CompletedTask, Cancel));
        Assert.Equal(HttpStatusCode.Unauthorized, failure.Status);
    }

    [Fact]
    public void The_host_reads_GLPI_from_configuration_or_knows_it_has_none()
    {
        Assert.Null(GlpiSyncEffect.Options(Configuration(new())));
        var options = GlpiSyncEffect.Options(Configuration(new()
        {
            ["Atlas:Glpi:Url"] = "http://glpi",
            ["Atlas:Glpi:ClientId"] = "tarol-atlas-staging",
            ["Atlas:Glpi:ClientSecret"] = "secret",
            ["Atlas:Glpi:Password"] = "password",
        }));
        Assert.Equal(new GlpiOptions(new Uri("http://glpi/"), "tarol-atlas-staging", "secret", "atlas-sync", "password"), options);
    }

    [Fact]
    public void Parents_come_before_their_spaces()
    {
        var site = Guid.NewGuid();
        var parent = Guid.NewGuid();
        var child = new GlpiSpacesRow(Guid.NewGuid(), "Bay", site, parent, Guid.NewGuid(), null, SpaceState.Active);
        var store = new GlpiSpacesRow(parent, "Store", site, null, Guid.NewGuid(), null, SpaceState.Active);

        var items = GlpiMappings.Items([new GlpiSitesRow(site, "HAM", null, null, SiteState.Open)], [child, store], []);

        Assert.Equal(["HAM", "Store", "Bay"], items.Select(i => i.Name));
        Assert.Equal(GlpiMappings.Key("Space", parent), items[2].ParentKey);
    }

    private static GlpiOptions Options => new(new Uri("http://glpi/"), "client", "secret", "atlas-sync", "password");

    private static IConfiguration Configuration(Dictionary<string, string?> values) =>
        new ConfigurationBuilder().AddInMemoryCollection(values).Build();

    /// <summary>A GLPI that gives a token and a session, finds nothing, and answers a create with <paramref name="create"/>.</summary>
    private sealed class FakeGlpi(HttpStatusCode token = HttpStatusCode.OK, HttpStatusCode create = HttpStatusCode.Created) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            var path = request.RequestUri!.AbsolutePath;
            var (status, body) = path switch
            {
                _ when path.EndsWith("/token", StringComparison.Ordinal) =>
                    (token, token == HttpStatusCode.OK ? """{"access_token":"t","expires_in":3600}""" : """{"error":"invalid_grant"}"""),
                _ when path.EndsWith("/initSession", StringComparison.Ordinal) => (HttpStatusCode.OK, """{"session_token":"s"}"""),
                _ when path.Contains("/listSearchOptions/", StringComparison.Ordinal) =>
                    (HttpStatusCode.OK, """{"76666":{"name":"Atlas - Atlas id"}}"""),
                _ when path.Contains("/apirest.php/search/", StringComparison.Ordinal) => (HttpStatusCode.OK, """{"totalcount":0}"""),
                _ when request.Method == HttpMethod.Get => (HttpStatusCode.OK, "[]"),
                _ => (create, create == HttpStatusCode.Created ? """{"id":1}""" : """{"status":"ERROR","title":"refused"}"""),
            };
            return Task.FromResult(new HttpResponseMessage(status) { Content = new StringContent(body, Encoding.UTF8, "application/json") });
        }
    }
}

/// <summary>
/// The whole way of a requested sync, as the host wires it (AtlasGlpi): Atlas's services on an in-memory store with GLPI from
/// configuration, the reaction worker running; a requested run is carried out after its commit by the effect, finishes
/// with its counts and leaves the site in GLPI. Without configuration, the run fails at once and says why.
/// </summary>
[Trait("Category", "Integration")]
public sealed class GlpiSyncEffectTests(GlpiFixture glpi) : IClassFixture<GlpiFixture>
{
    private static CancellationToken Cancel => TestContext.Current.CancellationToken;

    [Fact]
    public async Task A_requested_run_is_carried_out_after_its_commit()
    {
        var options = glpi.Options;
        await using var atlas = await Host.Start(new()
        {
            ["Atlas:Glpi:Url"] = options.Url.ToString(),
            ["Atlas:Glpi:ClientId"] = options.ClientId,
            ["Atlas:Glpi:ClientSecret"] = options.ClientSecret,
            ["Atlas:Glpi:User"] = options.User,
            ["Atlas:Glpi:Password"] = options.Password,
        });
        var site = await atlas.Site("Wiring " + Guid.NewGuid().ToString("N")[..6]);

        var run = await atlas.Run(new RequestGlpiSync(false));

        Assert.Equal(GlpiSyncRunState.Finished, run.State);
        Assert.Equal(1 + 1, run.InSync); // the site and the team that owns it
        Assert.Single(await glpi.Client.FindByAtlasId(GlpiMappings.Location, GlpiMappings.AtlasId(GlpiMappings.Key("Site", site.Value)), Cancel));
    }

    [Fact]
    public async Task Without_GLPI_configured_a_run_fails_and_says_why()
    {
        await using var atlas = await Host.Start(new());

        var run = await atlas.Run(new RequestGlpiSync(true));

        Assert.Equal(GlpiSyncRunState.Failed, run.State);
        Assert.Equal("GLPI is not configured (Atlas:Glpi).", run.Note);
    }

    private sealed class Host : IAsyncDisposable
    {
        private readonly Id<ITenant> tenant = Id<ITenant>.New();
        private ServiceProvider services = null!;
        private List<Microsoft.Extensions.Hosting.IHostedService> hosted = [];
        private Id<Team> team;
        private GlobalPosition teamFormed;

        public static async Task<Host> Start(Dictionary<string, string?> settings)
        {
            var host = new Host();
            var collection = new Microsoft.Extensions.DependencyInjection.ServiceCollection();
            var configuration = new ConfigurationBuilder().AddInMemoryCollection(settings).Build();
            collection.AddSingleton<IConfiguration>(configuration);
            collection.AddLogging();
            AtlasGlpi.AddAtlasGlpi(
                collection.AddTarol(GeneratedModule.Module.With(new SecurityModule(AtlasSecurity.Map)))
                    .UseAtlasStore(null, TestEnvironment.Development)
                    .AddProjections(p => p.AddModules())
                    .AddSecurity(roles => { }), configuration);
            host.services = collection.BuildServiceProvider();
            host.hosted = [.. host.services.GetServices<Microsoft.Extensions.Hosting.IHostedService>()];
            foreach (var service in host.hosted)
                await service.StartAsync(Cancel);
            var formed = await host.Change(new FormTeam(TeamName.Create("IT").GetValueOrThrow(),
                Option.None, Option.None, Option.None, Option.None, Option.None, Option.None, Option.None));
            host.team = Id<Team>.From(formed.StreamId);
            host.teamFormed = formed.Position;
            return host;
        }

        public async Task<Id<Site>> Site(string name)
        {
            var opened = await Change(new OpenSite(team, SiteName.Create(name).GetValueOrThrow(), [], Option.None, Option.None));
            // the sync reads the lists, as they are long before anyone syncs: wait until the site and the team that owns it are in
            // them. Each list has a projection host of its own, so the site's row says nothing about the team's (a run that read
            // the teams too early counted 1, not 2)
            var positions = services.GetRequiredService<IProjectionPositions>();
            Assert.True(await positions.WaitFor<GlpiTeamsRow>(teamFormed, TimeSpan.FromSeconds(30), Cancel), "GlpiTeams did not take in the team");
            Assert.True(await positions.WaitFor<GlpiSitesRow>(opened.Position, TimeSpan.FromSeconds(30), Cancel), "GlpiSites did not take in the site");
            return Id<Site>.From(opened.StreamId);
        }

        public async Task<GlpiSyncRunsRow> Run(RequestGlpiSync request)
        {
            var run = (await Change(request)).StreamId;
            GlpiSyncRunsRow? row = null;
            await Until(async () =>
            {
                row = (await Rows<GlpiSyncRunsRow>()).SingleOrDefault(r => r.Id == run);
                return row is not null && row.State != GlpiSyncRunState.Requested;
            });
            return row!;
        }

        public async ValueTask DisposeAsync()
        {
            foreach (var service in hosted)
                await service.StopAsync(CancellationToken.None);
            await services.DisposeAsync();
        }

        private async Task<ChangeOutcome> Change<T>(IChange<T> change) where T : AggregateRoot<T>, IAggregateRoot<T> =>
            (await services.GetRequiredService<ChangePipeline>().Run(change, Context, cancellationToken: Cancel)).GetValueOrThrow();

        private async Task<ChangeOutcome> Change<T>(ICreation<T> creation) where T : AggregateRoot<T>, IAggregateRoot<T> =>
            (await services.GetRequiredService<ChangePipeline>().Run(creation, Context, cancellationToken: Cancel)).GetValueOrThrow();

        private OperationContext Context => OperationContext.Start(Actor.User("ada"), tenant, TimeProvider.System);

        private async Task<IReadOnlyList<TRow>> Rows<TRow>() where TRow : class, IProjection<TRow>
        {
            var page = await services.GetRequiredService<IReadModels>().Store<TRow>().Search(new ListQuery(tenant.Value) { Limit = ListQuery.MaxLimit }, Cancel);
            return page.TryGetValue(out Page<TRow>? found) ? found.Items : [];
        }

        private static async Task Until(Func<Task<bool>> done)
        {
            for (var i = 0; i < 300; i++)
            {
                if (await done())
                    return;
                await Task.Delay(100, Cancel);
            }
            throw new TimeoutException("not within 30 seconds");
        }
    }
}
