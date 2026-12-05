using System.Text.Json.Serialization;
using Tarol.Atlas.Analysis;
using Tarol.Atlas.Analysis.Model;
using Tarol.Atlas.Server.Auth;

namespace Tarol.Atlas.Server.Drafts;

/// <summary><c>Atlas:Editing</c>: how edit sessions write to git (ADR-003 §2).</summary>
public sealed class EditingOptions
{
    /// <summary>The committer of every commit; the author is the editor.</summary>
    public string CommitterName { get; set; } = "Atlas";

    public string CommitterEmail { get; set; } = "atlas@localhost";

    /// <summary>Branches are <c>&lt;prefix&gt;/&lt;user&gt;/&lt;title&gt;</c>.</summary>
    public string BranchPrefix { get; set; } = "atlas/edit";

    /// <summary>Edits by the same person within this time become one commit; the branch is pushed when it has been quiet as long.</summary>
    public TimeSpan BatchWindow { get; set; } = TimeSpan.FromSeconds(2);

    /// <summary>A regular expression for ticket numbers in the reason (<c>[A-Z]+-\d+</c>); linked in the pull request.</summary>
    public string? TicketPattern { get; set; }

    /// <summary>
    /// Where Save / PR opens the pull request: <c>github</c>, <c>azure-devops</c>, or <c>none</c> (the branch is pushed and the
    /// description is shown to paste into a request opened by hand).
    /// </summary>
    public string Host { get; set; } = "none";

    /// <summary>A link for each ticket in the description, <c>{ticket}</c> replaced: <c>https://jira.example.com/browse/{ticket}</c>.</summary>
    public string? TicketUrl { get; set; }

    /// <summary>How often the pull requests of submitted sessions are asked for their status.</summary>
    public TimeSpan StatusInterval { get; set; } = TimeSpan.FromMinutes(1);

    public PullRequests.GitHubOptions GitHub { get; set; } = new();

    public PullRequests.AzureDevOpsOptions AzureDevOps { get; set; } = new();
}

/// <summary>The states of an edit session.</summary>
public static class DraftStatus
{
    public const string Open = "open";

    /// <summary>Save / PR done; further edits update the pull request.</summary>
    public const string Submitted = "submitted";

    public const string Merged = "merged";

    public const string Discarded = "discarded";
}

/// <summary>A pull request opened for a draft and what the host says about it (shown read-only).</summary>
public sealed class PullRequestInfo
{
    /// <summary><c>github</c>, <c>azure-devops</c> or <c>none</c>.</summary>
    public required string Host { get; set; }

    /// <summary>The pull request's number or id; empty with the host <c>none</c>.</summary>
    public string Id { get; set; } = "";

    /// <summary>Where people review it; null with the host <c>none</c>.</summary>
    public string? Url { get; set; }

    /// <summary><c>open</c>, <c>approved</c>, <c>changes-requested</c>, <c>merged</c>, <c>abandoned</c>.</summary>
    public string Status { get; set; } = PullRequestStatus.Open;

    /// <summary>The merge commit once merged: what a rollback reverts.</summary>
    public string? MergeCommit { get; set; }

    /// <summary>The draft revision the description was written for; a newer one updates it.</summary>
    public string? Revision { get; set; }

    /// <summary>The change risk in the description (and its label).</summary>
    public string? Risk { get; set; }

    public DateTimeOffset? CheckedAt { get; set; }
}

/// <summary>The states of a pull request as Atlas shows them.</summary>
public static class PullRequestStatus
{
    public const string Open = "open";
    public const string Approved = "approved";
    public const string ChangesRequested = "changes-requested";
    public const string Merged = "merged";
    public const string Abandoned = "abandoned";
}

/// <summary>An edit session (in the API: a draft): a branch with the editors' commits.</summary>
public sealed class DraftInfo
{
    public required string Id { get; set; }

    public required string Title { get; set; }

    public required string Reason { get; set; }

    public required string Branch { get; set; }

    /// <summary>The branch the draft starts from and is merged into.</summary>
    public required string BaseBranch { get; set; }

    public required AtlasUser CreatedBy { get; set; }

    public DateTimeOffset CreatedAt { get; set; }

    public DateTimeOffset UpdatedAt { get; set; }

    /// <summary>The draft's commit (12 characters); every edit changes it.</summary>
    public string Revision { get; set; } = "";

    /// <summary>Commits with changes (the opening commit not counted).</summary>
    public int Changes { get; set; }

    public string Status { get; set; } = DraftStatus.Open;

    /// <summary>Files that conflict with <c>main</c> after it moved (the rebase was not possible).</summary>
    public List<string> Conflicts { get; set; } = [];

    /// <summary>Ticket numbers found in the reason.</summary>
    public List<string> Tickets { get; set; } = [];

    /// <summary>Everyone who edited, in order of their first edit.</summary>
    public List<AtlasUser> Editors { get; set; } = [];

    /// <summary>Who has the session open now (not stored).</summary>
    public List<AtlasUser> Present { get; set; } = [];

    public PullRequestInfo? PullRequest { get; set; }

    /// <summary>How to roll the change back, as the editor wrote it at Save / PR; kept for later updates of the description.</summary>
    public string? Rollback { get; set; }

    /// <summary>The change risk the editors raised it to at Save / PR (above the analysis's), or null.</summary>
    public string? RaisedRisk { get; set; }

    /// <summary>The draft's findings summary (not stored).</summary>
    public Summary? Summary { get; set; }

    internal DraftInfo Copy() => (DraftInfo)MemberwiseClone();
}

/// <summary>A live update about a draft: <c>changed</c>, <c>presence</c> or <c>status</c>.</summary>
public sealed record DraftEvent(string Type, string Draft)
{
    public string? Revision { get; init; }

    public AtlasUser? Author { get; init; }

    /// <summary>The items an edit changed (item paths).</summary>
    public List<string>? Items { get; init; }

    public List<string>? Files { get; init; }

    public List<AtlasUser>? Users { get; init; }

    public string? Status { get; init; }
}

/// <summary><c>POST /api/drafts</c>.</summary>
public sealed record CreateDraft(string Title, string Reason);

/// <summary><c>PATCH /api/drafts/{id}</c>.</summary>
public sealed record UpdateDraft(string? Title, string? Reason);

/// <summary>One edit operation as JSON (<c>op</c>: set, add, remove, move).</summary>
public sealed class EditOp
{
    public required string Op { get; set; }

    /// <summary>The item path (set, remove, move): <c>element:web/interface:https</c>.</summary>
    public string? Item { get; set; }

    public string? Property { get; set; }

    /// <summary>The new value (set); null removes the property.</summary>
    public List<string>? Value { get; set; }

    /// <summary>The value the editor started from (set); empty or <see cref="ExpectAbsent"/>: the property must not be set.</summary>
    public List<string>? Expected { get; set; }

    public bool ExpectAbsent { get; set; }

    /// <summary>The construct (add): element, zone, connection …</summary>
    public string? Kind { get; set; }

    /// <summary>The new item's properties (add).</summary>
    public Dictionary<string, List<string>>? Properties { get; set; }

    /// <summary>The parent item (add, move).</summary>
    public string? Parent { get; set; }

    /// <summary>The file (add, move to the top level).</summary>
    public string? File { get; set; }
}

/// <summary><c>POST /api/drafts/{id}/edits</c>: the operations succeed together or not at all.</summary>
public sealed class EditRequest
{
    public List<EditOp> Operations { get; set; } = [];

    /// <summary>When given, the edit is refused with 412 unless the draft is still at this revision.</summary>
    public string? Revision { get; set; }
}

public sealed record EditResponse(DraftInfo Draft, List<string> Files);

/// <summary>A file save that conflicts with someone else's change of the same lines.</summary>
public sealed record FileConflict(string Path, string Current, string Yours, string Merged);

/// <summary>
/// <c>POST /api/drafts/{id}/pull-request</c> (and <c>…/preview</c>): the rollback notes, and a change risk higher than the
/// analysis says (never lower); null keeps the earlier values.
/// </summary>
public sealed record SubmitDraft(string? Rollback, string? Risk = null);

/// <summary>What Save / PR would send: the host, the title, the description and the change risk.</summary>
public sealed record PullRequestPreview(string Host, string Title, string Description, string Risk, List<string> Labels);

/// <summary>
/// <c>POST /api/drafts/{id}/language/{complete|hover|definition|check}</c>: a file of the session as the code editor holds it
/// (unsaved), and the cursor (a UTF-16 offset).
/// </summary>
public sealed record LanguageRequest(string Path, string Text, int Offset = 0);

/// <summary><c>GET /api/drafts/{id}/impact</c>.</summary>
public sealed record ImpactResponse(ImpactReport Report, string Markdown, string Base, string Revision);

[JsonSourceGenerationOptions(
    PropertyNamingPolicy = JsonKnownNamingPolicy.CamelCase,
    DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull)]
[JsonSerializable(typeof(DraftInfo))]
[JsonSerializable(typeof(List<DraftInfo>))]
[JsonSerializable(typeof(DraftEvent))]
[JsonSerializable(typeof(CreateDraft))]
[JsonSerializable(typeof(UpdateDraft))]
[JsonSerializable(typeof(EditRequest))]
[JsonSerializable(typeof(EditResponse))]
[JsonSerializable(typeof(FileConflict))]
[JsonSerializable(typeof(EditConflict))]
[JsonSerializable(typeof(ImpactResponse))]
[JsonSerializable(typeof(AuthInfo))]
[JsonSerializable(typeof(SubmitDraft))]
[JsonSerializable(typeof(PullRequestPreview))]
[JsonSerializable(typeof(LanguageRequest))]
[JsonSerializable(typeof(List<string>))]
[JsonSerializable(typeof(Language.Editing.ItemDetails))]
[JsonSerializable(typeof(Analysis.CodeEditor.CompletionList))]
[JsonSerializable(typeof(Analysis.CodeEditor.HoverInfo))]
[JsonSerializable(typeof(Analysis.CodeEditor.SourceLocation))]
[JsonSerializable(typeof(List<Analysis.CodeEditor.FileProblem>))]
public sealed partial class DraftJson : JsonSerializerContext;
