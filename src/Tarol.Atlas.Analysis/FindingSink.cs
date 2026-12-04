using Tarol.Atlas.Analysis.Model;
using Tarol.Atlas.Language;

namespace Tarol.Atlas.Analysis;

/// <summary>Collects findings in the order they are found (the final sort is stable, so the order matters).</summary>
internal sealed class FindingSink
{
    public List<Finding> Items { get; } = [];

    public void Add(string severity, string code, string message, List<string> refs, SourceSpan? span) =>
        Items.Add(new Finding
        {
            Severity = severity,
            Code = code,
            Message = message,
            Refs = refs,
            File = span?.File,
            Line = span is { Line: > 0 } s ? s.Line : null,
            Column = span is { Line: > 0 } c ? c.Column : null,
        });

    public void Error(string code, string message, List<string> refs, SourceSpan? span) => Add(Sev.Error, code, message, refs, span);

    public void Warn(string code, string message, List<string> refs, SourceSpan? span) => Add(Sev.Warning, code, message, refs, span);
}
