using System.Globalization;
using System.Net;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json.Nodes;
using Tarol.Atlas.Server.Drafts;

namespace Tarol.Atlas.Server.PullRequests;

/// <summary>Pull requests on Azure DevOps Services or Server through the REST API (7.1), with a personal access token.</summary>
internal sealed class AzureDevOpsHost(HttpClient http, string organization, string project, string repository, string token)
    : HostClient(http, "Azure DevOps"), IPullRequestHost
{
    private const string Version = "api-version=7.1";

    public string Name => "azure-devops";

    /// <summary>Azure DevOps refuses descriptions over 4000 characters.</summary>
    public int MaxDescription => 4000;

    protected override void Authorize(HttpRequestMessage request) =>
        request.Headers.Authorization = new AuthenticationHeaderValue("Basic", Convert.ToBase64String(Encoding.UTF8.GetBytes(":" + token)));

    private string Repo => $"{organization}/{Uri.EscapeDataString(project)}/_apis/git/repositories/{Uri.EscapeDataString(repository)}";

    private Uri Url(string path, string query = "") => new($"{Repo}/{path}?{(query.Length > 0 ? query + "&" : "")}{Version}");

    public async Task<PullRequestInfo> OpenAsync(PullRequestRequest request, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(request);
        var (status, body) = await SendAsync(HttpMethod.Post, Url("pullrequests"), new JsonObject
        {
            ["sourceRefName"] = $"refs/heads/{request.Source}",
            ["targetRefName"] = $"refs/heads/{request.Target}",
            ["title"] = request.Title,
            ["description"] = request.Description,
            ["labels"] = new JsonArray([.. request.Labels.Select(l => (JsonNode)new JsonObject { ["name"] = l })]),
        }, ct, HttpStatusCode.Conflict).ConfigureAwait(false);
        if (status != HttpStatusCode.Conflict)
        {
            return Info(body);
        }

        // TF401179: an active pull request for this branch exists; it is updated
        var (_, list) = await SendAsync(HttpMethod.Get, Url("pullrequests",
            $"searchCriteria.sourceRefName={Uri.EscapeDataString($"refs/heads/{request.Source}")}&searchCriteria.status=active"), null, ct).ConfigureAwait(false);
        if (list?["value"] is not JsonArray { Count: > 0 } active)
        {
            throw new PullRequestHostException($"Azure DevOps refused the pull request: {body?["message"]?.GetValue<string>()}");
        }

        var pr = Info(active[0]);
        await UpdateAsync(pr, request, ct).ConfigureAwait(false);
        foreach (var label in request.Labels)
        {
            await SendAsync(HttpMethod.Post, Url($"pullrequests/{pr.Id}/labels"), new JsonObject { ["name"] = label }, ct).ConfigureAwait(false);
        }

        return pr;
    }

    public async Task UpdateAsync(PullRequestInfo pullRequest, PullRequestRequest request, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(pullRequest);
        ArgumentNullException.ThrowIfNull(request);
        await SendAsync(new HttpMethod("PATCH"), Url($"pullrequests/{pullRequest.Id}"), new JsonObject { ["title"] = request.Title, ["description"] = request.Description }, ct).ConfigureAwait(false);
        var risk = request.Labels.FirstOrDefault(l => l.StartsWith("risk:", StringComparison.Ordinal));
        if (risk is not null && pullRequest.Risk is { } old && $"risk:{old}" != risk)
        {
            await SendAsync(HttpMethod.Delete, Url($"pullrequests/{pullRequest.Id}/labels/{Uri.EscapeDataString($"risk:{old}")}"), null, ct, HttpStatusCode.NotFound).ConfigureAwait(false);
            await SendAsync(HttpMethod.Post, Url($"pullrequests/{pullRequest.Id}/labels"), new JsonObject { ["name"] = risk }, ct).ConfigureAwait(false);
        }
    }

    public async Task<PullRequestInfo> StatusAsync(PullRequestInfo pullRequest, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(pullRequest);
        var (_, body) = await SendAsync(HttpMethod.Get, Url($"pullrequests/{pullRequest.Id}"), null, ct).ConfigureAwait(false);
        var info = Info(body);
        var votes = (body?["reviewers"] as JsonArray ?? []).Select(r => r?["vote"]?.GetValue<int>() ?? 0).ToList();
        info.Status = body?["status"]?.GetValue<string>() switch
        {
            "completed" => PullRequestStatus.Merged,
            "abandoned" => PullRequestStatus.Abandoned,
            _ when votes.Any(v => v < 0) => PullRequestStatus.ChangesRequested,   // -10 rejected, -5 waiting for the author
            _ when votes.Any(v => v >= 5) => PullRequestStatus.Approved,         // 10 approved, 5 approved with suggestions
            _ => PullRequestStatus.Open,
        };
        if (info.Status == PullRequestStatus.Merged)
        {
            info.MergeCommit = body?["lastMergeCommit"]?["commitId"]?.GetValue<string>();
        }

        return info;
    }

    private PullRequestInfo Info(JsonNode? pr)
    {
        var id = (pr?["pullRequestId"]?.GetValue<int>() ?? throw new PullRequestHostException("Azure DevOps' answer has no pullRequestId")).ToString(CultureInfo.InvariantCulture);
        return new PullRequestInfo
        {
            Host = Name,
            Id = id,
            Url = $"{organization}/{Uri.EscapeDataString(project)}/_git/{Uri.EscapeDataString(repository)}/pullrequest/{id}",
        };
    }
}
