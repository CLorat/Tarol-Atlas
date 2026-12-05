using System.Text.Json.Serialization;
using Tarol.Atlas.Analysis.Model;

namespace Tarol.Atlas.Server.Api;

/// <summary><c>GET /api/landscape</c>: what is loaded, from where, and how it stands.</summary>
public sealed class LandscapeInfo
{
    /// <summary>Whether a source is set (configured, or the example was loaded).</summary>
    public bool Configured { get; set; }

    /// <summary>Whether the bundled example can be loaded (<c>POST /api/example</c>): no source configured and the example exists.</summary>
    public bool ExampleAvailable { get; set; }

    /// <summary>Whether <c>POST /api/webhook</c> is enabled.</summary>
    public bool Webhook { get; set; }

    public string? Source { get; set; }

    public string? Revision { get; set; }

    public DateTimeOffset? LoadedAt { get; set; }

    public DateTimeOffset? LastAttempt { get; set; }

    /// <summary>Why the last reload failed; the last good snapshot stays served.</summary>
    public string? LoadError { get; set; }

    public string? AsOf { get; set; }

    public string? Title { get; set; }

    public List<string> Files { get; set; } = [];

    public Counts? Counts { get; set; }

    public Summary? Summary { get; set; }

    public DiagramSpec? Diagram { get; set; }
}

public sealed class Counts
{
    public int Zones { get; set; }

    public int Elements { get; set; }

    public int Connections { get; set; }

    public int Rules { get; set; }

    public int Systems { get; set; }

    public int Risks { get; set; }
}

/// <summary>A server-sent event: a new snapshot was published.</summary>
public sealed record RevisionEvent(string Revision, DateTimeOffset LoadedAt);

[JsonSourceGenerationOptions(
    PropertyNamingPolicy = JsonKnownNamingPolicy.CamelCase,
    DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull)]
[JsonSerializable(typeof(LandscapeInfo))]
[JsonSerializable(typeof(RevisionEvent))]
public sealed partial class ServerJson : JsonSerializerContext;
