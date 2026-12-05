using System.Collections.Concurrent;
using Tarol.Atlas.Analysis.Model;

namespace Tarol.Atlas.Server;

/// <summary>
/// One analysed state of the landscape. Immutable once published; responses derived from it (JSON of a view, the flows CSV)
/// are computed once and cached here, so they are dropped together with the snapshot.
/// </summary>
public sealed class Snapshot(string revision, string source, DateTimeOffset loadedAt, IReadOnlyDictionary<string, string> files, AnalysisResult analysis)
{
    private readonly ConcurrentDictionary<string, Lazy<byte[]>> _responses = new(StringComparer.Ordinal);

    /// <summary>The git commit (12 characters) or the hash of the files; changes whenever the content changes.</summary>
    public string Revision { get; } = revision;

    public string Source { get; } = source;

    public DateTimeOffset LoadedAt { get; } = loadedAt;

    /// <summary>The landscape files by path relative to the root, with their text.</summary>
    public IReadOnlyDictionary<string, string> Files { get; } = files;

    public AnalysisResult Analysis { get; } = analysis;

    /// <summary>The day the analysis was made for (risk expiry depends on it).</summary>
    public DateOnly AsOf { get; } = DateOnly.Parse(analysis.AsOf!, System.Globalization.CultureInfo.InvariantCulture);

    /// <summary>A response body, computed once per snapshot and key.</summary>
    public byte[] Response(string key, Func<byte[]> create) =>
        _responses.GetOrAdd(key, _ => new Lazy<byte[]>(create, LazyThreadSafetyMode.ExecutionAndPublication)).Value;
}
