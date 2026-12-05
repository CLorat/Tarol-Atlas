using System.Security.Cryptography;
using System.Text;
using Tarol.Atlas.Analysis;
using Tarol.Atlas.Language;
using Tarol.Atlas.Server.Sources;

namespace Tarol.Atlas.Server;

/// <summary>
/// Holds the current <see cref="Snapshot"/> and replaces it atomically after each successful reload. Reloads are serialised;
/// a reload that cannot read the source keeps the last snapshot and records the error. Language errors in the files do not
/// fail a reload – they are findings.
/// </summary>
public sealed partial class LandscapeStore(TimeProvider time, ILogger<LandscapeStore> logger) : IDisposable
{
    private readonly SemaphoreSlim _gate = new(1, 1);
    private readonly Lock _listeners = new();
    private Action<Snapshot>? _changed;
    private volatile Snapshot? _current;

    public Snapshot? Current => _current;

    public ILandscapeSource? Source { get; private set; }

    /// <summary>Why the last reload failed, or <c>null</c>.</summary>
    public string? LoadError { get; private set; }

    public DateTimeOffset? LastAttempt { get; private set; }

    /// <summary>Called after a new snapshot is published (for server-sent events). Returns a handle that unsubscribes.</summary>
    public IDisposable Subscribe(Action<Snapshot> listener)
    {
        lock (_listeners)
        {
            _changed += listener;
        }

        return new Subscription(this, listener);
    }

    public void UseSource(ILandscapeSource source) => Source = source;

    public void Dispose() => _gate.Dispose();

    /// <summary>Reads the source and publishes a new snapshot when the content or the day changed.</summary>
    /// <returns>Whether a new snapshot was published.</returns>
    public async Task<bool> ReloadAsync(string reason, CancellationToken cancellationToken)
    {
        if (Source is not { } source)
        {
            return false;
        }

        await _gate.WaitAsync(cancellationToken).ConfigureAwait(false);
        try
        {
            LastAttempt = time.GetUtcNow();
            SourceCheckout checkout;
            Dictionary<string, string> files;
            try
            {
                checkout = await source.UpdateAsync(cancellationToken).ConfigureAwait(false);
                files = await ReadAsync(checkout.Root, cancellationToken).ConfigureAwait(false);
            }
            catch (Exception e) when (e is SourceException or IOException or UnauthorizedAccessException)
            {
                LoadError = e.Message;
                LogReloadFailed(source.Description, reason, e.Message);
                return false;
            }

            var revision = checkout.Revision is { } commit ? commit[..Math.Min(12, commit.Length)] : Hash(files);
            var today = DateOnly.FromDateTime(time.GetUtcNow().UtcDateTime);
            LoadError = null;
            if (_current is { } current && current.Revision == revision && current.AsOf == today && current.Source == source.Description)
            {
                return false;
            }

            var load = LandscapeLoader.LoadTexts(files.Select(f => (f.Key, f.Value)), rel => ReadAsset(checkout.Root, rel));
            var analysis = Checker.Analyze(load, new AnalyzeOptions { Now = today });
            var snapshot = new Snapshot(revision, source.Description, time.GetUtcNow(), files, analysis);
            _current = snapshot;
            LogReloaded(source.Description, revision, reason, files.Count, analysis.Findings.Count);
            Action<Snapshot>? changed;
            lock (_listeners)
            {
                changed = _changed;
            }

            changed?.Invoke(snapshot);
            return true;
        }
        finally
        {
            _gate.Release();
        }
    }

    internal static async Task<Dictionary<string, string>> ReadAsync(string root, CancellationToken cancellationToken)
    {
        var files = new Dictionary<string, string>(StringComparer.Ordinal);
        foreach (var rel in LandscapeLoader.FindFiles(root))
        {
            files[rel] = await File.ReadAllTextAsync(Path.Combine(root, rel), cancellationToken).ConfigureAwait(false);
        }

        return files;
    }

    internal static byte[]? ReadAsset(string root, string rel)
    {
        var prefix = Path.TrimEndingDirectorySeparator(Path.GetFullPath(root)) + Path.DirectorySeparatorChar;
        var full = Path.GetFullPath(Path.Combine(root, rel));
        return full.StartsWith(prefix, StringComparison.Ordinal) && File.Exists(full) ? File.ReadAllBytes(full) : null;
    }

    private static string Hash(Dictionary<string, string> files)
    {
        using var sha = IncrementalHash.CreateHash(HashAlgorithmName.SHA256);
        foreach (var (path, text) in files.OrderBy(f => f.Key, StringComparer.Ordinal))
        {
            sha.AppendData(Encoding.UTF8.GetBytes($"{path}\0{text}\0"));
        }

        return Convert.ToHexStringLower(sha.GetHashAndReset())[..12];
    }

    [LoggerMessage(Level = LogLevel.Information, Message = "Loaded {Source} at {Revision} ({Reason}): {Files} files, {Findings} findings")]
    private partial void LogReloaded(string source, string revision, string reason, int files, int findings);

    [LoggerMessage(Level = LogLevel.Warning, Message = "Could not read {Source} ({Reason}): {Error}")]
    private partial void LogReloadFailed(string source, string reason, string error);

    private sealed class Subscription(LandscapeStore store, Action<Snapshot> listener) : IDisposable
    {
        public void Dispose()
        {
            lock (store._listeners)
            {
                store._changed -= listener;
            }
        }
    }
}
