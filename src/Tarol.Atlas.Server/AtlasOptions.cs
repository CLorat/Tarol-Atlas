namespace Tarol.Atlas.Server;

/// <summary>
/// The <c>Atlas</c> configuration section (<c>appsettings.json</c>, environment variables such as
/// <c>Atlas__Source__Repository</c>, or the command line). Secrets – the webhook secret, a token in the repository URL – belong in
/// environment variables or user secrets, never in a committed settings file.
/// </summary>
public sealed class AtlasOptions
{
    public const string Section = "Atlas";

    /// <summary>Where the landscape comes from.</summary>
    public SourceOptions Source { get; set; } = new();

    /// <summary>Working folder for git clones. Relative paths are relative to the content root.</summary>
    public string DataDirectory { get; set; } = ".atlas-data";

    /// <summary>Serve under a sub-path behind a reverse proxy, e.g. <c>/atlas</c>.</summary>
    public string? PathBase { get; set; }

    /// <summary>
    /// Shared secret for <c>POST /api/webhook</c>: a GitHub signature (<c>X-Hub-Signature-256</c>), a GitLab token
    /// (<c>X-Gitlab-Token</c>) or <c>Authorization: Bearer &lt;secret&gt;</c>. Without it the webhook is off.
    /// </summary>
    public string? WebhookSecret { get; set; }

    /// <summary>The bundled example offered while no source is configured. Defaults to the <c>example</c> folder next to the app.</summary>
    public string? ExamplePath { get; set; }

    /// <summary>Reverse proxies whose <c>X-Forwarded-*</c> headers are trusted (IP addresses).</summary>
    public List<string> KnownProxies { get; set; } = [];
}

public sealed class SourceOptions
{
    /// <summary>A local folder with <c>.atlas</c> (or prototype <c>.yaml</c>) files, git working copy or not. Watched for changes.</summary>
    public string? Path { get; set; }

    /// <summary>A git URL (https, ssh or a local path) cloned into the data directory and pulled every <see cref="PollInterval"/>.</summary>
    public string? Repository { get; set; }

    /// <summary>The branch to follow; the remote's default branch when empty.</summary>
    public string? Branch { get; set; }

    /// <summary>The folder inside the repository that holds the landscape.</summary>
    public string? SubPath { get; set; }

    /// <summary>How often a repository is pulled (also on the webhook). Zero turns polling off.</summary>
    public TimeSpan PollInterval { get; set; } = TimeSpan.FromMinutes(5);

    /// <summary>How long a folder must be quiet after a change before it is read again.</summary>
    public TimeSpan Debounce { get; set; } = TimeSpan.FromMilliseconds(400);
}
