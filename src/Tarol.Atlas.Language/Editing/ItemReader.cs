using Tarol.Atlas.Language.Services;

namespace Tarol.Atlas.Language.Editing;

/// <summary>A property the viewer's form can set: its name for <see cref="SetProperty"/>, its shape and the allowed values.</summary>
/// <param name="Property">The statement name, <c>cia.c</c> for one inside a block.</param>
/// <param name="Kind"><c>text</c>, <c>list</c> or <c>flag</c>.</param>
/// <param name="Values">The allowed values; empty when any text is allowed.</param>
/// <param name="References">The kinds of items the value names (<c>zone</c>, <c>element</c> …); empty for plain text.</param>
public sealed record EditableField(string Property, string Kind, IReadOnlyList<string> Values, IReadOnlyList<string> References);

/// <summary>An item as written: where it is, the properties set on it (not inherited ones) and what can be set.</summary>
/// <param name="Path">The item path for edit operations.</param>
/// <param name="Kind">The statement name (<c>element</c>, <c>connection</c> …).</param>
/// <param name="File">The file it is declared in.</param>
/// <param name="Line">The line of its declaration (1-based).</param>
/// <param name="Fields">The properties the form can set.</param>
/// <param name="Values">Property → values as written (<c>cia.c</c> for nested ones; free blocks like <c>meta</c> left out).</param>
public sealed record ItemDetails(
    string Path,
    string Kind,
    string File,
    int Line,
    IReadOnlyDictionary<string, IReadOnlyList<string>> Values,
    IReadOnlyList<EditableField> Fields);

/// <summary>Reads items for the viewer's edit form (ADR-003 §4): the declared values an edit starts from.</summary>
public static class ItemReader
{
    /// <summary>The item at <paramref name="path"/>, or null when there is none (or more than one).</summary>
    public static ItemDetails? Read(IEnumerable<(string Path, string Text)> files, ItemPath path)
    {
        ArgumentNullException.ThrowIfNull(path);
        ItemDetails? found = null;
        var count = 0;
        foreach (var item in All(files))
        {
            if (Matches(item, path))
            {
                found ??= item;
                count++;
            }
        }

        return count == 1 ? found : null;
    }

    /// <summary>The innermost item declared on <paramref name="line"/> of <paramref name="file"/> (a connection from the analysis).</summary>
    public static ItemDetails? At(IEnumerable<(string Path, string Text)> files, string file, int line) =>
        All(files).Where(i => i.File == file && i.Line == line).LastOrDefault();

    private static bool Matches(ItemDetails item, ItemPath path) => item.Path == path.ToString();

    /// <summary>Every item of every file with its full path, in source order (parents before their children).</summary>
    private static IEnumerable<ItemDetails> All(IEnumerable<(string Path, string Text)> files)
    {
        ArgumentNullException.ThrowIfNull(files);
        foreach (var (file, text) in files)
        {
            var root = LandscapeLoader.Parse(file, text, new DiagnosticBag()).Root;
            foreach (var item in Items(file, root, Schema.File, []))
            {
                yield return item;
            }
        }
    }

    private static IEnumerable<ItemDetails> Items(string file, MapNode map, TypeDef type, List<ItemKey> prefix)
    {
        foreach (var field in type.Fields.Where(f => f.Kind == FieldKind.Items && f.Type is not null))
        {
            var items = map.Items(field.Key);
            for (var i = 0; i < items.Count; i++)
            {
                var item = items[i];
                var key = new ItemKey(LandscapeEditor.KindOf(field), LandscapeEditor.IdOf(item, field.Type!, i));
                // zones, elements and locations are found by id anywhere, so their paths start with them
                var anywhere = key.Kind is "zone" or "element" || field.Type == Schema.Location;
                List<ItemKey> path = anywhere && item.Str("id") is not null ? [key] : [.. prefix, key];
                yield return Details(file, item, field.Type!, new ItemPath(path), key.Kind);
                foreach (var inner in Items(file, item, field.Type!, path))
                {
                    yield return inner;
                }
            }
        }
    }

    private static ItemDetails Details(string file, MapNode item, TypeDef type, ItemPath path, string kind)
    {
        var values = new SortedDictionary<string, IReadOnlyList<string>>(StringComparer.Ordinal);
        Collect(item, type, "", values);
        var fields = new List<EditableField>();
        Editable(type, "", fields);
        return new ItemDetails(path.ToString(), kind, file, item.Span.Line, values, fields);
    }

    private static void Collect(MapNode map, TypeDef type, string prefix, SortedDictionary<string, IReadOnlyList<string>> values)
    {
        foreach (var entry in map.Entries)
        {
            var field = type.ByKey(entry.Key);
            if (field is null || field.Kind is FieldKind.Items or FieldKind.KeyedList or FieldKind.Free)
            {
                continue;
            }

            if (field.Kind == FieldKind.Nested && field.Type is not null && entry.Value is MapNode inner)
            {
                Collect(inner, field.Type, $"{prefix}{field.Dsl}.", values);
                continue;
            }

            values[prefix + field.Dsl] = entry.Value switch
            {
                ScalarNode s => [s.Value],
                ListNode l => [.. l.Items.OfType<ScalarNode>().Select(s => s.Value)],
                _ => [],
            };
        }
    }

    private static void Editable(TypeDef type, string prefix, List<EditableField> fields)
    {
        foreach (var field in type.Fields)
        {
            switch (field.Kind)
            {
                case FieldKind.Text or FieldKind.List or FieldKind.Flag when !(field.Key == "id" && prefix.Length == 0):
                    var kind = field.Kind switch { FieldKind.Text => "text", FieldKind.List => "list", _ => "flag" };
                    fields.Add(new EditableField(prefix + field.Dsl, kind, Vocabulary.ValuesOf(type, field.Key),
                        Vocabulary.ReferencesOf(type, field.Key)));
                    break;
                case FieldKind.Nested when field.Type is not null && prefix.Length == 0:
                    Editable(field.Type, field.Dsl + ".", fields);
                    break;
            }
        }
    }
}
