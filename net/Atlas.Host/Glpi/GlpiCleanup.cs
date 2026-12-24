using System.Text.Json.Nodes;
using Tarol.Kernel;
using Tarol.Queries;
using Tarol.StronglyTypedId;

namespace Atlas.Hosting.Glpi;

/// <summary>
/// A GLPI item with an Atlas id, as the clean-up reads it (D-94): its type, GLPI id and Atlas id; for one whose Atlas id is not
/// current also its name, its parent (a Location's or a Group's, 0 at the top) and whether GLPI has a trash for it.
/// </summary>
public sealed record GlpiHeld(string Type, long Id, string AtlasId, string Name = "", long Parent = 0, bool HasTrash = false);

/// <summary>What the clean-up does with a GLPI item whose Atlas id is not current (D-94).</summary>
public enum GlpiCleanupAction
{
    /// <summary>Moved to GLPI's trash (reversible there).</summary>
    Trash,

    /// <summary>
    /// A Location or Group (GLPI has no trash for them) given the Atlas id of the current item of the same name under the
    /// same parent, which GLPI holds no item for: the sync takes it over instead of reporting it as a twin (D-48, D-49).
    /// </summary>
    Rekey,

    /// <summary>Left as it is: a Location or Group with no current twin (GLPI could only purge it).</summary>
    Leave,
}

/// <summary>One step of the clean-up: the item, what is done with it, the current key it gets (<see cref="GlpiCleanupAction.Rekey"/>), and why it failed.</summary>
public sealed record GlpiCleanupStep(GlpiHeld Item, GlpiCleanupAction Action, string? Key = null, string? Failure = null);

/// <summary>
/// The clean-up's plan, or its outcome after a real run: how many items are current in Atlas, how many GLPI holds with an Atlas
/// id, and the steps; per GLPI type, how many items the sync writes now (<paramref name="Wanted"/>) and how many GLPI holds
/// with an Atlas id (<paramref name="HeldByType"/>), so a type the sync writes nothing of shows as such.
/// </summary>
public sealed record GlpiCleanupPlan(
    int Current, int Held, IReadOnlyList<GlpiCleanupStep> Steps,
    IReadOnlyDictionary<string, int>? Wanted = null, IReadOnlyDictionary<string, int>? HeldByType = null);

/// <summary>
/// Clears GLPI of the items whose Atlas id names no current Atlas item (D-94): what an earlier Atlas wrote before the test
/// site's store was reset. Only items with an Atlas id (<c>atlas:…</c>) are looked at, so an item made by hand in GLPI is
/// never touched, and one with a current Atlas id never; changes and tickets are not among the types. A dry run only plans.
/// A real run moves each stale item to GLPI's trash, never purges; a Location or a Group, which GLPI has no trash for, is given
/// the current Atlas id when the current item of its name and parent has none in GLPI yet, and is left otherwise. The
/// relations the sync wrote (impacts, an Appliance's or Cluster's items, a contract's items, installations) join only stale
/// items with each other, and stay with them in the trash.
/// </summary>
public sealed class GlpiCleanup(GlpiClient glpi)
{
    /// <summary>Every GLPI item type the sync writes with an Atlas id (<see cref="GlpiMappings"/>); D-97 adds the network's four.</summary>
    public static readonly IReadOnlyList<string> ItemTypes =
    [
        GlpiMappings.Location, GlpiMappings.Group, GlpiMappings.Computer, GlpiMappings.Cluster, GlpiMappings.Peripheral,
        GlpiMappings.NetworkEquipment, GlpiMappings.Pdu, GlpiMappings.EquipmentAsset, GlpiMappings.Rack, GlpiMappings.Appliance,
        GlpiMappings.Supplier, GlpiMappings.ContractItemtype, GlpiMappings.Software, GlpiMappings.DatabaseInstance,
        GlpiMappings.Process, GlpiMappings.InterfaceAsset, GlpiMappings.AccountAsset,
        GlpiMappings.Vlan, GlpiMappings.IpNetwork, GlpiMappings.Cable, GlpiMappings.NetworkPort,
    ];

    private const string Prefix = "atlas:";

    /// <summary>Whether an Atlas id in GLPI names an Atlas item that is not among <paramref name="current"/> (keys without <c>atlas:</c>).</summary>
    public static bool IsStale(string atlasId, IReadOnlySet<string> current) =>
        atlasId.StartsWith(Prefix, StringComparison.Ordinal) && atlasId.Length > Prefix.Length
        && !current.Contains(atlasId[Prefix.Length..]);

    /// <summary>
    /// What to do with each GLPI item whose Atlas id is stale. <paramref name="current"/>: the keys of Atlas's current items
    /// (what the sync writes, and every link); <paramref name="items"/>: those items, for the Locations' and Groups' names and
    /// parents. Refused when nothing is current, as everything would then look stale.
    /// </summary>
    public static GlpiCleanupPlan Plan(IReadOnlyList<GlpiHeld> held, IReadOnlySet<string> current, IReadOnlyList<GlpiItem> items)
    {
        if (current.Count == 0)
            throw new InvalidOperationException("Atlas holds no current items, so every GLPI item would look stale; nothing is cleaned up.");
        var stale = held.Where(h => IsStale(h.AtlasId, current)).ToList();
        // the GLPI ids of the current items GLPI holds, by type and key; a Location or Group given a current key joins them,
        // so its children can find it as their parent
        var inGlpi = held.Where(h => h.AtlasId.StartsWith(Prefix, StringComparison.Ordinal) && !IsStale(h.AtlasId, current))
            .GroupBy(h => (h.Type, Key: h.AtlasId[Prefix.Length..]))
            .ToDictionary(g => g.Key, g => g.First().Id);
        var rekeyed = new Dictionary<GlpiHeld, string>();
        // parents first (the sync's order), so a re-keyed site is the parent its spaces are matched under
        foreach (var item in items.Where(i => i.IsRekeyedByName))
        {
            if (inGlpi.ContainsKey((item.Type, item.Key)))
                continue;
            long parent = 0;
            if (item.ParentKey is { } parentKey && !inGlpi.TryGetValue((item.Type, parentKey), out parent))
                continue;
            var twin = stale.FirstOrDefault(h => h.Type == item.Type && h.Parent == parent && !rekeyed.ContainsKey(h)
                && string.Equals(h.Name, item.Name, StringComparison.OrdinalIgnoreCase));
            if (twin is null)
                continue;
            rekeyed[twin] = item.Key;
            inGlpi[(item.Type, item.Key)] = twin.Id;
        }
        var steps = stale.Select(h => rekeyed.TryGetValue(h, out var key) ? new GlpiCleanupStep(h, GlpiCleanupAction.Rekey, key)
            : new GlpiCleanupStep(h, h.HasTrash ? GlpiCleanupAction.Trash : GlpiCleanupAction.Leave)).ToList();
        return new GlpiCleanupPlan(current.Count, held.Count, steps,
            items.GroupBy(i => i.Type, StringComparer.Ordinal).ToDictionary(g => g.Key, g => g.Count(), StringComparer.Ordinal),
            held.GroupBy(h => h.Type, StringComparer.Ordinal).ToDictionary(g => g.Key, g => g.Count(), StringComparer.Ordinal));
    }

    /// <summary>
    /// Reads every GLPI item with an Atlas id, plans (<see cref="Plan"/>) and, unless it is a dry run, carries the plan out:
    /// each stale item to the trash or given its current Atlas id. A step GLPI refuses is noted on it and the others go on.
    /// </summary>
    public async Task<GlpiCleanupPlan> Run(
        IReadOnlySet<string> current, IReadOnlyList<GlpiItem> items, bool dryRun, CancellationToken cancellationToken)
    {
        if (current.Count == 0)
            return Plan([], current, items); // refused before GLPI is read
        var held = new List<GlpiHeld>();
        foreach (var type in ItemTypes)
            foreach (var (id, atlasId) in await glpi.ListAtlasIds(type, cancellationToken))
            {
                if (!IsStale(atlasId, current))
                {
                    held.Add(new GlpiHeld(type, id, atlasId));
                    continue;
                }
                var item = await glpi.GetItem(type, id, cancellationToken);
                held.Add(new GlpiHeld(type, id, atlasId, (string?)item["name"] ?? "", ParentOf(type, item), GlpiClient.HasTrash(item)));
            }
        var plan = Plan(held, current, items);
        if (dryRun)
            return plan;
        var done = new List<GlpiCleanupStep>();
        foreach (var step in plan.Steps)
        {
            try
            {
                if (step.Action == GlpiCleanupAction.Trash)
                    await glpi.TrashItem(step.Item.Type, step.Item.Id, cancellationToken);
                else if (step.Action == GlpiCleanupAction.Rekey)
                    await glpi.UpdateItem(step.Item.Type, step.Item.Id,
                        new JsonObject { [GlpiClient.AtlasIdField] = GlpiMappings.AtlasId(step.Key!) }, cancellationToken);
                done.Add(step);
            }
            // GLPI refused this step, or answered what the client doesn't take for done; a refused sign-in or GLPI failing (5xx) ends the run
            catch (GlpiException refused) when (refused.Status is not { } status || status == System.Net.HttpStatusCode.OK
                || ((int)status is >= 400 and < 500 && status != System.Net.HttpStatusCode.Unauthorized))
            {
                done.Add(step with { Failure = refused.Message });
            }
        }
        return plan with { Steps = done };
    }

    // a Location's or Group's parent, as the older API reads it; other types have none the clean-up needs
    private static long ParentOf(string type, JsonObject item) =>
        (type switch { GlpiMappings.Location => item["locations_id"], GlpiMappings.Group => item["groups_id"], _ => null }) is JsonValue value
            && value.TryGetValue(out long parent) ? parent : 0;

    /// <summary>Writes the plan or its outcome: per type how many items and which (name, GLPI id, Atlas id), and the totals.</summary>
    public static void Report(GlpiCleanupPlan plan, bool dryRun, TextWriter output)
    {
        var stale = plan.Steps.Count;
        output.WriteLine(dryRun ? "GLPI clean-up, dry run: nothing is changed." : "GLPI clean-up: the stale items are moved to the trash.");
        output.WriteLine($"Atlas: {plan.Current} current items. GLPI: {plan.Held} items with an Atlas id, {plan.Held - stale} of them current, {stale} stale.");
        // per type: what the sync writes now and what GLPI holds with an Atlas id, every type even at 0, so a type Atlas holds
        // nothing of (no segments yet, D-97) is told apart from one GLPI lacks
        var staleByType = plan.Steps.GroupBy(s => s.Item.Type, StringComparer.Ordinal).ToDictionary(g => g.Key, g => g.Count(), StringComparer.Ordinal);
        foreach (var type in ItemTypes)
            output.WriteLine($"  {type}: {plan.Wanted?.GetValueOrDefault(type) ?? 0} written by the sync now, "
                + $"{plan.HeldByType?.GetValueOrDefault(type) ?? 0} in GLPI with an Atlas id, {staleByType.GetValueOrDefault(type)} stale");
        string Verb(GlpiCleanupAction action) => (action, dryRun) switch
        {
            (GlpiCleanupAction.Trash, true) => "to the trash",
            (GlpiCleanupAction.Trash, false) => "moved to the trash",
            (GlpiCleanupAction.Rekey, true) => "to get the current Atlas id of the item of the same name and parent",
            (GlpiCleanupAction.Rekey, false) => "given the current Atlas id of the item of the same name and parent",
            _ => "left as they are (GLPI has no trash for them and no current item has their name and parent)",
        };
        foreach (var type in plan.Steps.GroupBy(s => s.Item.Type).OrderBy(g => ItemTypes.ToList().IndexOf(g.Key)))
            foreach (var action in type.GroupBy(s => s.Action).OrderBy(g => g.Key))
            {
                output.WriteLine($"{type.Key}: {action.Count()} {Verb(action.Key)}");
                foreach (var step in action.OrderBy(s => s.Item.Name, StringComparer.OrdinalIgnoreCase).ThenBy(s => s.Item.Id))
                    output.WriteLine($"  {step.Item.Name} (id {step.Item.Id}, {step.Item.AtlasId}"
                        + (step.Key is { } key ? $" -> {GlpiMappings.AtlasId(key)}" : "") + ")"
                        + (step.Failure is { } failure ? $": FAILED: {failure}" : ""));
            }
        int Count(GlpiCleanupAction action) => plan.Steps.Count(s => s.Action == action && s.Failure is null);
        var failed = plan.Steps.Count(s => s.Failure is not null);
        output.WriteLine($"Total: {Count(GlpiCleanupAction.Trash)} {Verb(GlpiCleanupAction.Trash)}, "
            + $"{Count(GlpiCleanupAction.Rekey)} {(dryRun ? "to get" : "given")} the current Atlas id, {Count(GlpiCleanupAction.Leave)} left"
            + (failed > 0 ? $", {failed} failed." : "."));
    }
}

/// <summary>
/// <c>Atlas.Host glpi-cleanup dry-run|trash</c> (D-94): the clean-up as a command of the host, run beside the running one in
/// its container (<c>stacks/atlas/glpi-cleanup.sh</c> in CLorat/tarol-deploy), with its configuration: Atlas's current
/// items from the read models in PostgreSQL, GLPI through <c>Atlas:Glpi</c>. Nothing is started: no web server, no projections, no jobs.
/// </summary>
public static class GlpiCleanupCommand
{
    /// <summary>The command's name, the host's first argument.</summary>
    public const string Name = "glpi-cleanup";

    /// <summary>Runs it; 0 when every step went through, 1 when one failed or nothing is current, 2 when misused or GLPI is not configured.</summary>
    public static async Task<int> Run(IServiceProvider services, IReadOnlyList<string> args, TextWriter output, CancellationToken cancellationToken)
    {
        if (args is not [Name, var mode] || mode is not ("dry-run" or "trash"))
        {
            await output.WriteLineAsync($"usage: Atlas.Host {Name} dry-run|trash");
            return 2;
        }
        if (GlpiSyncEffect.Options(services.GetRequiredService<IConfiguration>()) is not { } options)
        {
            await output.WriteLineAsync($"GLPI is not configured ({GlpiSyncEffect.Section}).");
            return 2;
        }
        var (items, links) = await GlpiSyncEffect.Read(GlpiSyncEffect.Rows(services.GetRequiredService<IReadModels>(),
            services.GetRequiredService<IProjectionPositions>(), (Id<ITenant>)AtlasSignIn.SeedTenant(services)), cancellationToken);
        // what the sync writes now, and whatever it wrote and still has a link for: both are current
        var current = items.Select(i => i.Key).Concat(links.Select(l => l.Item)).ToHashSet(StringComparer.Ordinal);
        if (current.Count == 0)
        {
            await output.WriteLineAsync("Atlas holds no current items (is this Atlas's database?); nothing is cleaned up.");
            return 1;
        }
        await using var glpi = new GlpiClient(services.GetRequiredService<IHttpClientFactory>().CreateClient("glpi"), options);
        var dryRun = mode == "dry-run";
        var plan = await new GlpiCleanup(glpi).Run(current, items, dryRun, cancellationToken);
        GlpiCleanup.Report(plan, dryRun, output);
        return plan.Steps.Any(s => s.Failure is not null) ? 1 : 0;
    }
}
