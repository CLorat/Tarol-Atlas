namespace Tarol.Atlas.Language.Editing;

/// <summary>
/// One step of an item path: the construct's statement name (<c>zone</c>, <c>element</c>, <c>interface</c>, <c>connection</c>,
/// <c>rule</c> …) and its identifier.
/// </summary>
/// <remarks>
/// The identifier is the item's <c>id</c>; for constructs without one it is their header values joined by <c>-&gt;</c>
/// (a top-level connection <c>web-&gt;db:pg</c>, an element's connection <c>db:pg</c>, an access <c>app</c>, a VPN pool by its
/// profile), and for <c>covers</c> its position, <c>#1</c>.
/// </remarks>
public sealed record ItemKey(string Kind, string Id)
{
    public override string ToString() => $"{Kind}:{Id}";
}

/// <summary>
/// Where an item is: <c>element:checkout-api</c>, <c>element:checkout-api/interface:https</c>,
/// <c>element:checkout-api/connection:orders-db:postgres</c>. The first step is found in any file and at any depth (nested zones
/// and elements); the next steps are inside the item before.
/// </summary>
public sealed record ItemPath(IReadOnlyList<ItemKey> Steps)
{
    /// <summary>Reads <c>kind:id/kind:id</c>; an id may contain <c>:</c> (the first one separates the kind).</summary>
    public static ItemPath Parse(string text)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(text);
        var steps = new List<ItemKey>();
        foreach (var part in text.Split('/'))
        {
            var colon = part.IndexOf(':', StringComparison.Ordinal);
            if (colon <= 0 || colon == part.Length - 1)
            {
                throw new FormatException($"\"{part}\" is not kind:id (in \"{text}\")");
            }

            steps.Add(new ItemKey(part[..colon], part[(colon + 1)..]));
        }

        return new ItemPath(steps);
    }

    public static ItemPath Of(string kind, string id) => new([new ItemKey(kind, id)]);

    public override string ToString() => string.Join('/', Steps);

    public bool Equals(ItemPath? other) => other is not null && Steps.SequenceEqual(other.Steps);

    public override int GetHashCode() => Steps.Aggregate(0, (h, s) => HashCode.Combine(h, s));
}

/// <summary>A property and its value as text.</summary>
/// <param name="Value">One value, several for a list, <c>true</c> / <c>false</c> for a flag.</param>
/// <param name="Property">The statement name (<c>runs-on</c>, <c>tags</c>) or the key (<c>parent</c>); <c>cia.c</c> and
/// <c>meta.rack</c> reach into nested blocks.</param>
public sealed record PropertyValue(string Property, IReadOnlyList<string> Value);

/// <summary>A change to the landscape, applied to the node tree and written back by the printer (ADR-003 §4).</summary>
public abstract record EditOperation;

/// <summary>Sets a property of an item, or removes it.</summary>
/// <param name="Item">The item.</param>
/// <param name="Property">As in <see cref="PropertyValue"/>.</param>
/// <param name="Value">The new value; null removes the property.</param>
/// <param name="Expected">When given, the edit is refused with <c>conflict</c> unless the property still has this value
/// (<see cref="Expectation.Absent"/>: it is not set). Two editors changing the same field never overwrite each other.</param>
public sealed record SetProperty(ItemPath Item, string Property, IReadOnlyList<string>? Value, Expectation? Expected = null) : EditOperation;

/// <summary>What a property is expected to hold before an edit.</summary>
public sealed record Expectation(IReadOnlyList<string>? Value)
{
    public static Expectation Absent { get; } = new((IReadOnlyList<string>?)null);
}

/// <summary>Adds an item.</summary>
/// <param name="Kind">The statement name: <c>element</c>, <c>zone</c>, <c>connection</c>, <c>interface</c> …</param>
/// <param name="Properties">Its properties, the header (<c>id</c>, <c>name</c>; <c>from</c>, <c>to</c>) included.</param>
/// <param name="Parent">The item it goes into (an element's interface or connection, a nested zone); null for the top level.</param>
/// <param name="File">The file for a top-level item; null to let the editor choose (where similar items are).</param>
public sealed record AddItem(string Kind, IReadOnlyList<PropertyValue> Properties, ItemPath? Parent = null, string? File = null) : EditOperation;

/// <summary>Removes an item with everything inside it.</summary>
public sealed record RemoveItem(ItemPath Item) : EditOperation;

/// <summary>Moves an item into another item (<paramref name="Parent"/>) or to the top level of a file.</summary>
public sealed record MoveItem(ItemPath Item, ItemPath? Parent = null, string? File = null) : EditOperation;

/// <summary>Why an edit was refused.</summary>
/// <param name="Code"><see cref="EditCodes"/>.</param>
/// <param name="Message">For people.</param>
/// <param name="Current">For <c>conflict</c>: the property's value now (null: not set).</param>
public sealed record EditError(string Code, string Message, IReadOnlyList<string>? Current = null);

/// <summary>A file written by an edit.</summary>
public sealed record ChangedFile(string Path, string Text);

/// <summary>The files an edit changed (path order), or why it was refused (then nothing changed).</summary>
public sealed record EditResult(IReadOnlyList<ChangedFile> Files, EditError? Error)
{
    public bool Ok => Error is null;
}

/// <summary>The codes of <see cref="EditError"/>.</summary>
public static class EditCodes
{
    /// <summary>The item, its parent or the property's construct does not exist.</summary>
    public const string NotFound = "not-found";

    /// <summary>The path names more than one item (duplicate ids).</summary>
    public const string Ambiguous = "ambiguous";

    /// <summary>The property changed since the editor read it.</summary>
    public const string Conflict = "conflict";

    /// <summary>The operation does not fit the language (unknown property, wrong number of values, duplicate id, bad file name).</summary>
    public const string Invalid = "invalid";

    /// <summary>Not possible yet: YAML files, renaming ids.</summary>
    public const string Unsupported = "unsupported";
}
