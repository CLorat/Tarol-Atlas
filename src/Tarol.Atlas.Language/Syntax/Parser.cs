namespace Tarol.Atlas.Language.Syntax;

/// <summary>One statement: <c>name value, value { statements }</c>, with the comments around it.</summary>
internal sealed class Statement
{
    public required Token Name { get; init; }

    public List<Token> Values { get; } = [];

    /// <summary>The statements in braces, or null when there is no block.</summary>
    public List<Statement>? Block { get; set; }

    public List<string> Comments { get; init; } = [];

    public List<string> Doc { get; init; } = [];

    public string? TrailingComment { get; set; }

    public bool BlankBefore { get; init; }

    public int EndLine { get; set; }
}

/// <summary>
/// The generic parser: a file is a list of statements; a statement ends at a line break, <c>;</c> or <c>}</c>; a line break
/// after a comma continues the values; <c>{</c> must be on the statement's line. Errors are reported and the parser continues
/// with the next line.
/// </summary>
internal sealed class Parser
{
    private readonly List<Token> _tokens;
    private readonly string _file;
    private readonly DiagnosticBag _diagnostics;
    private int _pos;

    private Parser(List<Token> tokens, string file, DiagnosticBag diagnostics)
    {
        _tokens = tokens;
        _file = file;
        _diagnostics = diagnostics;
    }

    public static List<Statement> Parse(string text, string file, DiagnosticBag diagnostics)
    {
        var tokens = Lexer.Tokenize(text, file, diagnostics);
        var parser = new Parser(tokens, file, diagnostics);
        return parser.Statements(null);
    }

    private Token Peek => _tokens[_pos];

    private Token Next() => _tokens[_pos++];

    private SourceSpan At(Token t) => new(_file, t.Line, t.Column);

    private List<Statement> Statements(Token? open)
    {
        var list = new List<Statement>();
        var comments = new List<string>();
        var doc = new List<string>();
        var newlines = 0;
        bool? blank = null; // decided at the first comment or the statement itself
        Statement? last = null;
        while (true)
        {
            var t = Peek;
            switch (t.Kind)
            {
                case TokenKind.Eof:
                    if (open is { } o)
                    {
                        _diagnostics.Error(Codes.SyntaxError, "this `{` is never closed – add a `}`", At(o));
                    }

                    return End(list, comments, t);
                case TokenKind.RBrace:
                    if (open is not null)
                    {
                        Next();
                        return End(list, comments, t);
                    }

                    _diagnostics.Error(Codes.SyntaxError, "this `}` closes nothing – remove it", At(t));
                    Next();
                    continue;
                case TokenKind.Newline:
                    Next();
                    newlines++;
                    continue;
                case TokenKind.Semicolon:
                    Next();
                    continue;
                case TokenKind.Comment:
                    Next();
                    if (last is not null && last.EndLine == t.Line && last.TrailingComment is null)
                    {
                        last.TrailingComment = t.Text;
                    }
                    else
                    {
                        blank ??= newlines >= 2;
                        if (comments.Count > 0 && newlines >= 2)
                        {
                            comments.Add(Comment.Blank);
                        }

                        comments.Add(t.Text);
                    }

                    newlines = 0;
                    continue;
                case TokenKind.DocComment:
                    Next();
                    blank ??= newlines >= 2;
                    doc.Add(t.Text);
                    newlines = 0;
                    continue;
                case TokenKind.Comma:
                    _diagnostics.Error(Codes.SyntaxError, "a statement cannot start with `,`", At(t));
                    SkipLine();
                    continue;
                case TokenKind.String:
                    _diagnostics.Error(Codes.SyntaxError,
                        $"a statement starts with a keyword, not with text in quotes (\"{t.Text}\")", At(t));
                    SkipLine();
                    continue;
                case TokenKind.LBrace:
                    _diagnostics.Error(Codes.SyntaxError, "put `{` on the line of the statement it belongs to", At(t));
                    Next();
                    _ = Statements(t);
                    continue;
                default:
                    break;
            }

            if (comments.Count > 0 && newlines >= 2)
            {
                // a comment block set off by a blank line (a file header) stays set off
                comments.Add(Comment.Blank);
            }

            var s = new Statement
            {
                Name = Next(),
                Comments = comments,
                Doc = doc,
                BlankBefore = list.Count > 0 && (blank ?? newlines >= 2),
            };
            comments = [];
            doc = [];
            newlines = 0;
            blank = null;
            ParseRest(s);
            list.Add(s);
            last = s;
        }
    }

    /// <summary>Comments after the last statement of a block are kept as a statement without a name (an end marker).</summary>
    private static List<Statement> End(List<Statement> list, List<string> comments, Token at)
    {
        if (comments.Count > 0)
        {
            list.Add(new Statement { Name = new Token(TokenKind.Eof, "", at.Line, at.Column), Comments = comments });
        }

        return list;
    }

    private void ParseRest(Statement s)
    {
        s.EndLine = s.Name.Line;
        while (true)
        {
            var t = Peek;
            switch (t.Kind)
            {
                case TokenKind.Word:
                case TokenKind.String:
                case TokenKind.Arrow:
                    s.Values.Add(Next());
                    s.EndLine = t.Line;
                    continue;
                case TokenKind.Comma:
                    Next();
                    while (Peek.Kind is TokenKind.Newline or TokenKind.Comment)
                    {
                        Next();
                    }

                    if (Peek.Kind is not (TokenKind.Word or TokenKind.String))
                    {
                        _diagnostics.Error(Codes.SyntaxError, $"a value is missing after `,` (found {Peek})", At(Peek));
                    }

                    continue;
                case TokenKind.LBrace:
                    Next();
                    s.Block = Statements(t);
                    s.EndLine = _tokens[_pos - 1].Line;
                    if (Peek.Kind is not (TokenKind.Newline or TokenKind.Semicolon or TokenKind.RBrace or TokenKind.Eof or TokenKind.Comment))
                    {
                        _diagnostics.Error(Codes.SyntaxError, $"start a new line or write `;` after `}}` (found {Peek})", At(Peek));
                        SkipLine();
                    }

                    return;
                default:
                    return;
            }
        }
    }

    private void SkipLine()
    {
        while (Peek.Kind is not (TokenKind.Newline or TokenKind.Eof))
        {
            Next();
        }
    }
}
