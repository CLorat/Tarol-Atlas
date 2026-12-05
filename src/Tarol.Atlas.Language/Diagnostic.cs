namespace Tarol.Atlas.Language;

/// <summary>How bad a finding is. The order is the sort order (errors first).</summary>
public enum Severity
{
    Error,
    Warning,
    Info,
}

/// <summary>A problem found while reading a landscape file: syntax, an unknown property, a value of the wrong shape.</summary>
public sealed record Diagnostic(Severity Severity, string Code, string Message, SourceSpan Span)
{
    /// <summary>The GNU form editors and CI understand: <c>file:line:col: severity: message [code]</c>.</summary>
    public override string ToString() => $"{Span}: {Name(Severity)}: {Message} [{Code}]";

    /// <summary>The severity as written in output and files: error, warning, info.</summary>
    public static string Name(Severity severity) => severity switch
    {
        Severity.Error => "error",
        Severity.Warning => "warning",
        _ => "info",
    };
}

/// <summary>Collects diagnostics.</summary>
public sealed class DiagnosticBag
{
    private readonly List<Diagnostic> _items = [];

    public IReadOnlyList<Diagnostic> Items => _items;

    public void Error(string code, string message, SourceSpan span) => _items.Add(new(Severity.Error, code, message, span));

    public void Warning(string code, string message, SourceSpan span) => _items.Add(new(Severity.Warning, code, message, span));

    public void Add(Diagnostic diagnostic) => _items.Add(diagnostic);
}

/// <summary>The diagnostic codes of the language (the analysis adds its own, see docs/language/diagnostics.md).</summary>
public static class Codes
{
    public const string SyntaxError = "syntax-error";
    public const string YamlSyntax = "yaml-syntax";
    public const string UnknownProperty = "unknown-property";
    public const string DuplicateProperty = "duplicate-property";
    public const string InvalidValue = "invalid-value";
    public const string InvalidFile = "invalid-file";
    public const string MissingIcon = "missing-icon";
}
