namespace Tarol.Atlas.Analysis.Model;

/// <summary>Severity names as written in output: <c>error</c>, <c>warning</c>, <c>info</c>.</summary>
public static class Sev
{
    public const string Error = "error";
    public const string Warning = "warning";
    public const string Info = "info";

    public static int Order(string severity) => severity switch { Error => 0, Warning => 1, _ => 2 };
}

/// <summary>A risk rating: likelihood (severity, internet exposure) × impact (protection needs).</summary>
public sealed record Rating(string Level, string Impact, IReadOnlyList<string> Dims);

/// <summary>A problem found in the landscape (or, with a code of the language, in its files).</summary>
public sealed class Finding
{
    internal Finding Copy() => (Finding)MemberwiseClone();

    public required string Severity { get; set; }

    public required string Code { get; set; }

    public required string Message { get; set; }

    /// <summary>Element, connection, rule or zone ids the finding is about.</summary>
    public List<string> Refs { get; set; } = [];

    public string? File { get; set; }

    public int? Line { get; set; }

    public int? Column { get; set; }

    /// <summary>Stable fingerprint: code + refs. Used to match risks.</summary>
    public string? Key { get; set; }

    public Rating? Rating { get; set; }

    /// <summary>Risk in the register covering this finding.</summary>
    public string? Risk { get; set; }

    /// <summary>Covered by an accepted, unexpired risk; not counted as a problem.</summary>
    public bool? Accepted { get; set; }

    /// <summary><c>file:line:col: severity: message [code]</c>.</summary>
    public override string ToString() =>
        $"{(File is null ? "" : Line is null ? File + ": " : $"{File}:{Line}:{Column}: ")}{Severity}: {Message} [{Code}]";
}

public sealed class Reachability
{
    internal Reachability Copy() => (Reachability)MemberwiseClone();

    public required string InterfaceId { get; set; }

    public required string Element { get; set; }

    public required string RuleId { get; set; }

    public List<string> Sources { get; set; } = [];

    public bool FromUntrusted { get; set; }
}

public sealed class Exposure
{
    public List<string> ViaRules { get; set; } = [];

    public List<string> Interfaces { get; set; } = [];
}

/// <summary>A server-to-server flow the firewall has to allow, derived from component connections.</summary>
public sealed class RequiredFlow
{
    public required string Id { get; set; }

    public required string From { get; set; }

    public required string To { get; set; }

    public string? FromZone { get; set; }

    public string? ToZone { get; set; }

    public List<string> Sources { get; set; } = [];

    public List<string> Destinations { get; set; } = [];

    public required string Protocol { get; set; }

    public List<PortRange> Ports { get; set; } = [];

    public List<string> Apps { get; set; } = [];

    public List<string> Via { get; set; } = [];

    public bool Filtered { get; set; }

    /// <summary><c>allowed</c>, <c>missing</c>, <c>denied</c> or <c>unfiltered</c>.</summary>
    public required string Status { get; set; }

    public List<string> Rules { get; set; } = [];
}

public sealed record HostedComponent(string Id, string Name, string Kind, IReadOnlyList<string> Systems);

public sealed class ViewInfo
{
    /// <summary><c>systems</c> or <c>servers</c>.</summary>
    public required string Kind { get; set; }

    /// <summary>Original element id → node id in this view.</summary>
    public Dictionary<string, string> Map { get; set; } = [];

    public List<RequiredFlow>? Flows { get; set; }

    public Dictionary<string, List<HostedComponent>>? Hosted { get; set; }
}

/// <summary>The result of an analysis: the landscape, findings and what the firewall checks derived.</summary>
public sealed class AnalysisResult
{
    internal AnalysisResult Copy() => (AnalysisResult)MemberwiseClone();

    public required Landscape Landscape { get; set; }

    public List<Finding> Findings { get; set; } = [];

    /// <summary>Connection id → firewall rule ids that permit it.</summary>
    public Dictionary<string, List<string>> ConnectionRules { get; set; } = [];

    /// <summary>Connection id → whether it crosses a filtered boundary.</summary>
    public Dictionary<string, bool> ConnectionFiltered { get; set; } = [];

    /// <summary>Rule id → connection ids it is used by.</summary>
    public Dictionary<string, List<string>> RuleUsage { get; set; } = [];

    /// <summary>Elements reachable from untrusted zones through the firewall.</summary>
    public Dictionary<string, Exposure> Exposed { get; set; } = [];

    public List<Reachability> Reachability { get; set; } = [];

    /// <summary>Date of the analysis (risk expiry is relative to it), YYYY-MM-DD.</summary>
    public string? AsOf { get; set; }

    /// <summary>Present on derived views (systems, servers).</summary>
    public ViewInfo? View { get; set; }
}
