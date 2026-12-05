using System.Globalization;
using System.Text.Json;
using Tarol.Atlas.Analysis;
using Tarol.Atlas.Analysis.Model;
using Tarol.Atlas.Language;

namespace Tarol.Atlas.Cli;

public static partial class AtlasCli
{
    private static async Task<(AnalysisResult? Result, int Files)> AnalyzeAsync(Options o, TextWriter error)
    {
        var root = Root(o);
        if (!Directory.Exists(root))
        {
            await error.WriteLineAsync($"not a folder: {root}").ConfigureAwait(false);
            return (null, 0);
        }

        DateOnly? now = null;
        if (o.Value("--now") is { } n)
        {
            if (!DateOnly.TryParseExact(n, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var d))
            {
                throw new ArgumentException("--now expects YYYY-MM-DD");
            }

            now = d;
        }

        var load = LandscapeLoader.LoadFolder(root);
        if (load.Files.Count == 0)
        {
            await error.WriteLineAsync($"no .atlas or .yaml files in {root}").ConfigureAwait(false);
            return (null, 0);
        }

        return (Checker.Analyze(load, new AnalyzeOptions { Now = now }), load.Files.Count);
    }

    private static async Task<int> CheckAsync(Options o, TextWriter output, TextWriter error)
    {
        var format = o.Value("--format") ?? "text";
        if (format is not ("text" or "gnu"))
        {
            throw new ArgumentException("--format is text or gnu");
        }

        var (a, files) = await AnalyzeAsync(o, error).ConfigureAwait(false);
        if (a is null)
        {
            return Usage;
        }

        var report = CheckReport.Of(a);
        var problems = a.Findings.Where(f => f.Accepted != true).ToList();
        var failed = report.Summary.Errors > 0 || (o.Has("--strict") && report.Summary.Warnings > 0);
        if (o.Has("--json"))
        {
            await output.WriteLineAsync(JsonSerializer.Serialize(report, AtlasJson.Default.CheckReport)).ConfigureAwait(false);
            return failed ? Failed : Ok;
        }

        var shown = o.Has("--quiet") ? problems.Where(f => f.Severity != Sev.Info).ToList() : problems;
        if (format == "gnu")
        {
            foreach (var f in shown)
            {
                await output.WriteLineAsync(f.ToString()).ConfigureAwait(false);
            }

            return failed ? Failed : Ok;
        }

        var l = a.Landscape;
        await output.WriteLineAsync($"{l.Title}  ({files} files, {l.Zones.Count} zones, {l.Elements.Count} elements, {l.Connections.Count} connections, {l.Firewall.Count} firewall rules, as of {a.AsOf})").ConfigureAwait(false);
        await output.WriteLineAsync().ConfigureAwait(false);
        foreach (var f in shown)
        {
            await output.WriteLineAsync(Line(f)).ConfigureAwait(false);
        }

        if (l.Risks.Count > 0)
        {
            await output.WriteLineAsync("\nRisk register:").ConfigureAwait(false);
            foreach (var r in l.Risks)
            {
                var state = r.Accepted ? $"accepted until {r.Until}{(r.DaysLeft <= 30 ? $" ({r.DaysLeft} days left)" : "")}"
                    : r.Expired ? $"EXPIRED {r.Until}" : r.Status;
                var count = r.Findings.Count > 0 ? $"  [{r.Findings.Count} finding(s)]" : "";
                await output.WriteLineAsync($"  {r.Id,-12} {r.Level,-8} {state,-23} {r.Title}{count}").ConfigureAwait(false);
            }

            var accepted = a.Findings.Where(f => f.Accepted == true).ToList();
            if (o.Has("--accepted") && accepted.Count > 0)
            {
                await output.WriteLineAsync("\nAccepted findings:").ConfigureAwait(false);
                foreach (var f in accepted)
                {
                    await output.WriteLineAsync(Line(f)).ConfigureAwait(false);
                }
            }
        }

        if (a.Exposed.Count > 0)
        {
            await output.WriteLineAsync("\nInternet-reachable elements:").ConfigureAwait(false);
            foreach (var (id, x) in a.Exposed)
            {
                await output.WriteLineAsync($"  {id}  interfaces: {string.Join(", ", x.Interfaces)}  via {string.Join(", ", x.ViaRules)}").ConfigureAwait(false);
            }
        }

        var s = report.Summary;
        await output.WriteLineAsync($"\n{s.Errors} error(s), {s.Warnings} warning(s), {s.Infos} info{(s.Accepted > 0 ? $", {s.Accepted} accepted" : "")}").ConfigureAwait(false);
        return failed ? Failed : Ok;
    }

    private static string Line(Finding f)
    {
        var severity = f.Severity switch { Sev.Error => "error  ", Sev.Warning => "warning", _ => "info   " };
        var level = f.Rating?.Level ?? "";
        var risk = f.Risk is null ? "" : $"  ({f.Risk})";
        var at = f.File is null ? "" : f.Line is null ? $"  [{f.File}]" : $"  [{f.File}:{f.Line}:{f.Column}]";
        return $"{severity} {level,-8} {f.Code,-24} {f.Message}{risk}{at}";
    }

    private static async Task<int> RulesAsync(Options o, TextWriter output, TextWriter error)
    {
        var (a, _) = await AnalyzeAsync(o, error).ConfigureAwait(false);
        if (a is null)
        {
            return Usage;
        }

        var all = Views.RequiredFlows(a).List.Where(f => f.Filtered).ToList();
        var notAllowed = all.Count(f => f.Status != "allowed");
        var flows = o.Has("--missing") ? all.Where(f => f.Status != "allowed").ToList() : all;
        if (o.Has("--csv"))
        {
            await output.WriteAsync(Views.FlowsCsv(a, flows)).ConfigureAwait(false);
            return notAllowed > 0 ? Failed : Ok;
        }

        string Name(string id) => a.Landscape.Elements.Find(e => e.Id == id)?.Name ?? id;
        var rows = flows
            .OrderBy(f => f.FromZone ?? "", StringComparer.OrdinalIgnoreCase)
            .ThenBy(f => Name(f.From), StringComparer.OrdinalIgnoreCase)
            .Select(f => new[]
            {
                f.Status switch { "allowed" => "allowed", "missing" => "MISSING", "denied" => "denied", _ => "-" },
                $"{Name(f.From)} ({string.Join(' ', f.Sources)})",
                $"{Name(f.To)} ({string.Join(' ', f.Destinations)})",
                $"{f.Protocol}/{Net.FormatPorts(f.Ports)}",
                string.Join('/', f.Apps),
                f.Rules.Count > 0 ? string.Join(',', f.Rules) : "-",
                f.Via.Count.ToString(CultureInfo.InvariantCulture),
            })
            .ToList();
        string[] head = ["status", "source", "destination", "port", "app", "rules", "conns"];
        var widths = head.Select((h, i) => rows.Select(r => r[i].Length).Prepend(h.Length).Max()).ToArray();
        string Row(string[] r) => string.Join("  ", r.Select((x, i) => x.PadRight(widths[i]))).TrimEnd();
        await output.WriteLineAsync(Row(head)).ConfigureAwait(false);
        foreach (var r in rows)
        {
            await output.WriteLineAsync(Row(r)).ConfigureAwait(false);
        }

        await output.WriteLineAsync($"\n{all.Count} server-to-server flows cross a firewall, {notAllowed} not allowed").ConfigureAwait(false);
        return notAllowed > 0 ? Failed : Ok;
    }

    private static async Task<int> ExportAsync(Options o, TextWriter output, TextWriter error)
    {
        var view = o.Value("--view") ?? "network";
        if (view is not ("network" or "systems" or "servers"))
        {
            throw new ArgumentException("--view is network, systems or servers");
        }

        var (a, _) = await AnalyzeAsync(o, error).ConfigureAwait(false);
        if (a is null)
        {
            return Usage;
        }

        var result = view switch
        {
            "systems" => Views.SystemView(a, o.Value("--open")),
            "servers" => Views.ServerView(a),
            _ => a,
        };
        var json = JsonSerializer.Serialize(result, AtlasJson.Default.AnalysisResult);
        if ((o.Value("-o") ?? o.Value("--out")) is { } file)
        {
            await File.WriteAllTextAsync(file, json).ConfigureAwait(false);
            await error.WriteLineAsync($"wrote {file}").ConfigureAwait(false);
        }
        else
        {
            await output.WriteLineAsync(json).ConfigureAwait(false);
        }

        return Ok;
    }
}
