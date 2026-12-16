using System.Text.Json.Serialization;

namespace Atlas.Tests;

/// <summary>The bits of GLPI's high-level API the tests read and write (D-44); JSON is source-generated, as everywhere here.</summary>
[JsonSourceGenerationOptions(PropertyNamingPolicy = JsonKnownNamingPolicy.SnakeCaseLower)]
[JsonSerializable(typeof(GlpiToken))]
[JsonSerializable(typeof(GlpiCreated))]
[JsonSerializable(typeof(GlpiLocation))]
internal sealed partial class GlpiJson : JsonSerializerContext;

/// <summary>The answer of <c>POST /token</c>.</summary>
internal sealed record GlpiToken(string AccessToken);

/// <summary>The answer of a <c>POST</c> that created an item.</summary>
internal sealed record GlpiCreated(int Id);

/// <summary>A location (<c>Dropdowns/Location</c>), as far as the tests need it.</summary>
internal sealed record GlpiLocation(string Name, string? Comment);
