using System.Globalization;
using System.Text;

namespace Tarol.Atlas.Language.Printing;

/// <summary>
/// Writes the node tree as canonical Atlas DSL (<c>atlas format</c>, <c>atlas convert</c>): statements in source order, two
/// spaces per level, small objects on one line, comments kept.
/// </summary>
public static class Printer
{
    private const int MaxWidth = 120;
    private const string Indent = "  ";

    public static string Print(MapNode root)
    {
        ArgumentNullException.ThrowIfNull(root);
        var sb = new StringBuilder();
        var lines = Body(root, Schema.File, 0, top: true);
        foreach (var line in lines)
        {
            sb.Append(line).Append('\n');
        }

        return sb.ToString();
    }

    /// <summary>A statement to print: its lines and how it is ordered.</summary>
    private sealed record Printed(Node Node, string Kind, List<string> Lines);

    /// <param name="map">The object to print.</param>
    /// <param name="type">Its construct.</param>
    /// <param name="level">How deep the block is nested (for the line width).</param>
    /// <param name="top">The file's top level, where statements of different kinds are separated by blank lines.</param>
    private static List<string> Body(MapNode map, TypeDef type, int level, bool top)
    {
        var statements = new List<Printed>();
        // the header values that are set in order are written after the statement name, not as statements
        var printedHeader = type.Header.TakeWhile(map.Has).ToHashSet(StringComparer.Ordinal);
        foreach (var entry in map.Entries)
        {
            var field = type.ByKey(entry.Key);
            if (field is null || printedHeader.Contains(entry.Key))
            {
                continue;
            }

            switch (field.Kind)
            {
                case FieldKind.Items:
                    foreach (var item in ((entry.Value as ListNode)?.Items ?? [entry.Value]).OfType<MapNode>())
                    {
                        statements.Add(new(item, field.Dsl, Item(item, field, level)));
                    }

                    break;
                case FieldKind.KeyedList when entry.Value is MapNode keyed:
                    foreach (var e in keyed.Entries)
                    {
                        statements.Add(new(e.Value, field.Dsl, Decorate(e.Value, [$"{field.Dsl} {Word(e.Key)} {Values(e.Value)}"])));
                    }

                    break;
                default:
                    statements.Add(new(entry.Value, field.Dsl, Decorate(entry.Value, Property(field, entry.Value, level))));
                    break;
            }
        }

        // keep the order of the source (several files' spans are compared by line only within one map, which is one file)
        var ordered = statements
            .Select((s, i) => (s, i))
            .OrderBy(x => x.s.Node.Span.Line <= 0 ? int.MaxValue : x.s.Node.Span.Line)
            .ThenBy(x => x.s.Node.Span.Column)
            .ThenBy(x => x.i)
            .Select(x => x.s)
            .ToList();

        var lines = new List<string>();
        Printed? previous = null;
        foreach (var s in ordered)
        {
            if (previous is not null)
            {
                var multi = CodeLines(s.Lines) > 1;
                var prevMulti = CodeLines(previous.Lines) > 1;
                var blank = s.Node.BlankBefore
                    || (top && (s.Kind != previous.Kind || multi || prevMulti))
                    || (!top && multi && (s.Kind != previous.Kind || prevMulti));
                if (blank)
                {
                    lines.Add("");
                }
            }

            lines.AddRange(s.Lines);
            previous = s;
        }

        if (map.EndComments.Count > 0)
        {
            if (lines.Count > 0)
            {
                lines.Add("");
            }

            lines.AddRange(map.EndComments.Select(Line));
        }

        return lines;
    }

    private static List<string> Decorate(Node node, List<string> lines)
    {
        var result = new List<string>();
        foreach (var c in node.Comments)
        {
            result.Add(Line(c));
        }

        if (lines.Count > 0 && node.TrailingComment is { } trailing)
        {
            lines[0] += " // " + trailing;
        }

        result.AddRange(lines);
        return result;
    }

    private static string Line(string comment) =>
        comment == Comment.Blank ? "" : comment.Length == 0 ? "//" : comment.StartsWith("/ ", StringComparison.Ordinal) ? "//" + comment : "// " + comment;

    private static int CodeLines(List<string> lines) =>
        lines.Count(l => l.Length > 0 && !l.TrimStart().StartsWith("//", StringComparison.Ordinal));

    private static List<string> Property(Field field, Node value, int depth) => field.Kind switch
    {
        FieldKind.Text => [$"{field.Dsl} {Value(value)}"],
        FieldKind.List => [$"{field.Dsl} {Values(value)}"],
        FieldKind.Flag => [((value as ScalarNode)?.Value ?? "true") == "false" ? $"{field.Dsl} no" : field.Dsl],
        FieldKind.Nested when value is MapNode m => Block(Head(field.Dsl, m, field.Type!), m, field.Type!, depth),
        FieldKind.Free => Block(field.Dsl, value as MapNode ?? new MapNode(value.Span), null, depth),
        _ => [],
    };

    private static List<string> Item(MapNode item, Field field, int depth)
    {
        var type = field.Type!;
        var head = type == Schema.Connection ? $"{Value(item["from"])} -> {Value(item["to"])}" : Head(field.Dsl, item, type);
        return Decorate(item, Block(head, item, type, depth));
    }

    /// <summary>The statement name and the header values that are set (<c>zone dmz DMZ</c>).</summary>
    private static string Head(string dsl, MapNode map, TypeDef type)
    {
        var header = new List<string>();
        foreach (var h in type.Header)
        {
            if (map[h] is not { } v)
            {
                break;
            }

            header.Add(Value(v));
        }

        return header.Count == 0 ? dsl : $"{dsl} {string.Join(' ', header)}";
    }

    /// <summary><c>head { … }</c>, on one line when compact and short, else one statement per line.</summary>
    private static List<string> Block(string head, MapNode map, TypeDef? type, int depth)
    {
        var inner = type is null ? FreeBody(map, depth + 1) : Body(map, type, depth + 1, top: false);
        if (inner.Count == 0)
        {
            return [head];
        }

        var simple = inner.All(l => l.Length > 0 && !l.StartsWith(' ') && !l.StartsWith("//", StringComparison.Ordinal) && !l.Contains(" // ", StringComparison.Ordinal));
        var compactType = type is null || type.Compact;
        if (compactType && simple && inner.Count <= 8)
        {
            var one = $"{head} {{ {string.Join("; ", inner)} }}";
            if (one.Length + (depth * Indent.Length) <= MaxWidth)
            {
                return [one];
            }
        }

        var lines = new List<string> { head + " {" };
        lines.AddRange(inner.Select(l => l.Length == 0 ? l : Indent + l));
        lines.Add("}");
        return lines;
    }

    private static List<string> FreeBody(MapNode map, int depth)
    {
        var lines = new List<string>();
        foreach (var e in map.Entries)
        {
            var key = Word(e.Key);
            lines.AddRange(Decorate(e.Value, e.Value switch
            {
                MapNode m => Block(key, m, null, depth),
                ListNode l => [$"{key} {Values(l)}"],
                _ => [$"{key} {Value(e.Value)}"],
            }));
        }

        lines.AddRange(map.EndComments.Select(Line));
        return lines;
    }

    private static string Values(Node? node) => node switch
    {
        ListNode l => string.Join(", ", l.Items.Select(Value)),
        null => "",
        _ => Value(node),
    };

    private static string Value(Node? node) => node switch
    {
        ScalarNode s => Word(s.Value),
        ListNode l => Values(l),
        _ => "\"\"",
    };

    /// <summary>A value as a bare word when the lexer reads it back unchanged, else in quotes.</summary>
    public static string Word(string value)
    {
        ArgumentNullException.ThrowIfNull(value);
        var bare = value.Length > 0
            && !value.StartsWith("//", StringComparison.Ordinal)
            && value != "->"
            && !value.EndsWith("->", StringComparison.Ordinal)
            && value.All(c => !char.IsWhiteSpace(c) && c is not ('{' or '}' or ';' or ',' or '"'));
        if (bare)
        {
            return value;
        }

        var sb = new StringBuilder("\"");
        foreach (var c in value)
        {
            sb.Append(c switch
            {
                '"' => "\\\"",
                '\\' => "\\\\",
                '\n' => "\\n",
                '\t' => "\\t",
                _ => c.ToString(CultureInfo.InvariantCulture),
            });
        }

        return sb.Append('"').ToString();
    }
}
