using System.Globalization;
using System.Net;
using System.Net.Http.Headers;
using System.Text.Json.Nodes;
using Tarol.Atlas.Server.Drafts;

namespace Tarol.Atlas.Server.PullRequests;

/// <summary>Pull requests on GitHub or GitHub Enterprise Server through the REST API (2022-11-28).</summary>
internal sealed class GitHubHost(HttpClient http, Uri api, string repository, string token) : HostClient(http, "GitHub"), IPullRequestHost
{
    public string Name => "github";

    /// <summary>GitHub's limit for a pull request body.</summary>
    public int MaxDescription => 65_536;

    protected override void Authorize(HttpRequestMessage request)
    {
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        request.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/vnd.github+json"));
        request.Headers.UserAgent.Add(new ProductInfoHeaderValue("Tarol-Atlas", "1"));
        request.Headers.Add("X-GitHub-Api-Version", "2022-11-28");
    }

    private Uri Url(string path) => new(api, $"repos/{repository}/{path}");

    public async Task<PullRequestInfo> OpenAsync(PullRequestRequest request, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(request);
        var (status, body) = await SendAsync(HttpMethod.Post, Url("pulls"), new JsonObject
        {
            ["title"] = request.Title,
            ["head"] = request.Source,
            ["base"] = request.Target,
            ["body"] = request.Description,
        }, ct, HttpStatusCode.UnprocessableEntity).ConfigureAwait(false);
        PullRequestInfo pr;
        if (status == HttpStatusCode.UnprocessableEntity)
        {
            // "A pull request already exists": the open one of this branch is updated
            var owner = repository.Split('/')[0];
            var (_, list) = await SendAsync(HttpMethod.Get, Url($"pulls?state=open&head={Uri.EscapeDataString($"{owner}:{request.Source}")}"), null, ct).ConfigureAwait(false);
            if (list is not JsonArray { Count: > 0 } open)
            {
                throw new PullRequestHostException($"GitHub refused the pull request: {body?["message"]?.GetValue<string>()} {body?["errors"]?.ToJsonString()}");
            }

            pr = Info(open[0]);
            await UpdateAsync(pr, request, ct).ConfigureAwait(false);
        }
        else
        {
            pr = Info(body);
        }

        await SendAsync(HttpMethod.Post, Url($"issues/{pr.Id}/labels"), new JsonObject { ["labels"] = new JsonArray([.. request.Labels.Select(l => (JsonNode)l)]) }, ct).ConfigureAwait(false);
        return pr;
    }

    public async Task UpdateAsync(PullRequestInfo pullRequest, PullRequestRequest request, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(pullRequest);
        ArgumentNullException.ThrowIfNull(request);
        await SendAsync(new HttpMethod("PATCH"), Url($"pulls/{pullRequest.Id}"), new JsonObject { ["title"] = request.Title, ["body"] = request.Description }, ct).ConfigureAwait(false);
        var risk = request.Labels.FirstOrDefault(l => l.StartsWith("risk:", StringComparison.Ordinal));
        if (risk is not null && pullRequest.Risk is { } old && $"risk:{old}" != risk)
        {
            await SendAsync(HttpMethod.Delete, Url($"issues/{pullRequest.Id}/labels/{Uri.EscapeDataString($"risk:{old}")}"), null, ct, HttpStatusCode.NotFound).ConfigureAwait(false);
            await SendAsync(HttpMethod.Post, Url($"issues/{pullRequest.Id}/labels"), new JsonObject { ["labels"] = new JsonArray(risk) }, ct).ConfigureAwait(false);
        }
    }

    public async Task<PullRequestInfo> StatusAsync(PullRequestInfo pullRequest, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(pullRequest);
        var (_, body) = await SendAsync(HttpMethod.Get, Url($"pulls/{pullRequest.Id}"), null, ct).ConfigureAwait(false);
        var info = Info(body);
        if (body?["merged"]?.GetValue<bool>() == true)
        {
            info.Status = PullRequestStatus.Merged;
            info.MergeCommit = body["merge_commit_sha"]?.GetValue<string>();
        }
        else if (body?["state"]?.GetValue<string>() == "closed")
        {
            info.Status = PullRequestStatus.Abandoned;
        }
        else
        {
            // the latest review of each reviewer counts; one request for changes outweighs approvals
            var (_, reviews) = await SendAsync(HttpMethod.Get, Url($"pulls/{pullRequest.Id}/reviews?per_page=100"), null, ct).ConfigureAwait(false);
            var latest = (reviews as JsonArray ?? [])
                .Where(r => r?["state"]?.GetValue<string>() is "APPROVED" or "CHANGES_REQUESTED" or "DISMISSED")
                .GroupBy(r => r!["user"]?["login"]?.GetValue<string>() ?? "")
                .Select(g => g.Last()!["state"]!.GetValue<string>())
                .ToList();
            info.Status = latest.Contains("CHANGES_REQUESTED") ? PullRequestStatus.ChangesRequested
                : latest.Contains("APPROVED") ? PullRequestStatus.Approved
                : PullRequestStatus.Open;
        }

        return info;
    }

    private PullRequestInfo Info(JsonNode? pr) => new()
    {
        Host = Name,
        Id = (pr?["number"]?.GetValue<int>() ?? throw new PullRequestHostException("GitHub's answer has no number")).ToString(CultureInfo.InvariantCulture),
        Url = Text(pr, "html_url"),
    };
}
