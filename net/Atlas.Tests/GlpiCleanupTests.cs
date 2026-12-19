using System.Text.Json.Nodes;
using Atlas.Hosting.Glpi;
using Tarol.Options;

namespace Atlas.Tests;

/// <summary>
/// The GLPI clean-up's plan (D-94), without GLPI: only an item whose Atlas id names no current Atlas item is ever chosen,
/// never one with a current Atlas id or with none (made by hand); a Location or Group, which GLPI has no trash for, gets the
/// current Atlas id of its twin, or is left; nothing current refuses the plan.
/// </summary>
public sealed class GlpiCleanupTests
{
    private static readonly HashSet<string> Current = new(["Host:current", "Site:new", "Space:new-hall", "Team:new"], StringComparer.Ordinal);

    [Fact]
    public void Only_an_item_whose_Atlas_id_is_not_current_is_chosen()
    {
        GlpiHeld[] held =
        [
            new(GlpiMappings.Computer, 1, "atlas:Host:current"),
            new(GlpiMappings.Computer, 2, "", "made by hand", HasTrash: true),
            new(GlpiMappings.Computer, 3, "srv-by-hand", "made by hand too", HasTrash: true),
            new(GlpiMappings.Computer, 4, "atlas:", "no key", HasTrash: true),
            new(GlpiMappings.Computer, 5, "atlas:Host:old", "old server", HasTrash: true),
            new(GlpiMappings.Peripheral, 6, "atlas:Host:current", "same key, other type"),
        ];

        var plan = GlpiCleanup.Plan(held, Current, []);

        var step = Assert.Single(plan.Steps);
        Assert.Equal((5L, GlpiCleanupAction.Trash), (step.Item.Id, step.Action));
        Assert.Equal((Current.Count, held.Length), (plan.Current, plan.Held));
    }

    [Fact]
    public void Nothing_current_refuses_the_plan()
    {
        var refused = Assert.Throws<InvalidOperationException>(() =>
            GlpiCleanup.Plan([new(GlpiMappings.Computer, 5, "atlas:Host:old", "old server", HasTrash: true)], new HashSet<string>(), []));
        Assert.Contains("nothing is cleaned up", refused.Message, StringComparison.Ordinal);
    }

    [Fact]
    public void A_location_or_group_without_trash_gets_its_twin_s_Atlas_id_or_is_left()
    {
        GlpiHeld[] held =
        [
            new(GlpiMappings.Location, 10, "atlas:Site:old", "Hamburg Hub"),
            new(GlpiMappings.Location, 11, "atlas:Space:old-hall", "hall a", Parent: 10),
            new(GlpiMappings.Location, 12, "atlas:Site:gone", "Closed depot"),
            new(GlpiMappings.Group, 20, "atlas:Team:new"),
            new(GlpiMappings.Group, 21, "atlas:Team:old", "IT"),
        ];
        GlpiItem[] items =
        [
            Dropdown("Site:new", GlpiMappings.Location, "Hamburg Hub"),
            Dropdown("Space:new-hall", GlpiMappings.Location, "Hall A", "Site:new"),
            Dropdown("Team:new", GlpiMappings.Group, "IT"),
        ];

        var plan = GlpiCleanup.Plan(held, Current, items);

        Assert.Equal(
            [(10L, GlpiCleanupAction.Rekey, "Site:new"), (11L, GlpiCleanupAction.Rekey, "Space:new-hall"),
                (12L, GlpiCleanupAction.Leave, null), (21L, GlpiCleanupAction.Leave, null)],
            plan.Steps.Select(s => (s.Item.Id, s.Action, s.Key)).OrderBy(s => s.Id));
    }

    [Fact]
    public void A_twin_under_another_parent_is_not_taken()
    {
        GlpiHeld[] held = [new(GlpiMappings.Location, 11, "atlas:Space:old-hall", "Hall A", Parent: 99)];
        GlpiItem[] items = [Dropdown("Site:new", GlpiMappings.Location, "Hamburg Hub"), Dropdown("Space:new-hall", GlpiMappings.Location, "Hall A", "Site:new")];

        var plan = GlpiCleanup.Plan(held, Current, items);

        Assert.Equal(GlpiCleanupAction.Leave, Assert.Single(plan.Steps).Action);
    }

    [Fact]
    public void The_report_names_each_item_and_the_totals()
    {
        var plan = GlpiCleanup.Plan(
            [new(GlpiMappings.Computer, 5, "atlas:Host:old", "old server", HasTrash: true), new(GlpiMappings.Location, 12, "atlas:Site:gone", "Closed depot")],
            Current, []);
        using var output = new StringWriter();

        GlpiCleanup.Report(plan, dryRun: true, output);

        var text = output.ToString();
        Assert.Contains("dry run: nothing is changed", text, StringComparison.Ordinal);
        Assert.Contains("Computer: 1 to the trash", text, StringComparison.Ordinal);
        Assert.Contains("  old server (id 5, atlas:Host:old)", text, StringComparison.Ordinal);
        Assert.Contains("Total: 1 to the trash, 0 to get the current Atlas id, 1 left.", text, StringComparison.Ordinal);
    }

    [Fact]
    public void The_report_counts_each_type_also_at_none()
    {
        // what the sync writes now against what GLPI holds, per type: a type Atlas writes nothing of (no segments) shows 0, 0
        GlpiItem[] items = [Dropdown("Site:new", GlpiMappings.Location, "Hamburg Hub")];
        var plan = GlpiCleanup.Plan(
            [new(GlpiMappings.Location, 10, "atlas:Site:new"), new(GlpiMappings.Computer, 5, "atlas:Host:old", "old server", HasTrash: true)],
            Current, items);
        using var output = new StringWriter();

        GlpiCleanup.Report(plan, dryRun: true, output);

        var text = output.ToString();
        Assert.Contains("  Location: 1 written by the sync now, 1 in GLPI with an Atlas id, 0 stale", text, StringComparison.Ordinal);
        Assert.Contains("  Computer: 0 written by the sync now, 1 in GLPI with an Atlas id, 1 stale", text, StringComparison.Ordinal);
        Assert.Contains("  Vlan: 0 written by the sync now, 0 in GLPI with an Atlas id, 0 stale", text, StringComparison.Ordinal);
        Assert.Contains("  NetworkPort: 0 written by the sync now, 0 in GLPI with an Atlas id, 0 stale", text, StringComparison.Ordinal);
    }

    [Fact]
    public void A_VLAN_or_IP_network_without_trash_gets_its_twin_s_Atlas_id_and_a_port_goes_to_the_trash()
    {
        // D-97: GLPI refuses a second IP network of the same address, so the old one is taken over by name, as a VLAN is
        GlpiHeld[] held =
        [
            new(GlpiMappings.Vlan, 30, "atlas:Segment:old", "HAM-SRV"),
            new(GlpiMappings.IpNetwork, 31, "atlas:Segment:old/IPNetwork", "HAM-SRV"),
            new(GlpiMappings.NetworkPort, 32, "atlas:NetworkLink:old/from", "Te1/0/1", HasTrash: true),
        ];
        GlpiItem[] items =
        [
            new("Segment:new", "HAM-SRV", Option.None, Option.None, GlpiMappings.Vlan, GlpiMappings.Vlan, new JsonObject(), [], OlderOnly: true),
            new("Segment:new/IPNetwork", "HAM-SRV", Option.None, Option.None, GlpiMappings.IpNetwork, GlpiMappings.IpNetwork, new JsonObject(), [], OlderOnly: true),
        ];

        var plan = GlpiCleanup.Plan(held, new HashSet<string>(["Segment:new", "Segment:new/IPNetwork"], StringComparer.Ordinal), items);

        Assert.Equal(
            [(30L, GlpiCleanupAction.Rekey, "Segment:new"), (31L, GlpiCleanupAction.Rekey, "Segment:new/IPNetwork"), (32L, GlpiCleanupAction.Trash, null)],
            plan.Steps.Select(s => (s.Item.Id, s.Action, s.Key)).ToList());
    }

    private static GlpiItem Dropdown(string key, string type, string name, string? parent = null) =>
        new(key, name, Option.None, Option.None, type, type == GlpiMappings.Location ? "Dropdowns/Location" : "Administration/Group",
            new JsonObject { ["name"] = name }, parent is null ? [] : [new GlpiReference("parent", "x_id", parent, "parent")]);
}
