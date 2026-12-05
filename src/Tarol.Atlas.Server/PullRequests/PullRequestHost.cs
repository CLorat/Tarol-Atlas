using System.Text.RegularExpressions;
using Tarol.Atlas.Server.Drafts;

namespace Tarol.Atlas.Server.PullRequests;

/// <summary>What a pull request is opened or updated with.</summary>
/// <param name="Source">The session's branch.</param>
/// <param name="Target">The branch it is merged into.</param>
/// <param name="Title">The session's title.</param>
/// <param name="Description">Markdown: the reason, the impact, the rollback (<see cref="PullRequestText"/>).</param>
/// <param name="Labels"><c>atlas</c> and <c>risk:&lt;level&gt;</c>.</param>
public sealed record PullRequestRequest(string Source, string Target, string Title, string Description, IReadOnlyList<string> Labels);

/// <summary>A git host that takes pull requests (ADR-003 §5). The session's branch is pushed before it is called.</summary>
public interface IPullRequestHost
{
    /// <summary><c>github</c>, <c>azure-devops</c> or <c>none</c>.</summary>
    string Name { get; }

    /// <summary>The longest description the host accepts; longer ones are shortened.</summary>
    int MaxDescription { get; }

    /// <summary>Opens a pull request; with an open one for the same branch already there, that one is updated and returned.</summary>
    Task<PullRequestInfo> OpenAsync(PullRequestRequest request, CancellationToken ct);

    /// <summary>Replaces the title and the description (more edits after Save / PR).</summary>
    Task UpdateAsync(PullRequestInfo pullRequest, PullRequestRequest request, CancellationToken ct);

    /// <summary>The pull request's state now: open, approved, changes requested, merged (with its merge commit) or abandoned.</summary>
    Task<PullRequestInfo> StatusAsync(PullRequestInfo pullRequest, CancellationToken ct);
}

/// <summary>The host refused or failed; the API answers 502 with the host's message.</summary>
public sealed class PullRequestHostException(string message) : Exception(message);

/// <summary>
/// No host: Save / PR pushes the branch and marks the session submitted; the description is there to paste into a pull request
/// opened by hand. The session closes when its commits reach the base branch.
/// </summary>
public sealed class NoPullRequestHost : IPullRequestHost
{
    public string Name => "none";

    public int MaxDescription => int.MaxValue;

    public Task<PullRequestInfo> OpenAsync(PullRequestRequest request, CancellationToken ct) =>
        Task.FromResult(new PullRequestInfo { Host = Name });

    public Task UpdateAsync(PullRequestInfo pullRequest, PullRequestRequest request, CancellationToken ct) => Task.CompletedTask;

    public Task<PullRequestInfo> StatusAsync(PullRequestInfo pullRequest, CancellationToken ct) => Task.FromResult(pullRequest);
}

/// <summary><c>Atlas:Editing:GitHub</c>.</summary>
public sealed class GitHubOptions
{
    /// <summary><c>owner/name</c>; taken from <c>Atlas:Source:Repository</c> when that is a GitHub URL.</summary>
    public string? Repository { get; set; }

    /// <summary>The REST API; GitHub Enterprise Server: <c>https://github.example.com/api/v3</c>.</summary>
    public string Api { get; set; } = "https://api.github.com";

    /// <summary>A token that may write pull requests (fine-grained: Pull requests read and write). An environment variable, never a file.</summary>
    public string? Token { get; set; }
}

/// <summary><c>Atlas:Editing:AzureDevOps</c>.</summary>
public sealed class AzureDevOpsOptions
{
    /// <summary>The organisation's URL, <c>https://dev.azure.com/contoso</c> (or an Azure DevOps Server collection URL).</summary>
    public string? Organization { get; set; }

    public string? Project { get; set; }

    public string? Repository { get; set; }

    /// <summary>A personal access token with Code (read and write). An environment variable, never a file.</summary>
    public string? Token { get; set; }
}

/// <summary>Picks the configured host and fills what can be read from the source's URL.</summary>
public static partial class PullRequestHosts
{
    public static IPullRequestHost Create(EditingOptions editing, string? sourceUrl, IHttpClientFactory clients)
    {
        ArgumentNullException.ThrowIfNull(editing);
        ArgumentNullException.ThrowIfNull(clients);
        switch (editing.Host)
        {
            case "none":
                return new NoPullRequestHost();
            case "github":
                {
                    var o = editing.GitHub;
                    var repo = o.Repository ?? GitHubRepository(sourceUrl)
                        ?? throw new InvalidOperationException("Atlas:Editing:GitHub:Repository (owner/name) is needed: the source is not a GitHub URL");
                    var token = Required(o.Token, "Atlas:Editing:GitHub:Token");
                    return new GitHubHost(clients.CreateClient(Client), new Uri(o.Api.TrimEnd('/') + "/"), repo, token);
                }

            case "azure-devops":
                {
                    var o = editing.AzureDevOps;
                    var parsed = AzureRepository(sourceUrl);
                    var organization = o.Organization ?? parsed?.Organization;
                    var project = o.Project ?? parsed?.Project;
                    var repo = o.Repository ?? parsed?.Repository;
                    if (organization is null || project is null || repo is null)
                    {
                        throw new InvalidOperationException(
                            "Atlas:Editing:AzureDevOps:Organization, :Project and :Repository are needed: the source is not an Azure DevOps URL");
                    }

                    return new AzureDevOpsHost(clients.CreateClient(Client), organization.TrimEnd('/'), project, repo, Required(o.Token, "Atlas:Editing:AzureDevOps:Token"));
                }

            default:
                throw new InvalidOperationException($"Atlas:Editing:Host is none, github or azure-devops, not \"{editing.Host}\"");
        }
    }

    /// <summary>The named <see cref="HttpClient"/> the hosts use.</summary>
    public const string Client = "Atlas.PullRequests";

    private static string Required(string? value, string setting) =>
        string.IsNullOrWhiteSpace(value)
            ? throw new InvalidOperationException($"{setting} is required to open pull requests (set it as the environment variable {setting.Replace(":", "__", StringComparison.Ordinal)})")
            : value;

    /// <summary><c>owner/name</c> from <c>https://github.com/owner/name(.git)</c>, <c>git@github.com:owner/name.git</c> or <c>ssh://git@github.com/owner/name</c>.</summary>
    public static string? GitHubRepository(string? url) =>
        url is not null && GitHubUrl().Match(url) is { Success: true } m ? $"{m.Groups["owner"].Value}/{m.Groups["name"].Value}" : null;

    /// <summary>
    /// The organisation URL, project and repository from <c>https://[org@]dev.azure.com/org/project/_git/repo</c>,
    /// <c>https://org.visualstudio.com/project/_git/repo</c> or <c>git@ssh.dev.azure.com:v3/org/project/repo</c>.
    /// </summary>
    public static (string Organization, string Project, string Repository)? AzureRepository(string? url)
    {
        if (url is null)
        {
            return null;
        }

        if (AzureHttps().Match(url) is { Success: true } h)
        {
            return ($"https://dev.azure.com/{h.Groups["org"].Value}", Uri.UnescapeDataString(h.Groups["project"].Value), Uri.UnescapeDataString(h.Groups["repo"].Value));
        }

        if (AzureVisualStudio().Match(url) is { Success: true } v)
        {
            return ($"https://dev.azure.com/{v.Groups["org"].Value}", Uri.UnescapeDataString(v.Groups["project"].Value), Uri.UnescapeDataString(v.Groups["repo"].Value));
        }

        return AzureSsh().Match(url) is { Success: true } s
            ? ($"https://dev.azure.com/{s.Groups["org"].Value}", Uri.UnescapeDataString(s.Groups["project"].Value), Uri.UnescapeDataString(s.Groups["repo"].Value))
            : null;
    }

    [GeneratedRegex(@"^(?:https://(?:[^@/]+@)?github\.com/|git@github\.com:|ssh://git@github\.com/)(?<owner>[^/]+)/(?<name>[^/]+?)(?:\.git)?/?$")]
    private static partial Regex GitHubUrl();

    [GeneratedRegex(@"^https://(?:[^@/]+@)?dev\.azure\.com/(?<org>[^/]+)/(?<project>[^/]+)/_git/(?<repo>[^/?#]+?)/?$")]
    private static partial Regex AzureHttps();

    [GeneratedRegex(@"^https://(?:[^@/]+@)?(?<org>[^./]+)\.visualstudio\.com/(?:DefaultCollection/)?(?<project>[^/]+)/_git/(?<repo>[^/?#]+?)/?$")]
    private static partial Regex AzureVisualStudio();

    [GeneratedRegex(@"^(?:ssh://)?git@ssh\.dev\.azure\.com[:/]v3/(?<org>[^/]+)/(?<project>[^/]+)/(?<repo>[^/]+?)/?$")]
    private static partial Regex AzureSsh();
}
