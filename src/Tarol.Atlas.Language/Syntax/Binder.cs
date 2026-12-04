namespace Tarol.Atlas.Language.Syntax;

/// <summary>Turns parsed statements into the node tree, following the <see cref="Schema"/>.</summary>
internal sealed class Binder(string file, DiagnosticBag diagnostics)
{
    public static MapNode Bind(List<Statement> statements, string file, DiagnosticBag diagnostics)
    {
        var root = new MapNode(new SourceSpan(file, 1, 1));
        new Binder(file, diagnostics).BindInto(statements, Schema.File, root);
        return root;
    }

    private SourceSpan At(Token t) => new(file, t.Line, t.Column);

    private static ScalarNode Scalar(Token t, string file) => new(t.Text, new SourceSpan(file, t.Line, t.Column), t.Kind == TokenKind.String);

    private void BindInto(List<Statement> statements, TypeDef type, MapNode target)
    {
        foreach (var s in statements)
        {
            if (s.Name.Kind == TokenKind.Eof)
            {
                target.EndComments = s.Comments;
                continue;
            }

            BindStatement(s, type, target);
        }
    }

    private void BindStatement(Statement s, TypeDef type, MapNode target)
    {
        var name = s.Name;
        Field? field;
        List<Token> values = s.Values;

        if (type == Schema.File && name.Kind == TokenKind.Word && values.Count > 0 && values[0].Kind == TokenKind.Arrow)
        {
            // top level: from -> to { … }
            field = type.ByDsl("->");
            values = [name, .. values.Skip(1)];
        }
        else if (name.Kind == TokenKind.Word && name.Text.Contains("->", StringComparison.Ordinal))
        {
            diagnostics.Error(Codes.SyntaxError, $"write spaces around `->` in `{name.Text}`", At(name));
            return;
        }
        else
        {
            field = type.ByDsl(name.Text);
        }

        if (field is null)
        {
            ReportUnknown(name, type);
            return;
        }

        var arrows = values.Where(v => v.Kind == TokenKind.Arrow).ToList();
        if (arrows.Count > 0)
        {
            diagnostics.Error(Codes.SyntaxError, "`->` is only allowed once, between the source and the target of a connection", At(arrows[0]));
            values = [.. values.Where(v => v.Kind != TokenKind.Arrow)];
        }

        switch (field.Kind)
        {
            case FieldKind.Text:
                if (!NoBlock(s, field) || !Exactly(s, values, 1, field))
                {
                    return;
                }

                if (Duplicate(target, field, name))
                {
                    return;
                }

                target.Set(field.Key, At(name), Decorate(Scalar(values[0], file), s));
                return;

            case FieldKind.List:
                if (!NoBlock(s, field))
                {
                    return;
                }

                if (values.Count == 0)
                {
                    diagnostics.Error(Codes.SyntaxError, $"`{field.Dsl}` needs at least one value", At(name));
                    return;
                }

                var items = new List<Node>();
                if (target[field.Key] is ListNode existing)
                {
                    items.AddRange(existing.Items);
                }

                items.AddRange(values.Select(v => Scalar(v, file)));
                var list = new ListNode(items, target[field.Key]?.Span ?? At(name));
                if (target[field.Key] is { } previous)
                {
                    list.Comments = [.. previous.Comments, .. s.Comments];
                    list.BlankBefore = previous.BlankBefore;
                }
                else
                {
                    Decorate(list, s);
                }

                target.Set(field.Key, At(name), list);
                return;

            case FieldKind.Flag:
                if (!NoBlock(s, field) || Duplicate(target, field, name))
                {
                    return;
                }

                if (values.Count > 1)
                {
                    diagnostics.Error(Codes.SyntaxError, $"`{field.Dsl}` takes no value or one of yes, no", At(values[1]));
                    return;
                }

                string flag;
                if (values.Count == 0)
                {
                    flag = "true";
                }
                else
                {
                    var v = values[0].Text.ToLowerInvariant();
                    flag = v is "yes" or "true" ? "true" : v is "no" or "false" ? "false" : "";
                    if (flag.Length == 0)
                    {
                        diagnostics.Error(Codes.InvalidValue, $"`{field.Dsl}` is yes or no, not \"{values[0].Text}\"", At(values[0]));
                        return;
                    }
                }

                target.Set(field.Key, At(name), Decorate(new ScalarNode(flag, At(name)), s));
                return;

            case FieldKind.Nested:
                if (Duplicate(target, field, name))
                {
                    return;
                }

                target.Set(field.Key, At(name), BindObject(s, values, field.Type!));
                return;

            case FieldKind.Items:
                var obj = BindObject(s, values, field.Type!);
                var all = target[field.Key] is ListNode l ? [.. l.Items, obj] : new List<Node> { obj };
                target.Set(field.Key, target.Entries.FirstOrDefault(e => e.Key == field.Key)?.KeySpan ?? At(name),
                    new ListNode(all, all[0].Span));
                return;

            case FieldKind.Free:
                if (values.Count > 0 || s.Block is null)
                {
                    diagnostics.Error(Codes.SyntaxError, $"write `{field.Dsl} {{ key value }}`", At(name));
                    return;
                }

                var free = target.Obj(field.Key) ?? Decorate(new MapNode(At(name)), s);
                BindFree(s.Block, free);
                target.Set(field.Key, At(name), free);
                return;

            case FieldKind.KeyedList:
                if (!NoBlock(s, field))
                {
                    return;
                }

                if (values.Count < 2)
                {
                    diagnostics.Error(Codes.SyntaxError, $"write `{field.Dsl} <level> <control>, <control>`", At(name));
                    return;
                }

                var keyed = target.Obj(field.Key) ?? new MapNode(At(name));
                keyed.Set(values[0].Text, At(values[0]), Decorate(new ListNode([.. values.Skip(1).Select(v => Scalar(v, file))], At(values[1])), s));
                target.Set(field.Key, At(name), keyed);
                return;

            default:
                return;
        }
    }

    private MapNode BindObject(Statement s, List<Token> values, TypeDef type)
    {
        var map = new MapNode(At(s.Name));
        for (var i = 0; i < values.Count; i++)
        {
            if (i < type.Header.Count)
            {
                map.Set(type.Header[i], At(values[i]), Scalar(values[i], file));
            }
            else
            {
                var form = type.Header.Count == 0
                    ? $"`{s.Name.Text}` takes no values, only a block: `{s.Name.Text} {{ … }}`"
                    : $"too many values: write `{s.Name.Text} {string.Join(' ', type.Header.Select(h => $"<{h}>"))} {{ … }}`";
                diagnostics.Error(Codes.SyntaxError, form, At(values[i]));
                break;
            }
        }

        if (s.Block is not null)
        {
            BindInto(s.Block, type, map);
        }

        var doc = s.Doc;
        if (doc.Count > 0 && type.HasKey("description") && !map.Has("description"))
        {
            map.Set("description", At(s.Name), new ScalarNode(string.Join("\n", doc), At(s.Name), true));
            doc = [];
        }

        Decorate(map, s);
        if (doc.Count > 0)
        {
            map.Comments = [.. map.Comments, .. doc.Select(d => "/ " + d)];
        }

        return map;
    }

    private void BindFree(List<Statement> statements, MapNode target)
    {
        foreach (var s in statements)
        {
            if (s.Name.Kind == TokenKind.Eof)
            {
                target.EndComments = s.Comments;
                continue;
            }

            Node value;
            if (s.Block is not null)
            {
                var nested = target.Obj(s.Name.Text) ?? new MapNode(At(s.Name));
                BindFree(s.Block, nested);
                value = nested;
            }
            else
            {
                value = s.Values.Count switch
                {
                    0 => new ScalarNode("true", At(s.Name)),
                    1 => Scalar(s.Values[0], file),
                    _ => new ListNode([.. s.Values.Select(v => Scalar(v, file))], At(s.Values[0])),
                };
            }

            target.Set(s.Name.Text, At(s.Name), Decorate(value, s));
        }
    }

    private static T Decorate<T>(T node, Statement s)
        where T : Node
    {
        node.Comments = s.Comments;
        node.TrailingComment = s.TrailingComment;
        node.BlankBefore = s.BlankBefore;
        return node;
    }

    private bool NoBlock(Statement s, Field field)
    {
        if (s.Block is null)
        {
            return true;
        }

        diagnostics.Error(Codes.SyntaxError, $"`{field.Dsl}` takes values, not a block", At(s.Name));
        return false;
    }

    private bool Exactly(Statement s, List<Token> values, int n, Field field)
    {
        if (values.Count == n)
        {
            return true;
        }

        diagnostics.Error(Codes.SyntaxError,
            values.Count == 0
                ? $"`{field.Dsl}` needs a value"
                : $"`{field.Dsl}` takes one value – put text with spaces in quotes: {field.Dsl} \"{string.Join(' ', values.Select(v => v.Text))}\"",
            values.Count == 0 ? At(s.Name) : At(values[n]));
        return false;
    }

    private bool Duplicate(MapNode target, Field field, Token name)
    {
        if (!target.Has(field.Key))
        {
            return false;
        }

        var first = target.Entries.First(e => e.Key == field.Key).KeySpan;
        diagnostics.Error(Codes.DuplicateProperty, $"`{field.Dsl}` is already set on line {first.Line}", At(name));
        return true;
    }

    private void ReportUnknown(Token name, TypeDef type)
    {
        var span = At(name);
        if (name.Kind == TokenKind.Arrow)
        {
            diagnostics.Error(Codes.UnknownProperty, $"a connection (`->`) is not allowed in a {type.Name}", span);
            return;
        }

        var names = type.Fields.Where(f => !type.Header.Contains(f.Key) || type.Header.Count == 0).Select(f => f.Dsl).ToList();
        var hint = Schema.Suggest(name.Text, names);
        var where = type == Schema.File ? "at the top level" : $"in a {type.Name}";
        diagnostics.Error(Codes.UnknownProperty,
            hint is not null
                ? $"unknown `{name.Text}` {where} – did you mean `{hint}`?"
                : $"unknown `{name.Text}` {where} – expected one of: {string.Join(", ", names)}",
            span);
    }
}
