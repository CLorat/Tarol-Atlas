using System.Security.Cryptography;
using System.Text;

namespace Tarol.Atlas.Server.Sources;

/// <summary>
/// A git repository, cloned shallowly into the data directory and brought up to date with fetch + reset. Uses the <c>git</c>
/// command line, so credentials come from git's own configuration (credential helper, SSH agent, a token in the URL given by
/// an environment variable); nothing is stored by Atlas.
/// </summary>
public sealed class GitSource : ILandscapeSource
{
    private readonly string _url;
    private readonly string? _branch;
    private readonly string _clone;
    private readonly string? _subPath;
    private readonly string _fetchUrl;
    private readonly List<string> _config = [];

    public GitSource(string url, string? branch, string? subPath, string dataDirectory)
    {
        _url = url;
        _branch = string.IsNullOrWhiteSpace(branch) ? null : branch;
        _subPath = string.IsNullOrWhiteSpace(subPath) ? null : subPath.Trim('/', '\\');
        // one clone per URL and branch, so changing the configuration never reuses a foreign working copy
        var key = Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes($"{url}\n{_branch}")))[..16];
        _clone = Path.GetFullPath(Path.Combine(dataDirectory, "repo-" + key));
        _fetchUrl = url;
        if (Path.IsPathRooted(url) && !url.StartsWith("//", StringComparison.Ordinal))
        {
            // a local repository: as file:// URL so the clone is shallow, and trusted although it belongs to another user
            // (a volume mounted into the container, a share) – git refuses such repositories otherwise ("dubious ownership")
            var full = Path.GetFullPath(url);
            _fetchUrl = new Uri(full).AbsoluteUri;
            _config.AddRange(["-c", $"safe.directory={full.Replace('\\', '/')}", "-c", $"safe.directory={full.Replace('\\', '/')}/.git"]);
        }

        Description = $"{Redact(url)}{(_branch is null ? "" : "#" + _branch)}{(_subPath is null ? "" : " /" + _subPath)}";
    }

    public string Description { get; }

    public string? WatchPath => null;

    public async Task<SourceCheckout> UpdateAsync(CancellationToken cancellationToken)
    {
        if (!Directory.Exists(Path.Combine(_clone, ".git")))
        {
            DeleteTree(_clone);

            Directory.CreateDirectory(Path.GetDirectoryName(_clone)!);
            List<string> clone = ["clone", "--quiet", "--depth", "1", "--no-tags"];
            if (_branch is not null)
            {
                clone.AddRange(["--branch", _branch]);
            }

            await RunAsync(null, [.. clone, "--", _fetchUrl, _clone], cancellationToken).ConfigureAwait(false);
        }
        else
        {
            await RunAsync(_clone, ["fetch", "--quiet", "--depth", "1", "--no-tags", "origin", _branch ?? "HEAD"], cancellationToken).ConfigureAwait(false);
            await RunAsync(_clone, ["reset", "--quiet", "--hard", "FETCH_HEAD"], cancellationToken).ConfigureAwait(false);
        }

        var commit = (await RunAsync(_clone, ["rev-parse", "HEAD"], cancellationToken).ConfigureAwait(false)).Trim();
        var root = _subPath is null ? _clone : Path.GetFullPath(Path.Combine(_clone, _subPath));
        if (!root.StartsWith(_clone, StringComparison.Ordinal))
        {
            throw new SourceException("Atlas:Source:SubPath must stay inside the repository");
        }

        if (!Directory.Exists(root))
        {
            throw new SourceException($"the repository has no folder {_subPath} at {commit[..Math.Min(12, commit.Length)]}");
        }

        return new SourceCheckout(root, commit);
    }

    /// <summary>The URL without a password or token (<c>https://user:token@host/…</c> → <c>https://host/…</c>).</summary>
    internal static string Redact(string url) =>
        Uri.TryCreate(url, UriKind.Absolute, out var uri) && uri.UserInfo.Length > 0 && uri.Scheme is "http" or "https"
            ? new UriBuilder(uri) { UserName = "", Password = "" }.Uri.ToString()
            : url;

    /// <summary>Deletes a folder with a git repository in it: git marks its object files read-only, which Windows refuses to delete.</summary>
    internal static void DeleteTree(string dir)
    {
        if (!Directory.Exists(dir))
        {
            return;
        }

        foreach (var file in Directory.EnumerateFiles(dir, "*", SearchOption.AllDirectories))
        {
            File.SetAttributes(file, FileAttributes.Normal);
        }

        Directory.Delete(dir, recursive: true);
    }

    private GitRunner? _git;

    private Task<string> RunAsync(string? workingDirectory, IEnumerable<string> args, CancellationToken cancellationToken) =>
        (_git ??= new GitRunner(_url, _config)).RunAsync(workingDirectory, args, cancellationToken);

    /// <summary>The URL git fetches from (a local path as file:// URL).</summary>
    internal string FetchUrl => _fetchUrl;

    /// <summary>The <c>-c</c> options every git command gets (safe.directory for a local repository).</summary>
    internal IReadOnlyList<string> Config => _config;

    internal string Url => _url;

    internal string? Branch => _branch;

    internal string? SubPath => _subPath;
}
