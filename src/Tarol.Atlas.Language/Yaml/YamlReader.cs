using YamlDotNet.Core;
using YamlDotNet.RepresentationModel;

namespace Tarol.Atlas.Language.Yaml;

/// <summary>
/// Reads a landscape file in the prototype's YAML format into the node tree. Keys are checked against the <see cref="Schema"/>
/// (unknown keys are <c>unknown-property</c>), values are brought into the shapes the DSL produces (a lone value for a list,
/// a lone map for an item list, a string for an item with a header such as a role's access).
/// </summary>
public static class YamlReader
{
    public static MapNode Read(string text, string file, DiagnosticBag diagnostics)
    {
        ArgumentNullException.ThrowIfNull(diagnostics);
        var stream = new YamlStream();
        try
        {
            stream.Load(new StringReader(text));
        }
        catch (YamlException e)
        {
            var message = e.InnerException?.Message ?? e.Message;
            diagnostics.Error(Codes.YamlSyntax, Clean(message), new SourceSpan(file, (int)e.Start.Line, (int)e.Start.Column));
            return new MapNode(SourceSpan.OfFile(file));
        }

        if (stream.Documents.Count == 0 || IsNull(stream.Documents[0].RootNode))
        {
            return new MapNode(new SourceSpan(file, 1, 1));
        }

        if (stream.Documents.Count > 1)
        {
            diagnostics.Error(Codes.YamlSyntax, "a file holds one YAML document – split the documents (---) into files",
                At(stream.Documents[1].RootNode, file));
        }

        var root = stream.Documents[0].RootNode;
        if (root is not YamlMappingNode)
        {
            diagnostics.Error(Codes.InvalidFile, "top level must be a mapping", At(root, file));
            return new MapNode(At(root, file));
        }

        var shaped = new Shaper(file, diagnostics).Shape((YamlMappingNode)root, Schema.File);
        AttachComments(text, shaped);
        return shaped;
    }

    /// <summary>
    /// Carries full-line <c># comments</c> over to the statement on the next line, so <c>atlas convert</c> keeps them (the
    /// YAML library drops comments). A blank line before a comment block becomes a blank line before the statement.
    /// </summary>
    private static void AttachComments(string text, MapNode root)
    {
        var lines = text.Replace("\r\n", "\n", StringComparison.Ordinal).Split('\n');
        var targets = new Dictionary<int, (Node Node, int Rank)>();

        void Offer(int line, Node node, int rank)
        {
            if (!targets.TryGetValue(line, out var t) || rank < t.Rank)
            {
                targets[line] = (node, rank);
            }
        }

        void Walk(MapNode map, TypeDef? type, int depth)
        {
            foreach (var entry in map.Entries)
            {
                var field = type?.ByKey(entry.Key);
                if (type is not null && type.Header.Contains(entry.Key))
                {
                    continue;
                }

                if (field?.Kind == FieldKind.Items && entry.Value is ListNode items)
                {
                    var first = true;
                    foreach (var item in items.Items.OfType<MapNode>())
                    {
                        // an item starts on the line of its "- "; the comment before "zones:" goes to the first item
                        Offer(item.Span.Line, item, depth * 2);
                        if (first)
                        {
                            Offer(entry.KeySpan.Line, item, (depth * 2) + 1);
                            first = false;
                        }

                        Walk(item, field.Type, depth + 1);
                    }

                    continue;
                }

                Offer(entry.KeySpan.Line, entry.Value, (depth * 2) + 1);
                if (entry.Value is MapNode nested)
                {
                    Walk(nested, field?.Type, depth + 1);
                }
            }
        }

        Walk(root, Schema.File, 0);

        for (var i = 0; i < lines.Length; i++)
        {
            if (!IsComment(lines[i]))
            {
                continue;
            }

            var start = i;
            var block = new List<string>();
            var gap = false;
            for (; i < lines.Length && (IsComment(lines[i]) || lines[i].Trim().Length == 0); i++)
            {
                if (IsComment(lines[i]))
                {
                    if (gap && block.Count > 0)
                    {
                        block.Add(Comment.Blank);
                    }

                    var c = lines[i].Trim()[1..];
                    block.Add(c.StartsWith(' ') ? c[1..] : c);
                    gap = false;
                }
                else
                {
                    gap = true;
                }
            }

            if (gap && block.Count > 0)
            {
                block.Add(Comment.Blank);
            }

            // i is now the statement's line (0-based); YAML marks are 1-based
            if (i < lines.Length && targets.TryGetValue(i + 1, out var target))
            {
                var kept = block.SkipWhile(c => c.StartsWith("yaml-language-server:", StringComparison.Ordinal) || c.Trim().Length == 0)
                    .ToList();
                while (kept.Count > 0 && kept[^1].Trim().Length == 0 && kept[^1] != Comment.Blank)
                {
                    kept.RemoveAt(kept.Count - 1);
                }

                target.Node.Comments = [.. target.Node.Comments, .. kept];
                target.Node.BlankBefore |= start > 0 && lines[start - 1].Trim().Length == 0;
            }

            i--;
        }

        static bool IsComment(string line) => line.TrimStart().StartsWith('#');
    }

    private static string Clean(string message)
    {
        // "(Line: 3, Col: 5, Idx: 20) - (Line: 3, Col: 6, Idx: 21): While scanning …" → the message alone
        var i = message.IndexOf("): ", StringComparison.Ordinal);
        return i >= 0 && message.StartsWith('(') ? message[(i + 3)..] : message;
    }

    internal static SourceSpan At(YamlNode node, string file) => new(file, (int)node.Start.Line, (int)node.Start.Column);

    private static bool IsNull(YamlNode node) =>
        node is YamlScalarNode { Style: ScalarStyle.Plain or ScalarStyle.Any } s && (s.Value is null or "" or "~" or "null" or "Null" or "NULL");

    private sealed class Shaper(string file, DiagnosticBag diagnostics)
    {
        private SourceSpan At(YamlNode node) => YamlReader.At(node, file);

        public MapNode Shape(YamlMappingNode yaml, TypeDef type)
        {
            var map = new MapNode(At(yaml));
            foreach (var (k, v) in yaml.Children)
            {
                var key = (k as YamlScalarNode)?.Value ?? "";
                var field = type.ByKey(key);
                if (field is null)
                {
                    var hint = Schema.Suggest(key, type.Fields.Select(f => f.Key));
                    var where = type == Schema.File ? "at the top level" : $"in a {type.Name}";
                    diagnostics.Error(Codes.UnknownProperty,
                        hint is not null
                            ? $"unknown key \"{key}\" {where} – did you mean \"{hint}\"?"
                            : $"unknown key \"{key}\" {where} – expected one of: {string.Join(", ", type.Fields.Select(f => f.Key))}",
                        At(k));
                    continue;
                }

                if (IsNull(v))
                {
                    continue;
                }

                var node = Value(v, field, key);
                if (node is not null)
                {
                    map.Set(field.Key, At(k), node);
                }
            }

            return map;
        }

        private Node? Value(YamlNode v, Field field, string key)
        {
            switch (field.Kind)
            {
                case FieldKind.Text:
                    if (v is YamlScalarNode s)
                    {
                        return Scalar(s);
                    }

                    return Invalid(v, $"\"{key}\" must be a single value");

                case FieldKind.Flag:
                    if (v is YamlScalarNode f)
                    {
                        var b = (f.Value ?? "").ToLowerInvariant();
                        if (b is "true" or "yes")
                        {
                            return new ScalarNode("true", At(v));
                        }

                        if (b is "false" or "no")
                        {
                            return new ScalarNode("false", At(v));
                        }
                    }

                    return Invalid(v, $"\"{key}\" must be true or false");

                case FieldKind.List:
                    if (v is YamlScalarNode one)
                    {
                        return new ListNode([Scalar(one)], At(v));
                    }

                    if (v is YamlSequenceNode seq)
                    {
                        var items = new List<Node>();
                        foreach (var item in seq.Children)
                        {
                            if (item is YamlScalarNode si)
                            {
                                items.Add(Scalar(si));
                            }
                            else
                            {
                                Invalid(item, $"\"{key}\" is a list of values, not of objects");
                            }
                        }

                        return new ListNode(items, At(v));
                    }

                    return Invalid(v, $"\"{key}\" must be a value or a list of values");

                case FieldKind.Nested:
                    if (v is YamlMappingNode m)
                    {
                        return Shape(m, field.Type!);
                    }

                    return Invalid(v, $"\"{key}\" must be a mapping");

                case FieldKind.Items:
                    var list = v is YamlSequenceNode sq ? sq.Children.ToList() : [v];
                    var maps = new List<Node>();
                    foreach (var item in list)
                    {
                        if (item is YamlMappingNode im)
                        {
                            maps.Add(Shape(im, field.Type!));
                        }
                        else if (item is YamlScalarNode sc && field.Type!.Header.Count > 0)
                        {
                            // `access: [erp:api]` – the value is the header (here: to)
                            var map = new MapNode(At(item));
                            map.Set(field.Type.Header[0], At(item), Scalar(sc));
                            maps.Add(map);
                        }
                        else
                        {
                            Invalid(item, $"the entries of \"{key}\" must be mappings");
                        }
                    }

                    return new ListNode(maps, At(v));

                case FieldKind.Free:
                    return Free(v);

                case FieldKind.KeyedList:
                    if (v is not YamlMappingNode km)
                    {
                        return Invalid(v, $"\"{key}\" must be a mapping of lists");
                    }

                    var keyed = new MapNode(At(v));
                    foreach (var (lk, lv) in km.Children)
                    {
                        var items = lv is YamlSequenceNode ls
                            ? ls.Children.OfType<YamlScalarNode>().Select(Scalar).Cast<Node>().ToList()
                            : lv is YamlScalarNode lsc && !IsNull(lsc) ? [Scalar(lsc)] : [];
                        keyed.Set(((YamlScalarNode)lk).Value ?? "", At(lk), new ListNode(items, At(lv)));
                    }

                    return keyed;

                default:
                    return null;
            }
        }

        private Node Free(YamlNode v) => v switch
        {
            YamlScalarNode s => Scalar(s),
            YamlSequenceNode q => new ListNode([.. q.Children.Select(Free)], At(v)),
            YamlMappingNode m => FreeMap(m),
            _ => new ScalarNode("", At(v)),
        };

        private MapNode FreeMap(YamlMappingNode m)
        {
            var map = new MapNode(At(m));
            foreach (var (k, v) in m.Children)
            {
                map.Set(((YamlScalarNode)k).Value ?? "", At(k), Free(v));
            }

            return map;
        }

        private ScalarNode Scalar(YamlScalarNode s) =>
            new(s.Value ?? "", At(s), s.Style is ScalarStyle.DoubleQuoted or ScalarStyle.SingleQuoted);

        private Node? Invalid(YamlNode v, string message)
        {
            diagnostics.Error(Codes.InvalidValue, message, At(v));
            return null;
        }
    }
}
