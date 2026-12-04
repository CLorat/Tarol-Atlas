using System.Diagnostics;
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
    private static readonly TimeSpan Timeout = TimeSpan.FromMinutes(2);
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
            if (Directory.Exists(_clone))
            {
                Directory.Delete(_clone, recursive: true);
            }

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

    private async Task<string> RunAsync(string? workingDirectory, IEnumerable<string> args, CancellationToken cancellationToken)
    {
        var start = new ProcessStartInfo("git")
        {
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            UseShellExecute = false,
            WorkingDirectory = workingDirectory ?? Environment.CurrentDirectory,
        };
        foreach (var a in _config.Concat(args))
        {
            start.ArgumentList.Add(a);
        }

        start.Environment["GIT_TERMINAL_PROMPT"] = "0";   // never wait for a password on a server
        using var process = new Process { StartInfo = start };
        try
        {
            process.Start();
        }
        catch (System.ComponentModel.Win32Exception e)
        {
            throw new SourceException("git is not installed or not on PATH", e);
        }

        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        timeout.CancelAfter(Timeout);
        var stdout = process.StandardOutput.ReadToEndAsync(timeout.Token);
        var stderr = process.StandardError.ReadToEndAsync(timeout.Token);
        try
        {
            await process.WaitForExitAsync(timeout.Token).ConfigureAwait(false);
        }
        catch (OperationCanceledException)
        {
            process.Kill(entireProcessTree: true);
            throw cancellationToken.IsCancellationRequested ? new OperationCanceledException(cancellationToken) : new SourceException($"git {start.ArgumentList[_config.Count]} timed out");
        }

        var output = await stdout.ConfigureAwait(false);
        var error = await stderr.ConfigureAwait(false);
        if (process.ExitCode != 0)
        {
            // git prints the URL it was given; never show credentials
            throw new SourceException($"git {start.ArgumentList[_config.Count]} failed: {error.Trim().Replace(_url, Redact(_url), StringComparison.Ordinal)}");
        }

        return output;
    }
}
