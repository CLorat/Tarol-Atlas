using Microsoft.Extensions.Options;
using Tarol.Atlas.Server.Auth;
using Tarol.Atlas.Server.Drafts;

namespace Tarol.Atlas.Server.PullRequests;

/// <summary>
/// Save / PR (ADR-003 §5): pushes the session's branch, opens (or updates) its pull request with the reason, the impact and the
/// rollback, and keeps the pull request's status. More edits after Save / PR update the description; a merged pull request
/// closes the session, an abandoned one opens it again.
/// </summary>
public sealed partial class PullRequestService(DraftStore drafts, IPullRequestHost host, IOptions<EditingOptions> options, TimeProvider time, ILogger<PullRequestService> logger)
{
    public string Host => host.Name;

    public async Task<PullRequestPreview> PreviewAsync(string id, SubmitDraft body, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(body);
        var draft = await drafts.GetAsync(id, ct).ConfigureAwait(false);
        var (request, risk) = await RequestAsync(draft, body.Rollback ?? draft.Rollback, Raised(body.Risk) ?? draft.RaisedRisk, ct).ConfigureAwait(false);
        return new PullRequestPreview(host.Name, request.Title, request.Description, risk, [.. request.Labels]);
    }

    public async Task<DraftInfo> SubmitAsync(string id, SubmitDraft body, AtlasUser user, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(body);
        ArgumentNullException.ThrowIfNull(user);
        var draft = await drafts.FlushAsync(id, ct).ConfigureAwait(false);   // the host needs the branch
        if (draft.Changes == 0)
        {
            throw new DraftException(StatusCodes.Status400BadRequest, "Draft.NoChanges", "The session has no changes yet.");
        }

        if (draft.Conflicts.Count > 0)
        {
            throw new DraftException(StatusCodes.Status409Conflict, "Draft.Conflicts",
                $"The session conflicts with {draft.BaseBranch} in {string.Join(", ", draft.Conflicts)}; resolve that first.");
        }

        var rollback = body.Rollback ?? draft.Rollback;
        var raised = Raised(body.Risk) ?? draft.RaisedRisk;
        var (request, risk) = await RequestAsync(draft, rollback, raised, ct).ConfigureAwait(false);
        var pr = await Call(async () =>
        {
            if (draft.PullRequest is { Status: not (PullRequestStatus.Merged or PullRequestStatus.Abandoned) } existing && host.Name == existing.Host)
            {
                await host.UpdateAsync(existing, request, ct).ConfigureAwait(false);
                return existing;
            }

            return await host.OpenAsync(request, ct).ConfigureAwait(false);
        }).ConfigureAwait(false);
        pr.Revision = draft.Revision;
        pr.Risk = risk;
        await drafts.SetPullRequestAsync(id, pr, DraftStatus.Submitted, ct, rollback, raised).ConfigureAwait(false);
        LogSubmitted(logger, id, host.Name, pr.Url ?? draft.Branch, user.Name);
        return await drafts.GetAsync(id, ct).ConfigureAwait(false);
    }

    /// <summary>
    /// For every submitted session: the description follows newer edits, and the host's status is recorded; a merged pull request
    /// closes the session, an abandoned one opens it again (its edits stay; Save / PR opens a new pull request).
    /// </summary>
    public async Task RefreshAsync(CancellationToken ct)
    {
        foreach (var draft in await drafts.ListAsync(ct).ConfigureAwait(false))
        {
            if (draft is not { Status: DraftStatus.Submitted, PullRequest: { } pr } || pr.Host != host.Name || host.Name == "none")
            {
                continue;
            }

            try
            {
                var (request, risk) = pr.Revision == draft.Revision ? default : await RequestAsync(draft, draft.Rollback, draft.RaisedRisk, ct).ConfigureAwait(false);
                if (request is not null)
                {
                    await host.UpdateAsync(pr, request, ct).ConfigureAwait(false);
                }

                var now = await host.StatusAsync(pr, ct).ConfigureAwait(false);
                now.Revision = request is null ? pr.Revision : draft.Revision;
                now.Risk = request is null ? pr.Risk : risk;
                now.CheckedAt = time.GetUtcNow();
                var status = now.Status switch
                {
                    PullRequestStatus.Merged => DraftStatus.Merged,
                    PullRequestStatus.Abandoned => DraftStatus.Open,
                    _ => DraftStatus.Submitted,
                };
                await drafts.SetPullRequestAsync(draft.Id, now, status, ct).ConfigureAwait(false);
            }
            catch (Exception e) when (e is PullRequestHostException or DraftException)
            {
                LogRefreshFailed(logger, draft.Id, e.Message);
            }
        }
    }

    private async Task<(PullRequestRequest Request, string Risk)> RequestAsync(DraftInfo draft, string? rollback, string? raised, CancellationToken ct)
    {
        var impact = await drafts.ImpactAsync(draft.Id, ct).ConfigureAwait(false);
        var computed = impact.Report.Risk;
        if (raised is not null && PullRequestText.Level(raised) < PullRequestText.Level(computed))
        {
            throw new DraftException(StatusCodes.Status400BadRequest, "Draft.RiskLowered",
                $"The analysis says the change risk is {computed}; it can be raised, not lowered.");
        }

        var risk = PullRequestText.Risk(computed, raised);
        var description = PullRequestText.Description(draft, impact, rollback, options.Value.TicketUrl, host.MaxDescription, raised);
        return (new PullRequestRequest(draft.Branch, draft.BaseBranch, draft.Title, description, PullRequestText.Labels(risk)), risk);
    }

    private static string? Raised(string? risk) =>
        risk is null || Analysis.Impact.RiskLevels.Contains(risk)
            ? risk
            : throw new DraftException(StatusCodes.Status400BadRequest, "Draft.InvalidRisk", $"The change risk is low, medium, high or critical, not \"{risk}\".");

    private static async Task<T> Call<T>(Func<Task<T>> call)
    {
        try
        {
            return await call().ConfigureAwait(false);
        }
        catch (PullRequestHostException e)
        {
            throw new DraftException(StatusCodes.Status502BadGateway, "PullRequest.HostFailed", e.Message);
        }
    }

    [LoggerMessage(Level = LogLevel.Information, Message = "Session {Draft} submitted to {Host}: {PullRequest} by {User}")]
    private static partial void LogSubmitted(ILogger logger, string draft, string host, string pullRequest, string user);

    [LoggerMessage(Level = LogLevel.Warning, Message = "Could not refresh the pull request of session {Draft}: {Error}")]
    private static partial void LogRefreshFailed(ILogger logger, string draft, string error);
}

/// <summary>Asks the host for the status of submitted sessions every <see cref="EditingOptions.StatusInterval"/>.</summary>
public sealed class PullRequestMonitor(PullRequestService service, IOptions<EditingOptions> options, TimeProvider time) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        var interval = options.Value.StatusInterval;
        if (service.Host == "none" || interval <= TimeSpan.Zero)
        {
            return;
        }

        using var timer = new PeriodicTimer(interval, time);
        try
        {
            while (await timer.WaitForNextTickAsync(stoppingToken).ConfigureAwait(false))
            {
                await service.RefreshAsync(stoppingToken).ConfigureAwait(false);
            }
        }
        catch (OperationCanceledException)
        {
        }
    }
}
