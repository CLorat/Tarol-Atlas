using System.Text.Json;
using System.Text.Json.Nodes;
using Tarol.Atlas.Analysis.Model;
using Tarol.Atlas.Language;

namespace Tarol.Atlas.Analysis.Tests;

internal static class Support
{
    public static string RepoRoot { get; } = FindRoot();

    public static string Example => Path.Combine(RepoRoot, "examples", "webshop-fra1");

    public static string PrototypeYaml => Path.Combine(RepoRoot, "tests", "fixtures", "prototype-yaml");

    /// <summary>The date the prototype's findings were taken on.</summary>
    public static readonly DateOnly AsOf = new(2026, 12, 4);

    private static string FindRoot()
    {
        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        while (dir is not null && !File.Exists(Path.Combine(dir.FullName, "Tarol.Atlas.slnx")))
        {
            dir = dir.Parent;
        }

        return dir?.FullName ?? throw new InvalidOperationException("Tarol.Atlas.slnx not found");
    }

    public static AnalysisResult AnalyzeFolder(string folder) =>
        Checker.Analyze(LandscapeLoader.LoadFolder(folder), new AnalyzeOptions { Now = AsOf });

    /// <summary>Analyses one landscape given as .atlas text.</summary>
    public static AnalysisResult Analyze(string atlas, string? now = null) =>
        Checker.Analyze(LandscapeLoader.LoadTexts([("t.atlas", atlas)]), new AnalyzeOptions { Now = now is null ? AsOf : DateOnly.Parse(now, System.Globalization.CultureInfo.InvariantCulture) });

    public static List<Finding> Codes(this AnalysisResult a, string code) => a.Findings.FindAll(f => f.Code == code);

    /// <summary>A finding as one comparable line (no file: the prototype's paths differ).</summary>
    public static string Line(JsonNode f)
    {
        var rating = f["rating"] is { } r ? $"{r["level"]}/{r["impact"]}/{string.Join("", r["dims"]!.AsArray().Select(d => d!.GetValue<string>()))}" : "-";
        var refs = string.Join(",", f["refs"]!.AsArray().Select(x => Unnumbered(x!.GetValue<string>())));
        return $"{f["severity"]} {f["code"]} [{refs}] {rating} risk={f["risk"]} accepted={f["accepted"]} | {f["message"]}";
    }

    /// <summary>
    /// An unnamed connection's id without its number (<c>web->db#12</c> → <c>web->db#</c>): the number counts the connections in
    /// load order, which depends on how the files are split, not on what the landscape says.
    /// </summary>
    public static string Unnumbered(string text) => System.Text.RegularExpressions.Regex.Replace(text, @"((?:->|-\\u003E)[^,""\]]*)#\d+", "$1#");

    public static List<string> Lines(AnalysisResult a) =>
        [.. JsonNode.Parse(JsonSerializer.Serialize(a.Findings, AtlasJson.Default.ListFinding))!.AsArray().Select(f => Line(f!))];
}
