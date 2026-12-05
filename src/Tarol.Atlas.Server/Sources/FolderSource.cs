namespace Tarol.Atlas.Server.Sources;

/// <summary>A local folder; its revision is the hash of its files (computed by the store).</summary>
public sealed class FolderSource(string path) : ILandscapeSource
{
    private readonly string _path = System.IO.Path.GetFullPath(path);

    public string Description => _path;

    public string? WatchPath => _path;

    public Task<SourceCheckout> UpdateAsync(CancellationToken cancellationToken) =>
        Directory.Exists(_path)
            ? Task.FromResult(new SourceCheckout(_path, null))
            : throw new SourceException($"folder not found: {_path}");
}

/// <summary>The source could not be read; the message is shown in the UI.</summary>
public sealed class SourceException : Exception
{
    public SourceException()
    {
    }

    public SourceException(string message)
        : base(message)
    {
    }

    public SourceException(string message, Exception inner)
        : base(message, inner)
    {
    }
}
