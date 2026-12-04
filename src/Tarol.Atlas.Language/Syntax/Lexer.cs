using System.Text;

namespace Tarol.Atlas.Language.Syntax;

internal enum TokenKind
{
    Word,
    String,
    Arrow,
    LBrace,
    RBrace,
    Semicolon,
    Comma,
    Newline,
    Comment,
    DocComment,
    Eof,
}

internal readonly record struct Token(TokenKind Kind, string Text, int Line, int Column)
{
    public override string ToString() => Kind switch
    {
        TokenKind.Word or TokenKind.String => $"\"{Text}\"",
        TokenKind.Newline => "the end of the line",
        TokenKind.Eof => "the end of the file",
        _ => $"`{Text}`",
    };
}

/// <summary>
/// Splits an .atlas file into tokens. A word is anything up to whitespace or one of <c>{ } ; , "</c>; <c>"…"</c> is a string
/// with the escapes <c>\" \\ \n \t</c>; <c>//</c> starts a comment and <c>///</c> a doc comment when they begin a token.
/// </summary>
internal static class Lexer
{
    public static List<Token> Tokenize(string text, string file, DiagnosticBag diagnostics)
    {
        var tokens = new List<Token>();
        var line = 1;
        var lineStart = 0;
        var i = 0;
        while (i < text.Length)
        {
            var c = text[i];
            var col = i - lineStart + 1;
            if (c == '\n')
            {
                tokens.Add(new Token(TokenKind.Newline, "\n", line, col));
                i++;
                line++;
                lineStart = i;
                continue;
            }

            if (c is ' ' or '\t' or '\r' or '﻿')
            {
                i++;
                continue;
            }

            switch (c)
            {
                case '{':
                    tokens.Add(new Token(TokenKind.LBrace, "{", line, col));
                    i++;
                    continue;
                case '}':
                    tokens.Add(new Token(TokenKind.RBrace, "}", line, col));
                    i++;
                    continue;
                case ';':
                    tokens.Add(new Token(TokenKind.Semicolon, ";", line, col));
                    i++;
                    continue;
                case ',':
                    tokens.Add(new Token(TokenKind.Comma, ",", line, col));
                    i++;
                    continue;
                case '"':
                    i = ReadString(text, i, line, col, file, tokens, diagnostics);
                    continue;
                default:
                    break;
            }

            if (c == '/' && i + 1 < text.Length && text[i + 1] == '/')
            {
                var end = text.IndexOf('\n', i);
                if (end < 0)
                {
                    end = text.Length;
                }

                var isDoc = i + 2 < text.Length && text[i + 2] == '/';
                var body = text[(i + (isDoc ? 3 : 2))..end].TrimEnd('\r');
                if (body.StartsWith(' '))
                {
                    body = body[1..];
                }

                tokens.Add(new Token(isDoc ? TokenKind.DocComment : TokenKind.Comment, body.TrimEnd(), line, col));
                i = end;
                continue;
            }

            if (c == '-' && i + 1 < text.Length && text[i + 1] == '>' && (i + 2 >= text.Length || IsBreak(text[i + 2])))
            {
                tokens.Add(new Token(TokenKind.Arrow, "->", line, col));
                i += 2;
                continue;
            }

            var start = i;
            while (i < text.Length && !IsBreak(text[i]))
            {
                i++;
            }

            tokens.Add(new Token(TokenKind.Word, text[start..i], line, col));
        }

        tokens.Add(new Token(TokenKind.Eof, "", line, text.Length - lineStart + 1));
        return tokens;
    }

    private static bool IsBreak(char c) => c is ' ' or '\t' or '\r' or '\n' or '{' or '}' or ';' or ',' or '"';

    private static int ReadString(string text, int i, int line, int col, string file, List<Token> tokens, DiagnosticBag diagnostics)
    {
        var sb = new StringBuilder();
        i++;
        while (i < text.Length && text[i] != '"' && text[i] != '\n')
        {
            if (text[i] == '\\' && i + 1 < text.Length)
            {
                var n = text[i + 1];
                switch (n)
                {
                    case '"':
                    case '\\':
                        sb.Append(n);
                        i += 2;
                        continue;
                    case 'n':
                        sb.Append('\n');
                        i += 2;
                        continue;
                    case 't':
                        sb.Append('\t');
                        i += 2;
                        continue;
                    default:
                        break;
                }
            }

            sb.Append(text[i]);
            i++;
        }

        if (i >= text.Length || text[i] != '"')
        {
            diagnostics.Error(Codes.SyntaxError, "this text has no closing quote `\"` on its line", new SourceSpan(file, line, col));
        }
        else
        {
            i++;
        }

        tokens.Add(new Token(TokenKind.String, sb.ToString(), line, col));
        return i;
    }
}
