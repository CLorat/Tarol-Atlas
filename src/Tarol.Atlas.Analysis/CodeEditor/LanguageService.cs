using Tarol.Atlas.Language;
using Tarol.Atlas.Language.Services;

namespace Tarol.Atlas.Analysis.CodeEditor;

/// <summary>A suggestion: <see cref="Label"/> replaces the text from <see cref="CompletionList.From"/> to the cursor.</summary>
/// <param name="Label">The text to insert.</param>
/// <param name="Type"><c>keyword</c>, <c>value</c> or the kind of item (<c>element</c>, <c>zone</c> …).</param>
/// <param name="Detail">The item's name, or what a keyword opens (<c>{ … }</c>).</param>
public sealed record CompletionItem(string Label, string Type, string? Detail = null);

/// <param name="From">Where the word being completed starts (UTF-16 offset).</param>
/// <param name="Items">The suggestions for the context; the editor filters them by what is typed.</param>
public sealed record CompletionList(int From, List<CompletionItem> Items);

/// <summary>A place in a file: 1-based line and column.</summary>
public sealed record SourceLocation(string File, int Line, int Column);

/// <summary>What the word under the cursor is.</summary>
/// <param name="From">Where the word starts.</param>
/// <param name="To">Where it ends.</param>
/// <param name="Markdown">The explanation.</param>
/// <param name="Definition">Where the named item is declared, for a reference.</param>
public sealed record HoverInfo(int From, int To, string Markdown, SourceLocation? Definition);

/// <summary>A problem in the checked file (a syntax error, a binding error or a finding located there).</summary>
public sealed record FileProblem(string Severity, string Code, string Message, int Line, int Column);

/// <summary>
/// The code editor's language service (ADR-003 §5): completion, hover, go to definition and checking for one file of a
/// landscape, with the editor's unsaved text in place of the file. Positions are UTF-16 offsets, as browsers count them.
/// </summary>
public static class LanguageService
{
    /// <summary>A declared item: its kind, its id (<c>element:interface</c> for an interface), its name and description.</summary>
    public sealed record Item(string Kind, string Id, string? Name, string? Description, SourceSpan Span, MapNode Node);

    /// <summary>Every declared item of the landscape, from the node trees (works while the model has errors).</summary>
    public static List<Item> Index(LoadResult load)
    {
        ArgumentNullException.ThrowIfNull(load);
        var items = new List<Item>();
        foreach (var f in load.Files)
        {
            Walk(Schema.File, f.Root, null, items);
        }

        return items;
    }

    private static void Walk(TypeDef type, MapNode map, string? owner, List<Item> items)
    {
        foreach (var field in type.Fields)
        {
            if (field is { Kind: FieldKind.Items, Type: { } itemType })
            {
                foreach (var item in map.Items(field.Key))
                {
                    var id = item.Str("id");
                    if (id is not null)
                    {
                        var kind = itemType.Name;
                        var full = kind == "interface" && owner is not null ? $"{owner}:{id}" : id;
                        items.Add(new Item(kind, full, item.Str("name") ?? item.Str("title"), item.Str("description"), item.Text("id")!.Span, item));
                    }

                    Walk(itemType, item, itemType == Schema.Element ? id : owner, items);
                }
            }
            else if (field is { Kind: FieldKind.Nested, Type: { } nested } && map.Obj(field.Key) is { } obj)
            {
                Walk(nested, obj, owner, items);
            }
        }
    }

    /// <summary>The files with <paramref name="path"/> replaced by the editor's <paramref name="text"/>.</summary>
    public static LoadResult Load(IReadOnlyDictionary<string, string> files, string path, string text)
    {
        ArgumentNullException.ThrowIfNull(files);
        var all = new SortedDictionary<string, string>(files.ToDictionary(), StringComparer.Ordinal) { [path] = text };
        return LandscapeLoader.LoadTexts(all.Select(f => (f.Key, f.Value)));
    }

    public static CompletionList Complete(IReadOnlyDictionary<string, string> files, string path, string text, int offset)
    {
        var context = CursorContext.At(text, offset);
        var items = new List<CompletionItem>();
        switch (context.Kind)
        {
            case CursorKind.Keyword when context.Type is { } type:
                foreach (var f in type.Fields.Where(f => f.Key != "id" && f.Dsl != "->"))
                {
                    items.Add(new CompletionItem(f.Dsl, "keyword", f.Kind switch
                    {
                        FieldKind.Items => $"{f.Dsl} <id> {{ … }}",
                        FieldKind.Nested or FieldKind.Free => $"{f.Dsl} {{ … }}",
                        FieldKind.List => "values, comma separated",
                        FieldKind.Flag => "flag",
                        _ => Vocabulary.ValuesOf(type, f.Key) is { Count: > 0 } v ? string.Join(" | ", v) : null,
                    }));
                }

                break;
            case CursorKind.Value when context is { Type: { } type, Key: { } key }:
                foreach (var v in Vocabulary.ValuesOf(type, key))
                {
                    items.Add(new CompletionItem(v, "value"));
                }

                var kinds = Vocabulary.ReferencesOf(type, key);
                if (kinds.Count > 0)
                {
                    foreach (var item in Index(Load(files, path, text)).Where(i => kinds.Contains(i.Kind))
                        .OrderBy(i => kinds.ToList().IndexOf(i.Kind)).DistinctBy(i => (i.Kind, i.Id)))
                    {
                        items.Add(new CompletionItem(item.Id, item.Kind, item.Name));
                    }

                    if (type.Name is "rule" or "deny" or "require-encryption" && key is "from" or "to")
                    {
                        items.Add(new CompletionItem("any", "value", "any address"));
                    }
                }

                break;
            default:
                break;
        }

        return new CompletionList(context.Start, items);
    }

    public static HoverInfo? Hover(IReadOnlyDictionary<string, string> files, string path, string text, int offset)
    {
        var (from, to) = WordAt(text, offset);
        if (from == to)
        {
            return null;
        }

        var word = text[from..to].Trim('"');
        var context = CursorContext.At(text, from);
        if (context is { Kind: CursorKind.Keyword, Type: { } type } && type.ByDsl(word) is { } field)
        {
            var values = Vocabulary.ValuesOf(type, field.Key);
            var refs = Vocabulary.ReferencesOf(type, field.Key);
            var what = field.Kind switch
            {
                FieldKind.Items => $"declares a {field.Type?.Name}",
                FieldKind.Nested => "a block",
                FieldKind.Free => "free keys and values",
                FieldKind.Flag => "a flag (alone: yes; `no` / `false`)",
                FieldKind.List => "a list (comma separated)",
                _ => "one value",
            };
            var more = values.Count > 0 ? $"\n\nOne of {string.Join(", ", values.Select(v => $"`{v}`"))}."
                : refs.Count > 0 ? $"\n\nNames a {string.Join(" or ", refs)}." : "";
            return new HoverInfo(from, to, $"**{word}** – {type.Name} property: {what}.{more}", null);
        }

        var item = Find(files, path, text, from, word);
        if (item is null)
        {
            return null;
        }

        var md = new System.Text.StringBuilder();
        md.Append(System.Globalization.CultureInfo.InvariantCulture, $"**{item.Kind} `{item.Id}`**");
        if (item.Name is not null && item.Name != item.Id)
        {
            md.Append(" – ").Append(item.Name);
        }

        if (item.Description is not null)
        {
            md.Append("\n\n").Append(item.Description);
        }

        foreach (var key in new[] { "kind", "zone", "systems", "trust", "owner", "criticality", "tech" })
        {
            if (item.Node.Strs(key) is { Count: > 0 } v)
            {
                md.Append(System.Globalization.CultureInfo.InvariantCulture, $"\n\n{key}: {string.Join(", ", v)}");
            }
        }

        var at = Location(item);
        md.Append(System.Globalization.CultureInfo.InvariantCulture, $"\n\n*{at.File}:{at.Line}*");
        return new HoverInfo(from, to, md.ToString(), at);
    }

    public static SourceLocation? Definition(IReadOnlyDictionary<string, string> files, string path, string text, int offset)
    {
        var (from, to) = WordAt(text, offset);
        return from == to ? null : Find(files, path, text, from, text[from..to].Trim('"')) is { } item ? Location(item) : null;
    }

    /// <summary>Syntax and binding errors of the file and the findings located in it, with the other files as they are.</summary>
    public static List<FileProblem> Check(IReadOnlyDictionary<string, string> files, string path, string text, DateOnly today)
    {
        var analysis = Checker.Analyze(Load(files, path, text), new AnalyzeOptions { Now = today });
        return [.. analysis.Findings.Where(f => f.File == path && f.Accepted != true)
            .Select(f => new FileProblem(f.Severity, f.Code, f.Message, f.Line ?? 1, f.Column ?? 1))
            .OrderBy(p => p.Line).ThenBy(p => p.Column)];
    }

    /// <summary>The item a word names, in the reference's context (a zone id after <c>zone</c>, an element after <c>-&gt;</c> …).</summary>
    private static Item? Find(IReadOnlyDictionary<string, string> files, string path, string text, int from, string word)
    {
        var context = CursorContext.At(text, from);
        var kinds = context is { Kind: CursorKind.Value, Type: { } type, Key: { } key } ? Vocabulary.ReferencesOf(type, key) : [];
        var index = Index(Load(files, path, text));
        if (kinds.Count > 0)
        {
            return index.Find(i => kinds.Contains(i.Kind) && i.Id == word);
        }

        // a header id (the item itself) or a word in a property nothing is known about: any item with that id
        var line = text[..from].Count(c => c == '\n') + 1;
        return index.Find(i => i.Id == word && i.Span.File == path && i.Span.Line == line) ?? index.Find(i => i.Id == word);
    }

    private static SourceLocation Location(Item item) => new(item.Span.File, item.Span.Line, item.Span.Column);

    private static (int From, int To) WordAt(string text, int offset)
    {
        offset = Math.Clamp(offset, 0, text.Length);
        var from = offset;
        while (from > 0 && CursorContext.IsWordChar(text[from - 1]))
        {
            from--;
        }

        var to = offset;
        while (to < text.Length && CursorContext.IsWordChar(text[to]))
        {
            to++;
        }

        return (from, to);
    }
}
