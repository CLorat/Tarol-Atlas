using Tarol.Atlas.Language.Printing;

namespace Tarol.Atlas.Language.Editing;

/// <summary>
/// Applies <see cref="EditOperation"/>s to landscape files: parses them, changes the node tree and prints the changed files with
/// the <see cref="Printer"/>, the only writer (ADR-003 §4, §6). Comments are kept; a changed file is written in the canonical
/// layout. All operations of one call succeed together or nothing changes.
/// </summary>
public static class LandscapeEditor
{
    /// <summary>Applies <paramref name="operations"/> in order to <paramref name="files"/> (path relative to the landscape, text).</summary>
    public static EditResult Apply(IEnumerable<(string Path, string Text)> files, IEnumerable<EditOperation> operations)
    {
        ArgumentNullException.ThrowIfNull(files);
        ArgumentNullException.ThrowIfNull(operations);
        var session = new Session(files);
        try
        {
            foreach (var op in operations)
            {
                session.Apply(op);
            }

            return new EditResult(session.Write(), null);
        }
        catch (EditException e)
        {
            return new EditResult([], e.Error);
        }
    }

    /// <summary>Applies one operation.</summary>
    public static EditResult Apply(IEnumerable<(string Path, string Text)> files, EditOperation operation) =>
        Apply(files, [operation]);

    /// <summary>The statement name an item path uses for the items of <paramref name="field"/>.</summary>
    public static string KindOf(Field field)
    {
        ArgumentNullException.ThrowIfNull(field);
        return field.Dsl == "->" ? "connection" : field.Dsl;
    }

    /// <summary>The identifier of an item in an <see cref="ItemKey"/> (see there).</summary>
    public static string IdOf(MapNode item, TypeDef type, int index)
    {
        ArgumentNullException.ThrowIfNull(item);
        ArgumentNullException.ThrowIfNull(type);
        if (item.Str("id") is { } id)
        {
            return id;
        }

        return type.Header.Count == 0 ? $"#{index + 1}" : string.Join("->", type.Header.Select(h => item.Str(h) ?? ""));
    }

    private sealed class EditException(EditError error) : Exception(error.Message)
    {
        public EditError Error { get; } = error;
    }

    private static EditException Fail(string code, string message, IReadOnlyList<string>? current = null) =>
        new(new EditError(code, message, current));

    /// <summary>An item where it was found: the map whose <paramref name="Field"/> lists it.</summary>
    private sealed record Found(string File, MapNode Container, Field Field, MapNode Item)
    {
        public TypeDef Type => Field.Type!;
    }

    private sealed class Session
    {
        private readonly SortedDictionary<string, MapNode> _roots = new(StringComparer.Ordinal);
        private readonly Dictionary<string, string> _original = new(StringComparer.Ordinal);
        private readonly HashSet<string> _touched = new(StringComparer.Ordinal);

        public Session(IEnumerable<(string Path, string Text)> files)
        {
            foreach (var (path, text) in files)
            {
                _original[path] = text;
                // a file that does not read cleanly is still searchable; editing it is refused when it is written back
                _roots[path] = LandscapeLoader.Parse(path, text, new DiagnosticBag()).Root;
            }
        }

        public void Apply(EditOperation op)
        {
            switch (op)
            {
                case SetProperty set:
                    Set(set);
                    break;
                case AddItem add:
                    Add(add);
                    break;
                case RemoveItem remove:
                    Remove(remove);
                    break;
                case MoveItem move:
                    Move(move);
                    break;
                default:
                    throw Fail(EditCodes.Unsupported, $"unknown operation {op.GetType().Name}");
            }
        }

        public List<ChangedFile> Write()
        {
            var result = new List<ChangedFile>();
            foreach (var path in _touched.Order(StringComparer.Ordinal))
            {
                var text = Printer.Print(_roots[path]);
                var bag = new DiagnosticBag();
                LandscapeLoader.Parse(path, text, bag);
                if (bag.Items.FirstOrDefault(d => d.Severity == Severity.Error) is { } error)
                {
                    throw Fail(EditCodes.Invalid, $"the edit would make {path} unreadable: {error.Message}");
                }

                if (!_original.TryGetValue(path, out var before) || before != text)
                {
                    result.Add(new ChangedFile(path, text));
                }
            }

            return result;
        }

        // ---- finding items ------------------------------------------------------------------------------------------------

        private Found Find(ItemPath path)
        {
            if (path.Steps.Count == 0)
            {
                throw Fail(EditCodes.Invalid, "an empty item path");
            }

            var first = path.Steps[0];
            var matches = new List<Found>();
            foreach (var (file, root) in _roots)
            {
                Walk(file, root, Schema.File, first, matches);
            }

            var found = Single(matches, first, path);
            foreach (var step in path.Steps.Skip(1))
            {
                var field = ItemField(found.Type, step.Kind)
                    ?? throw Fail(EditCodes.NotFound, $"a {found.Type.Name} has no {step.Kind} ({path})");
                var inner = new List<Found>();
                var items = ItemsOf(found.Item, field);
                for (var i = 0; i < items.Count; i++)
                {
                    if (Matches(items[i], field.Type!, i, step.Id))
                    {
                        inner.Add(new Found(found.File, found.Item, field, items[i]));
                    }
                }

                found = Single(inner, step, path);
            }

            return found;
        }

        private static Found Single(List<Found> matches, ItemKey step, ItemPath path) => matches.Count switch
        {
            0 => throw Fail(EditCodes.NotFound, $"there is no {step.Kind} {step.Id}" + (path.Steps.Count > 1 ? $" ({path})" : "")),
            1 => matches[0],
            _ => throw Fail(EditCodes.Ambiguous,
                $"{step.Kind} {step.Id} is declared {matches.Count} times: {string.Join(", ", matches.Select(m => m.Item.Span))}"),
        };

        /// <summary>
        /// Items of the kind in <paramref name="map"/>, and nested in them (zones in zones, elements in elements, a rack in
        /// any location).
        /// </summary>
        private static void Walk(string file, MapNode map, TypeDef type, ItemKey step, List<Found> matches)
        {
            var field = ItemField(type, step.Kind);
            if (field is not null)
            {
                var items = ItemsOf(map, field);
                for (var i = 0; i < items.Count; i++)
                {
                    if (Matches(items[i], field.Type!, i, step.Id))
                    {
                        matches.Add(new Found(file, map, field, items[i]));
                    }

                    Walk(file, items[i], field.Type!, step, matches);
                }
            }

            // locations nest across levels: a rack is found in its room, floor, building and site
            if (field?.Type == Schema.Location || (type == Schema.Location && Schema.LocationLevels.Contains(step.Kind)))
            {
                foreach (var other in type.Fields.Where(f => f is { Kind: FieldKind.Items } && f.Type == Schema.Location && f != field))
                {
                    foreach (var item in ItemsOf(map, other))
                    {
                        Walk(file, item, Schema.Location, step, matches);
                    }
                }
            }
        }

        private static bool Matches(MapNode item, TypeDef type, int index, string id) =>
            item.Str("id") == id || IdOf(item, type, index) == id
            || (type.Header.Count > 0 && type.Header[0] != "id" && string.Join("->", type.Header.Select(h => item.Str(h) ?? "")) == id);

        private static Field? ItemField(TypeDef type, string kind)
        {
            var field = type.ByDsl(kind == "connection" ? "->" : kind);
            return field is { Kind: FieldKind.Items } ? field : null;
        }

        private static List<MapNode> ItemsOf(MapNode map, Field field) => [.. map.Items(field.Key)];

        private static void SetItems(MapNode map, Field field, List<MapNode> items)
        {
            if (items.Count == 0)
            {
                map.Remove(field.Key);
                return;
            }

            var keySpan = map.Entries.FirstOrDefault(e => e.Key == field.Key)?.KeySpan ?? items[0].Span;
            map.Set(field.Key, keySpan, new ListNode([.. items], items[0].Span));
        }

        private Found Editable(ItemPath path)
        {
            var found = Find(path);
            Writable(found.File);
            return found;
        }

        private static void Writable(string file)
        {
            if (!file.EndsWith(".atlas", StringComparison.OrdinalIgnoreCase))
            {
                throw Fail(EditCodes.Unsupported, $"{file} is YAML; convert it to the Atlas language first (atlas convert)");
            }
        }

        // ---- set ----------------------------------------------------------------------------------------------------------

        private void Set(SetProperty op)
        {
            var found = Editable(op.Item);
            SetValue(found.File, found.Item, found.Type, op.Property, op.Value, op.Expected, isNew: false);
            _touched.Add(found.File);
        }

        private static void SetValue(string file, MapNode item, TypeDef itemType, string property, IReadOnlyList<string>? value,
            Expectation? expected, bool isNew)
        {
            var parts = property.Split('.');
            var map = item;
            TypeDef? type = itemType;
            var created = new List<(MapNode Parent, string Key, MapNode Child)>();
            Field? field = null;
            for (var i = 0; i < parts.Length; i++)
            {
                var part = parts[i];
                var last = i == parts.Length - 1;
                if (type is null)
                {
                    // inside a free block (meta, links): keys as written
                    if (last)
                    {
                        Write(file, map, part, null, value, expected);
                        Prune(created);
                        return;
                    }

                    map = Child(file, map, part, null, value is not null, created, property);
                    continue;
                }

                field = type.ByDsl(part) ?? type.ByKey(part);
                if (field is null || field.Kind == FieldKind.KeyedList)
                {
                    var names = type.Fields.Where(f => f.Kind is not (FieldKind.Items or FieldKind.KeyedList)).Select(f => f.Dsl);
                    var hint = Schema.Suggest(part, names);
                    throw Fail(EditCodes.Invalid, $"a {type.Name} has no property `{part}`" + (hint is null ? "" : $" – did you mean `{hint}`?"));
                }

                if (field.Kind == FieldKind.Items)
                {
                    throw Fail(EditCodes.Invalid, $"`{field.Dsl}` holds items: add or remove them, do not set them");
                }

                if (field.Key == "id" && type.Header.Count > 0 && type.Header[0] == "id" && !isNew && i == 0)
                {
                    throw Fail(EditCodes.Unsupported, "renaming an id is not supported yet (references to it would break)");
                }

                if (field.Kind is FieldKind.Nested or FieldKind.Free)
                {
                    if (last)
                    {
                        throw Fail(EditCodes.Invalid,
                            $"`{field.Dsl}` is a block: name a property inside it, e.g. `{part}.{(field.Type?.Fields[0].Dsl ?? "key")}`");
                    }

                    map = Child(file, map, field.Key, field, value is not null, created, property, type);
                    type = field.Type;
                    continue;
                }

                if (!last)
                {
                    throw Fail(EditCodes.Invalid, $"`{field.Dsl}` is not a block ({property})");
                }

                Write(file, map, field.Key, (field, type), value, expected);
            }

            Prune(created);
        }

        /// <summary>The nested map under <paramref name="key"/>, created when a value is being set.</summary>
        private static MapNode Child(string file, MapNode map, string key, Field? field, bool create,
            List<(MapNode, string, MapNode)> path, string property, TypeDef? type = null)
        {
            if (map[key] is MapNode existing)
            {
                path.Add((map, key, existing));
                return existing;
            }

            if (map[key] is not null)
            {
                throw Fail(EditCodes.Invalid, $"`{key}` is a value, not a block ({property})");
            }

            var child = new MapNode(field is not null && type is not null ? SpanFor(file, map, type, field) : new SourceSpan(file, 0, 0));
            if (create)
            {
                map.Set(key, child.Span, child);
            }

            path.Add((map, key, child));
            return child;
        }

        /// <summary>Removes blocks the edit left empty (<c>cia { }</c> after its last value was removed).</summary>
        private static void Prune(List<(MapNode Parent, string Key, MapNode Child)> path)
        {
            for (var i = path.Count - 1; i >= 0; i--)
            {
                var (parent, key, child) = path[i];
                if (child.Entries.Count == 0 && ReferenceEquals(parent[key], child))
                {
                    parent.Remove(key);
                }
            }
        }

        private static void Write(string file, MapNode map, string key, (Field Field, TypeDef Type)? typed, IReadOnlyList<string>? value,
            Expectation? expected)
        {
            var old = map[key];
            if (expected is not null)
            {
                var current = Current(old);
                var want = expected.Value is null ? null : Normalize(typed?.Field, expected.Value);
                if (!SameValue(current, want))
                {
                    throw Fail(EditCodes.Conflict, $"`{key}` was changed meanwhile", current);
                }
            }

            if (value is null)
            {
                map.Remove(key);
                return;
            }

            var span = old?.Span ?? (typed is { } t ? SpanFor(file, map, t.Type, t.Field) : new SourceSpan(file, 0, 0));
            var node = Build(typed?.Field, key, value, span);
            if (old is not null)
            {
                node.Comments = old.Comments;
                node.TrailingComment = old.TrailingComment;
                node.BlankBefore = old.BlankBefore;
            }

            map.Set(key, map.Entries.FirstOrDefault(e => e.Key == key)?.KeySpan ?? span, node);
        }

        private static Node Build(Field? field, string key, IReadOnlyList<string> value, SourceSpan span)
        {
            var name = field?.Dsl ?? key;
            switch (field?.Kind)
            {
                case FieldKind.Text:
                    if (value.Count != 1)
                    {
                        throw Fail(EditCodes.Invalid, $"`{name}` takes one value, not {value.Count}");
                    }

                    return new ScalarNode(value[0], span);
                case FieldKind.List:
                    if (value.Count == 0 || value.Any(string.IsNullOrWhiteSpace))
                    {
                        throw Fail(EditCodes.Invalid, $"`{name}` needs at least one value and no empty ones (remove it instead)");
                    }

                    return new ListNode([.. value.Select(v => new ScalarNode(v, span))], span);
                case FieldKind.Flag:
                    return new ScalarNode(Normalize(field, value)![0], span);
                default:
                    // free blocks: one value or several
                    return value.Count switch
                    {
                        0 => throw Fail(EditCodes.Invalid, $"`{name}` needs a value (remove it instead)"),
                        1 => new ScalarNode(value[0], span),
                        _ => new ListNode([.. value.Select(v => new ScalarNode(v, span))], span),
                    };
            }
        }

        private static List<string>? Normalize(Field? field, IReadOnlyList<string> value)
        {
            if (field?.Kind != FieldKind.Flag)
            {
                return [.. value];
            }

            var v = value.Count == 1 ? value[0].ToLowerInvariant() : "";
            return v switch
            {
                "true" or "yes" => ["true"],
                "false" or "no" => ["false"],
                _ => throw Fail(EditCodes.Invalid, $"`{field.Dsl}` is yes or no"),
            };
        }

        private static List<string>? Current(Node? node) => node switch
        {
            ScalarNode s => [s.Value],
            ListNode l => [.. l.Items.OfType<ScalarNode>().Select(s => s.Value)],
            null => null,
            _ => [],
        };

        private static bool SameValue(List<string>? a, List<string>? b) =>
            a is null ? b is null : b is not null && a.SequenceEqual(b, StringComparer.Ordinal);

        // ---- add, remove, move --------------------------------------------------------------------------------------------

        private void Add(AddItem op)
        {
            var (file, container, containerType) = Destination(op.Parent, op.File, op.Kind, op.Properties);
            var field = ItemField(containerType, op.Kind)
                ?? throw Fail(EditCodes.Invalid, $"a {op.Kind} cannot go into a {containerType.Name}");
            var type = field.Type!;

            var item = new MapNode(SpanForItem(file, container, containerType, field));
            foreach (var p in op.Properties.OrderBy(p => Order(type, p.Property)))
            {
                SetValue(file, item, type, p.Property, p.Value, null, isNew: true);
            }

            var required = type.Header.Take(1).Concat(type.Header.Contains("to") ? ["to"] : []).Distinct();
            foreach (var h in required)
            {
                if (!item.Has(h))
                {
                    throw Fail(EditCodes.Invalid, $"a new {op.Kind} needs `{type.ByKey(h)!.Dsl}`");
                }
            }

            if (type.Header.Count > 0 && type.Header[0] == "id")
            {
                var id = item.Str("id")!;
                var existing = new List<Found>();
                if (op.Parent is null && containerType == Schema.File)
                {
                    foreach (var (path, root) in _roots)
                    {
                        Walk(path, root, Schema.File, new ItemKey(op.Kind, id), existing);
                    }
                }
                else
                {
                    var items = ItemsOf(container, field);
                    existing.AddRange(items.Where((m, i) => Matches(m, type, i, id)).Select(m => new Found(file, container, field, m)));
                }

                if (existing.Count > 0)
                {
                    throw Fail(EditCodes.Invalid, $"{op.Kind} {id} already exists ({existing[0].Item.Span})");
                }
            }

            SetItems(container, field, [.. ItemsOf(container, field), item]);
            _touched.Add(file);
        }

        private void Remove(RemoveItem op)
        {
            var found = Editable(op.Item);
            SetItems(found.Container, found.Field, [.. ItemsOf(found.Container, found.Field).Where(i => !ReferenceEquals(i, found.Item))]);
            _touched.Add(found.File);
        }

        private void Move(MoveItem op)
        {
            var found = Editable(op.Item);
            var kind = op.Item.Steps[^1].Kind;
            if (op.Parent is not null && Contains(found.Item, Find(op.Parent).Item))
            {
                throw Fail(EditCodes.Invalid, $"{op.Item} cannot move into itself");
            }

            var (file, container, containerType) = Destination(op.Parent, op.File, kind, []);
            var field = ItemField(containerType, kind)
                ?? throw Fail(EditCodes.Invalid, $"a {kind} cannot go into a {containerType.Name}");
            if (field.Type != found.Type)
            {
                throw Fail(EditCodes.Invalid, $"a {found.Type.Name} cannot become a {field.Type!.Name}");
            }

            SetItems(found.Container, found.Field, [.. ItemsOf(found.Container, found.Field).Where(i => !ReferenceEquals(i, found.Item))]);
            var moved = Copy(found.Item, SpanForItem(file, container, containerType, field));
            SetItems(container, field, [.. ItemsOf(container, field), moved]);
            _touched.Add(found.File);
            _touched.Add(file);
        }

        private static bool Contains(MapNode outer, MapNode inner)
        {
            if (ReferenceEquals(outer, inner))
            {
                return true;
            }

            foreach (var e in outer.Entries)
            {
                var children = e.Value switch
                {
                    MapNode m => [m],
                    ListNode l => l.Items.OfType<MapNode>(),
                    _ => [],
                };
                if (children.Any(c => Contains(c, inner)))
                {
                    return true;
                }
            }

            return false;
        }

        /// <summary>The same item at a new position (a node's span cannot change).</summary>
        private static MapNode Copy(MapNode item, SourceSpan span)
        {
            var copy = new MapNode(span)
            {
                Comments = item.Comments,
                TrailingComment = item.TrailingComment,
                BlankBefore = false,
                EndComments = item.EndComments,
            };
            foreach (var e in item.Entries)
            {
                copy.Set(e.Key, e.KeySpan, e.Value);
            }

            return copy;
        }

        /// <summary>Where a new or moved item goes: into a parent item, or the top level of a file.</summary>
        private (string File, MapNode Container, TypeDef Type) Destination(ItemPath? parent, string? file, string kind,
            IReadOnlyList<PropertyValue> properties)
        {
            if (parent is not null)
            {
                if (file is not null)
                {
                    throw Fail(EditCodes.Invalid, "give a parent or a file, not both");
                }

                var p = Editable(parent);
                return (p.File, p.Item, p.Type);
            }

            if (ItemField(Schema.File, kind) is not { } field)
            {
                throw Fail(EditCodes.Invalid, $"a {kind} goes into an item (give its parent), not at the top level of a file");
            }

            file ??= Choose(field, properties);
            if (!ValidFileName(file))
            {
                throw Fail(EditCodes.Invalid, $"\"{file}\" is not a landscape file name (a relative path ending in .atlas)");
            }

            Writable(file);
            if (!_roots.TryGetValue(file, out var root))
            {
                root = new MapNode(new SourceSpan(file, 1, 1));
                _roots[file] = root;
            }

            return (file, root, Schema.File);
        }

        /// <summary>
        /// The file for a new top-level item. In a landscape that uses <see cref="FileLayout"/>, a system, vendor or element
        /// gets the file the layout gives it (its own, its app's, or a shared service's), a connection goes to its source's
        /// file and a location to its parent's file (else its own, <c>locations/&lt;id&gt;.atlas</c>). Otherwise, and for the constructs kept by topic: an element goes where most elements of its zone are; otherwise
        /// the file with most items of the kind; else a new file named after the kind (<c>zones.atlas</c>, in the layout the
        /// topic file). YAML files are never chosen.
        /// </summary>
        private string Choose(Field field, IReadOnlyList<PropertyValue> properties)
        {
            var layout = FileLayout.IsUsed(_roots.Keys);
            if (layout && InLayout(field, properties) is { } placed)
            {
                return placed;
            }

            var zone = field.Key == "elements" ? properties.FirstOrDefault(p => p.Property == "zone")?.Value is [var z, ..] ? z : null : null;
            var best = _roots
                .Where(r => r.Key.EndsWith(".atlas", StringComparison.OrdinalIgnoreCase))
                .Select(r => (Path: r.Key, Count: zone is null
                    ? ItemsOf(r.Value, field).Count
                    : ItemsOf(r.Value, field).Count(e => e.Str("zone") == zone)))
                .Where(x => x.Count > 0)
                .OrderByDescending(x => x.Count)
                .ThenBy(x => x.Path, StringComparer.Ordinal)
                .Select(x => x.Path)
                .FirstOrDefault();
            if (best is null && zone is not null)
            {
                return Choose(field, []);
            }

            return best ?? (layout ? FileLayout.TopicFile(KindOf(field)) : null) ?? field.Key + ".atlas";
        }

        private string? InLayout(Field field, IReadOnlyList<PropertyValue> properties)
        {
            var type = field.Type!;
            IReadOnlyList<string> Values(string key) =>
                properties.FirstOrDefault(p => p.Property == key || type.ByDsl(p.Property)?.Key == key)?.Value ?? [];
            string? Value(string key) => Values(key) is [var v, ..] ? v : null;
            var id = Value("id");
            return (KindOf(field), id) switch
            {
                ("system", not null) => FileLayout.SystemFile(id, Value("hosting")),
                ("vendor", not null) => FileLayout.VendorFile(id),
                ("element", not null) => FileLayout.ElementHome(id, Value("kind"), Values("systems"), Hosting) ?? FileLayout.ServiceFile(id),
                ("connection", _) => Value("from") is { } from ? FileOf("element", from.Split(':')[0]) : null,
                _ when type == Schema.Location && id is not null => Value("parent") is { } parent
                    ? Schema.LocationLevels.Select(level => FileOf(level, parent)).FirstOrDefault(f => f is not null) ?? FileLayout.LocationFile(id)
                    : FileLayout.LocationFile(id),
                _ => null,
            };
        }

        private string? Hosting(string system) =>
            _roots.Values.SelectMany(r => r.Items("systems")).FirstOrDefault(s => s.Str("id") == system)?.Str("hosting");

        /// <summary>The .atlas file that declares an item (at any depth), if exactly one does.</summary>
        private string? FileOf(string kind, string id)
        {
            var matches = new List<Found>();
            foreach (var (file, root) in _roots)
            {
                Walk(file, root, Schema.File, new ItemKey(kind, id), matches);
            }

            return matches is [{ File: var f }] && f.EndsWith(".atlas", StringComparison.Ordinal) ? f : null;
        }

        private static bool ValidFileName(string file) =>
            file.EndsWith(".atlas", StringComparison.Ordinal)
            && !file.StartsWith('/')
            && !file.Contains('\\', StringComparison.Ordinal)
            && !file.Contains(':', StringComparison.Ordinal)
            && file.Split('/').All(s => s.Length > 0 && !s.StartsWith('.'));

        // ---- positions ----------------------------------------------------------------------------------------------------
        //
        // The printer keeps the source order (by span). A new statement gets the position just before the statement it must
        // precede (same line, one column earlier), so it is printed there with that statement's comments staying below it;
        // with nothing to precede it gets line 0, printed last.

        private static int Order(TypeDef type, string property)
        {
            var first = property.Split('.')[0];
            var field = type.ByDsl(first) ?? type.ByKey(first);
            return field is null ? int.MaxValue : IndexOf(type, field);
        }

        private static int IndexOf(TypeDef type, Field field)
        {
            for (var i = 0; i < type.Fields.Count; i++)
            {
                if (type.Fields[i] == field)
                {
                    return i;
                }
            }

            return int.MaxValue;
        }

        /// <summary>The statements of a map in source order, with their field's position in the schema.</summary>
        private static List<(SourceSpan Span, Field Field)> Statements(MapNode map, TypeDef type)
        {
            var list = new List<(SourceSpan, Field)>();
            foreach (var e in map.Entries)
            {
                if (type.ByKey(e.Key) is not { } f)
                {
                    continue;
                }

                IEnumerable<Node> nodes = f.Kind == FieldKind.Items
                    ? (e.Value as ListNode)?.Items ?? [e.Value]
                    : f.Kind == FieldKind.KeyedList && e.Value is MapNode keyed ? keyed.Entries.Select(k => k.Value) : [e.Value];
                list.AddRange(nodes.Where(n => n.Span.Line > 0).Select(n => (n.Span, f)));
            }

            return [.. list.OrderBy(s => s.Item1.Line).ThenBy(s => s.Item1.Column)];
        }

        /// <summary>A new property: before the first statement that comes later in the schema.</summary>
        private static SourceSpan SpanFor(string file, MapNode map, TypeDef type, Field field)
        {
            var index = IndexOf(type, field);
            foreach (var (span, f) in Statements(map, type))
            {
                if (IndexOf(type, f) > index)
                {
                    return Before(file, span);
                }
            }

            return new SourceSpan(file, 0, 0);
        }

        /// <summary>A new item: after the last item of its kind, else like a property.</summary>
        private static SourceSpan SpanForItem(string file, MapNode map, TypeDef type, Field field)
        {
            var statements = Statements(map, type);
            var last = statements.FindLastIndex(s => s.Field == field);
            if (last < 0)
            {
                return SpanFor(file, map, type, field);
            }

            return last + 1 < statements.Count ? Before(file, statements[last + 1].Span) : new SourceSpan(file, 0, 0);
        }

        private static SourceSpan Before(string file, SourceSpan span) => new(file, span.Line, span.Column - 1);
    }
}
