using System.Text.Json.Serialization;
using Tarol.Atlas.Analysis.Model;

namespace Tarol.Atlas.Analysis;

/// <summary>
/// JSON of the analysis (source-generated, no reflection): camelCase names and absent values left out, as the prototype's
/// viewer expects them.
/// </summary>
[JsonSourceGenerationOptions(
    PropertyNamingPolicy = JsonKnownNamingPolicy.CamelCase,
    DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull)]
[JsonSerializable(typeof(AnalysisResult))]
[JsonSerializable(typeof(Landscape))]
[JsonSerializable(typeof(List<Finding>))]
[JsonSerializable(typeof(List<RequiredFlow>))]
[JsonSerializable(typeof(CheckReport))]
[JsonSerializable(typeof(List<SearchHit>))]
public sealed partial class AtlasJson : JsonSerializerContext;
