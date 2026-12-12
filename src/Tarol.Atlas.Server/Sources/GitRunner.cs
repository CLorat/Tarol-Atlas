using System.Diagnostics;

namespace Tarol.Atlas.Server.Sources;

/// <summary>The result of a git command that may fail without being an error (merge-file, rebase).</summary>
internal sealed record GitResult(int ExitCode, string Output, string Error);

/// <summary>
/// Runs the <c>git</c> command line for one repository URL: never prompts, never shows credentials (the URL is redacted in
/// errors), stops after a timeout.
/// </summary>
internal sealed class GitRunner(string url, IReadOnlyList<string> config)
{
    private static readonly TimeSpan Timeout = TimeSpan.FromMinutes(2);

    /// <summary>Runs git and returns its output; a non-zero exit is a <see cref="SourceException"/>.</summary>
    public async Task<string> RunAsync(string? workingDirectory, IEnumerable<string> args, CancellationToken cancellationToken,
        IReadOnlyDictionary<string, string>? environment = null, string? input = null)
    {
        var list = args.ToList();
        var result = await TryAsync(workingDirectory, list, cancellationToken, environment, input).ConfigureAwait(false);
        if (result.ExitCode != 0)
        {
            // git prints the URL it was given; never show credentials
            throw new SourceException($"git {list[0]} failed: {result.Error.Trim().Replace(url, GitSource.Redact(url), StringComparison.Ordinal)}");
        }

        return result.Output;
    }

    /// <summary>Runs git and returns the exit code with the output.</summary>
    public async Task<GitResult> TryAsync(string? workingDirectory, IEnumerable<string> args, CancellationToken cancellationToken,
        IReadOnlyDictionary<string, string>? environment = null, string? input = null)
    {
        var start = new ProcessStartInfo("git")
        {
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            RedirectStandardInput = input is not null,
            UseShellExecute = false,
            WorkingDirectory = workingDirectory ?? Environment.CurrentDirectory,
        };
        var list = args.ToList();
        foreach (var a in config.Concat(list))
        {
            start.ArgumentList.Add(a);
        }

        start.Environment["GIT_TERMINAL_PROMPT"] = "0";   // never wait for a password on a server
        foreach (var (key, value) in environment ?? new Dictionary<string, string>())
        {
            start.Environment[key] = value;
        }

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
        if (input is not null)
        {
            await process.StandardInput.WriteAsync(input.AsMemory(), timeout.Token).ConfigureAwait(false);
            process.StandardInput.Close();
        }

        try
        {
            await process.WaitForExitAsync(timeout.Token).ConfigureAwait(false);
        }
        catch (OperationCanceledException)
        {
            process.Kill(entireProcessTree: true);
            // Kill only signals: wait until git is gone, so it writes nothing into the folder after the caller has given up on it
            await process.WaitForExitAsync(CancellationToken.None).ConfigureAwait(false);
            throw cancellationToken.IsCancellationRequested ? new OperationCanceledException(cancellationToken) : new SourceException($"git {list[0]} timed out");
        }

        return new GitResult(process.ExitCode, await stdout.ConfigureAwait(false), await stderr.ConfigureAwait(false));
    }
}
