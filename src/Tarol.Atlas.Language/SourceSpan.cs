namespace Tarol.Atlas.Language;

/// <summary>A position in a landscape file: the path relative to the landscape root, 1-based line and column.</summary>
public readonly record struct SourceSpan(string File, int Line, int Column)
{
    /// <summary>The span of a whole file (line 0: no position inside it).</summary>
    public static SourceSpan OfFile(string file) => new(file, 0, 0);

    public override string ToString() => Line > 0 ? $"{File}:{Line}:{Column}" : File;
}
