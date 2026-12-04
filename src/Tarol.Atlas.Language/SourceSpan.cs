namespace Tarol.Atlas.Language;

/// <summary>A position in a landscape file: 1-based line and column.</summary>
public readonly record struct SourceSpan(string File, int Line, int Column)
{
    public override string ToString() => $"{File}:{Line}:{Column}";
}
