namespace Tarol.Atlas.Analysis.Model;

/// <summary>What <c>atlas check --json</c> and the server's findings endpoint return (the prototype's <c>check --json</c>).</summary>
public sealed class CheckReport
{
    public string? AsOf { get; set; }

    public List<Finding> Findings { get; set; } = [];

    public List<Risk> Risks { get; set; } = [];

    public Dictionary<string, Exposure> Exposed { get; set; } = [];

    /// <summary>Counts of the problems (findings not covered by an accepted risk).</summary>
    public Summary Summary { get; set; } = new();

    public static CheckReport Of(AnalysisResult a)
    {
        ArgumentNullException.ThrowIfNull(a);
        var problems = a.Findings.Where(f => f.Accepted != true).ToList();
        return new CheckReport
        {
            AsOf = a.AsOf,
            Findings = a.Findings,
            Risks = a.Landscape.Risks,
            Exposed = a.Exposed,
            Summary = new Summary
            {
                Errors = problems.Count(f => f.Severity == Sev.Error),
                Warnings = problems.Count(f => f.Severity == Sev.Warning),
                Infos = problems.Count(f => f.Severity == Sev.Info),
                Accepted = a.Findings.Count - problems.Count,
            },
        };
    }
}

public sealed class Summary
{
    public int Errors { get; set; }

    public int Warnings { get; set; }

    public int Infos { get; set; }

    public int Accepted { get; set; }
}
