using Tarol.Atlas.Language.Syntax;

namespace Tarol.Atlas.Language.Services;

/// <summary>Where a position in a file is, for completion and hover.</summary>
public enum CursorKind
{
    /// <summary>At the start of a statement: a property or construct of <see cref="CursorContext.Type"/> goes here.</summary>
    Keyword,

    /// <summary>A value of <see cref="CursorContext.Key"/> (of <see cref="CursorContext.Type"/>).</summary>
    Value,

    /// <summary>Inside a string, a comment, a free block (<c>meta</c>), or a value nothing can be offered for.</summary>
    None,
}

/// <summary>
/// The construct and the statement around a position, read from the tokens before it, so it works on files that do not parse
/// yet (the usual state while typing).
/// </summary>
/// <param name="Kind">What goes at the position.</param>
/// <param name="Type">The construct whose block the position is in (<see cref="Schema.File"/> at the top level).</param>
/// <param name="Key">The property (its node key) whose value is at the position.</param>
/// <param name="Statement">The statement's name (its first word, or <c>-&gt;</c>).</param>
/// <param name="ValueIndex">Which value of the statement (0 = the first after its name).</param>
/// <param name="Prefix">The part of the word before the position.</param>
/// <param name="Start">Where that word starts (UTF-16 offset).</param>
public sealed record CursorContext(CursorKind Kind, TypeDef? Type, string? Key, string? Statement, int ValueIndex, string Prefix, int Start)
{
    /// <summary>The context at <paramref name="offset"/> (UTF-16, as editors count) in <paramref name="text"/>.</summary>
    public static CursorContext At(string text, int offset)
    {
        ArgumentNullException.ThrowIfNull(text);
        offset = Math.Clamp(offset, 0, text.Length);
        var start = offset;
        while (start > 0 && IsWordChar(text[start - 1]))
        {
            start--;
        }

        var prefix = text[start..offset];
        var tokens = Lexer.Tokenize(text[..start], "", new DiagnosticBag());
        if (InStringOrComment(text, start))
        {
            return new CursorContext(CursorKind.None, null, null, null, 0, prefix, start);
        }

        var stack = new Stack<TypeDef?>();
        stack.Push(Schema.File);
        var statement = new List<Token>();
        var continued = false;   // the line ended with a comma: the statement goes on
        foreach (var t in tokens)
        {
            switch (t.Kind)
            {
                case TokenKind.Word or TokenKind.String or TokenKind.Arrow:
                    statement.Add(t);
                    continued = false;
                    break;
                case TokenKind.Comma:
                    continued = true;
                    break;
                case TokenKind.Newline:
                    if (!continued)
                    {
                        statement.Clear();
                    }

                    break;
                case TokenKind.Semicolon:
                    statement.Clear();
                    break;
                case TokenKind.LBrace:
                    stack.Push(BlockType(stack.Peek(), statement));
                    statement.Clear();
                    break;
                case TokenKind.RBrace:
                    if (stack.Count > 1)
                    {
                        stack.Pop();
                    }

                    statement.Clear();
                    break;
                default:
                    break;
            }
        }

        var type = stack.Peek();
        if (type is null)
        {
            return new CursorContext(CursorKind.None, null, null, null, 0, prefix, start);
        }

        if (statement.Count == 0)
        {
            return new CursorContext(CursorKind.Keyword, type, null, null, 0, prefix, start);
        }

        var (itemType, key, index) = ValueOf(type, statement);
        return key is null
            ? new CursorContext(CursorKind.None, itemType, null, Name(statement), index, prefix, start)
            : new CursorContext(CursorKind.Value, itemType, key, Name(statement), index, prefix, start);
    }

    /// <summary>A word as the lexer reads it: anything up to whitespace or one of <c>{ } ; , "</c>.</summary>
    public static bool IsWordChar(char c) => !char.IsWhiteSpace(c) && c is not ('{' or '}' or ';' or ',' or '"');

    private static string Name(List<Token> statement) => statement.Count > 1 && statement[1].Kind == TokenKind.Arrow ? "->" : statement[0].Text;

    /// <summary>The construct of a block opened by <paramref name="statement"/>; null for a free block or an unknown statement.</summary>
    private static TypeDef? BlockType(TypeDef? parent, List<Token> statement)
    {
        if (parent is null || statement.Count == 0)
        {
            return null;
        }

        var field = parent.ByDsl(Name(statement));
        return field is { Kind: FieldKind.Nested or FieldKind.Items } ? field.Type : null;
    }

    /// <summary>The property a value position belongs to: a property's own value, or a header value of an item statement.</summary>
    private static (TypeDef? Type, string? Key, int Index) ValueOf(TypeDef type, List<Token> statement)
    {
        // `from -> to` (top level) and `-> to` (inside an element)
        if (statement.Count > 1 && statement[1].Kind == TokenKind.Arrow && type.ByDsl("->")?.Type is { } connection)
        {
            return statement.Count == 2 ? (connection, "to", 1) : (connection, null, statement.Count - 1);
        }

        var field = type.ByDsl(statement[0].Text);
        var index = statement.Count - 1;
        return field?.Kind switch
        {
            FieldKind.Text => (type, index == 0 ? field.Key : null, index),
            FieldKind.List => (type, field.Key, index),
            FieldKind.KeyedList => (type, index == 0 ? field.Key : null, index),
            FieldKind.Items when field.Type is { } item => (item, index < item.Header.Count ? item.Header[index] : null, index),
            _ => (type, null, index),
        };
    }

    /// <summary>Whether <paramref name="offset"/> is inside a string or after <c>//</c> on its line.</summary>
    private static bool InStringOrComment(string text, int offset)
    {
        var lineStart = text.LastIndexOf('\n', Math.Max(0, offset - 1)) + 1;
        if (offset == 0)
        {
            lineStart = 0;
        }

        var inString = false;
        for (var i = lineStart; i < offset; i++)
        {
            var c = text[i];
            if (inString)
            {
                if (c == '\\')
                {
                    i++;
                }
                else if (c == '"')
                {
                    inString = false;
                }
            }
            else if (c == '"')
            {
                inString = true;
            }
            else if (c == '/' && i + 1 < offset && text[i + 1] == '/' && (i == lineStart || !IsWordChar(text[i - 1])))
            {
                return true;
            }
        }

        return inString;
    }
}
