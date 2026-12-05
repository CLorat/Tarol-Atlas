using System.Globalization;
using System.Text;
using Tarol.Atlas.Server.Drafts;

namespace Tarol.Atlas.Server.PullRequests;

/// <summary>
/// The pull request's description (ADR-003 §5): why (the reason and its tickets), the impact analysis with the change risk,
/// how to roll back, and who edited. Markdown, as GitHub and Azure DevOps render it.
/// </summary>
public static class PullRequestText
{
    /// <summary>Marks Atlas's pull requests and names the session.</summary>
    public static string Marker(string draft) => $"<!-- tarol-atlas session {draft} -->";

    public static IReadOnlyList<string> Labels(string risk) => ["atlas", $"risk:{risk}"];

    /// <summary>The risk the pull request is labelled with: the analysis's, or the editors' when they raised it.</summary>
    public static string Risk(string computed, string? raised) =>
        raised is not null && Level(raised) > Level(computed) ? raised : computed;

    /// <summary>The position of a risk in <c>low, medium, high, critical</c>; -1 for anything else.</summary>
    public static int Level(string risk) => Analysis.Impact.RiskLevels.ToList().IndexOf(risk);

    public static string Description(DraftInfo draft, ImpactResponse impact, string? rollback, string? ticketUrl, int max = int.MaxValue,
        string? raisedRisk = null)
    {
        ArgumentNullException.ThrowIfNull(draft);
        ArgumentNullException.ThrowIfNull(impact);
        var inv = CultureInfo.InvariantCulture;
        var head = new StringBuilder();
        head.Append(Marker(draft.Id)).Append("\n\n## Why\n\n").Append(draft.Reason.Trim()).Append('\n');
        if (draft.Tickets.Count > 0)
        {
            head.Append("\n**Tickets:** ")
                .Append(string.Join(", ", draft.Tickets.Select(t => ticketUrl is null ? t : $"[{t}]({ticketUrl.Replace("{ticket}", Uri.EscapeDataString(t), StringComparison.Ordinal)})")))
                .Append('\n');
        }

        var tail = new StringBuilder();
        tail.Append("\n## Rollback\n\n");
        tail.Append(string.IsNullOrWhiteSpace(rollback) ? "_No notes given._\n" : rollback.Trim() + "\n");
        if (impact.Report.FlowsAdded.Count > 0)
        {
            // what the analysis knows must be undone outside the repository
            tail.Append("\nAfter a rollback, close the firewall flows opened for this change again:\n\n");
            foreach (var f in impact.Report.FlowsAdded)
            {
                tail.Append(inv, $"- {f.From} → {f.To} {f.Protocol}/{f.Ports}\n");
            }
        }

        tail.Append("\nBefore the merge, closing this pull request changes nothing. After the merge, revert the merge commit ")
            .Append("(the host's *Revert* button, or `git revert -m 1 <merge commit>` on ")
            .Append(inv, $"`{draft.BaseBranch}`); Atlas shows the earlier landscape after its next pull.\n");
        tail.Append("\n## Session\n\n");
        tail.Append(inv, $"- Branch `{draft.Branch}` into `{draft.BaseBranch}` (base `{impact.Base}`, revision `{impact.Revision}`)\n");
        tail.Append(inv, $"- Edited by {(draft.Editors.Count == 0 ? draft.CreatedBy.Name : string.Join(", ", draft.Editors.Select(e => e.Name)))}; ")
            .Append(inv, $"{draft.Changes} commit{(draft.Changes == 1 ? "" : "s")}\n");
        tail.Append(inv, $"- Opened with Tarol Atlas by {draft.CreatedBy.Name}\n");

        var computed = impact.Report.Risk;
        var raised = Risk(computed, raisedRisk) == computed ? "" : $"**Change risk raised to {raisedRisk} by the editors** (the analysis says {computed}).\n\n";
        var impactText = $"\n## Impact\n\n{raised}{impact.Markdown.TrimEnd()}\n";
        var room = max - head.Length - tail.Length;
        if (impactText.Length > room)
        {
            const string Cut = "\n\n_… shortened to the host's limit; the full impact analysis is in Atlas._\n";
            impactText = room > Cut.Length + 40 ? impactText[..(room - Cut.Length)] + Cut : Cut.TrimStart();
        }

        var text = head.Append(impactText).Append(tail).ToString();
        return text.Length <= max ? text : text[..max];
    }
}
