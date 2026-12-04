namespace Tarol.Atlas.Server.Sources;

/// <summary>What a source delivers: the folder to read and a revision (a commit, or a hash of the files).</summary>
/// <param name="Root">The folder holding the landscape files.</param>
/// <param name="Revision">The git commit, or <c>null</c> to identify the content by its hash.</param>
public sealed record SourceCheckout(string Root, string? Revision);

/// <summary>A place the landscape is read from. Implementations: <see cref="FolderSource"/>, <see cref="GitSource"/>.</summary>
public interface ILandscapeSource
{
    /// <summary>How the source is shown in the UI and the logs (never with credentials).</summary>
    string Description { get; }

    /// <summary>A local folder to watch for changes, or <c>null</c> when changes arrive by polling or the webhook.</summary>
    string? WatchPath { get; }

    /// <summary>Brings the source up to date (e.g. git fetch) and returns where to read.</summary>
    Task<SourceCheckout> UpdateAsync(CancellationToken cancellationToken);
}
