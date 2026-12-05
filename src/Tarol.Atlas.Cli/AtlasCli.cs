using Tarol.Atlas.Language;
using Tarol.Atlas.Language.Editing;
using Tarol.Atlas.Language.Printing;

namespace Tarol.Atlas.Cli;

/// <summary>
/// <c>atlas</c>: the command line on the same engine as the server. Exit codes: 0 ok, 1 the check failed (errors, or with
/// <c>--strict</c> warnings; missing flows with <c>rules --missing</c>; unformatted files with <c>format --check</c>), 2 usage.
/// </summary>
public static partial class AtlasCli
{
    public const int Ok = 0;
    public const int Failed = 1;
    public const int Usage = 2;

    private const string Help = """
        atlas – Tarol Atlas command line

          atlas check   [dir] [--strict] [--quiet] [--json] [--accepted] [--now YYYY-MM-DD] [--format text|gnu]
          atlas rules   [dir] [--missing] [--csv] [--now YYYY-MM-DD]
          atlas export  [dir] [--view network|systems|servers] [--open <system>] [--now YYYY-MM-DD] [-o file]
          atlas convert <dir|file.yaml> [-o out-dir]     YAML (prototype format) → .atlas
          atlas format  [dir|file.atlas] [--check]
          atlas split   [dir] [--check]               one file per app, server and vendor (docs/language/layout.md)

        dir defaults to $ATLAS_DIR or the current folder.
        Exit codes: 0 ok · 1 check failed · 2 usage error.
        """;

    private static readonly Dictionary<string, string[]> Allowed = new(StringComparer.Ordinal)
    {
        ["check"] = ["--strict", "--quiet", "--json", "--accepted", "--now", "--format"],
        ["rules"] = ["--missing", "--csv", "--now"],
        ["export"] = ["--view", "--open", "--now", "-o", "--out"],
        ["convert"] = ["-o", "--out"],
        ["format"] = ["--check"],
        ["split"] = ["--check"],
    };

    public static async Task<int> RunAsync(string[] args, TextWriter output, TextWriter error)
    {
        ArgumentNullException.ThrowIfNull(args);
        ArgumentNullException.ThrowIfNull(output);
        ArgumentNullException.ThrowIfNull(error);
        if (args.Length == 0 || args[0] is "-h" or "--help" or "help")
        {
            await output.WriteLineAsync(Help).ConfigureAwait(false);
            return args.Length == 0 ? Usage : Ok;
        }

        Options options;
        try
        {
            options = Options.Parse(args[1..]);
        }
        catch (ArgumentException e)
        {
            await error.WriteLineAsync(e.Message).ConfigureAwait(false);
            return Usage;
        }

        if (options.Has("--help") || options.Has("-h"))
        {
            await output.WriteLineAsync(Help).ConfigureAwait(false);
            return Ok;
        }

        if (Allowed.TryGetValue(args[0], out var allowed) && options.Names.FirstOrDefault(n => !allowed.Contains(n)) is { } unknown)
        {
            // an option the command does not know is a mistake, not something to ignore (atlas format --chek would rewrite files)
            await error.WriteLineAsync($"atlas {args[0]} has no option {unknown} – see atlas --help").ConfigureAwait(false);
            return Usage;
        }

        try
        {
            return args[0] switch
            {
                "check" => await CheckAsync(options, output, error).ConfigureAwait(false),
                "rules" => await RulesAsync(options, output, error).ConfigureAwait(false),
                "export" => await ExportAsync(options, output, error).ConfigureAwait(false),
                "convert" => await ConvertAsync(options, output, error).ConfigureAwait(false),
                "format" => await FormatAsync(options, output, error).ConfigureAwait(false),
                "split" => await SplitAsync(options, output, error).ConfigureAwait(false),
                _ => await UnknownAsync(args[0], error).ConfigureAwait(false),
            };
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException or ArgumentException)
        {
            await error.WriteLineAsync(e.Message).ConfigureAwait(false);
            return Usage;
        }
    }

    private static async Task<int> UnknownAsync(string command, TextWriter error)
    {
        await error.WriteLineAsync($"unknown command \"{command}\" – see atlas --help").ConfigureAwait(false);
        return Usage;
    }

    private static string Root(Options o) => Path.GetFullPath(o.Positional.FirstOrDefault()
        ?? Environment.GetEnvironmentVariable("ATLAS_DIR") ?? ".");

    private static async Task<int> ConvertAsync(Options o, TextWriter output, TextWriter error)
    {
        var source = Root(o);
        var single = File.Exists(source);
        if (!single && !Directory.Exists(source))
        {
            await error.WriteLineAsync($"not found: {source}").ConfigureAwait(false);
            return Usage;
        }

        var root = single ? Path.GetDirectoryName(source)! : source;
        var files = single ? [Path.GetFileName(source)] : LandscapeLoader.FindFiles(root).Where(f => !f.EndsWith(".atlas", StringComparison.Ordinal)).ToList();
        var outDir = Path.GetFullPath(o.Value("-o") ?? o.Value("--out") ?? root);
        var diagnostics = new DiagnosticBag();
        foreach (var rel in files)
        {
            var file = LandscapeLoader.Parse(rel, await File.ReadAllTextAsync(Path.Combine(root, rel)).ConfigureAwait(false), diagnostics);
            var target = Path.Combine(outDir, Path.ChangeExtension(rel, ".atlas"));
            Directory.CreateDirectory(Path.GetDirectoryName(target)!);
            await File.WriteAllTextAsync(target, Printer.Print(file.Root)).ConfigureAwait(false);
            await output.WriteLineAsync($"{rel} → {Path.GetRelativePath(Environment.CurrentDirectory, target)}").ConfigureAwait(false);
        }

        foreach (var d in diagnostics.Items)
        {
            await error.WriteLineAsync(d.ToString()).ConfigureAwait(false);
        }

        return diagnostics.Items.Any(d => d.Severity == Severity.Error) ? Failed : Ok;
    }

    private static async Task<int> FormatAsync(Options o, TextWriter output, TextWriter error)
    {
        var source = Root(o);
        var single = File.Exists(source);
        var root = single ? Path.GetDirectoryName(source)! : source;
        var files = single ? [Path.GetFileName(source)] : LandscapeLoader.FindFiles(root).Where(f => f.EndsWith(".atlas", StringComparison.Ordinal)).ToList();
        var check = o.Has("--check");
        var changed = 0;
        var failed = false;
        foreach (var rel in files)
        {
            var path = Path.Combine(root, rel);
            var text = await File.ReadAllTextAsync(path).ConfigureAwait(false);
            var diagnostics = new DiagnosticBag();
            var file = LandscapeLoader.Parse(rel, text, diagnostics);
            if (diagnostics.Items.Any(d => d.Severity == Severity.Error))
            {
                // never rewrite a file the formatter did not understand completely
                foreach (var d in diagnostics.Items)
                {
                    await error.WriteLineAsync(d.ToString()).ConfigureAwait(false);
                }

                failed = true;
                continue;
            }

            var formatted = Printer.Print(file.Root);
            if (formatted == text.Replace("\r\n", "\n", StringComparison.Ordinal))
            {
                continue;
            }

            changed++;
            if (check)
            {
                await output.WriteLineAsync($"{rel}: not formatted").ConfigureAwait(false);
            }
            else
            {
                await File.WriteAllTextAsync(path, formatted).ConfigureAwait(false);
                await output.WriteLineAsync($"{rel}: formatted").ConfigureAwait(false);
            }
        }

        return failed || (check && changed > 0) ? Failed : Ok;
    }

    /// <summary>
    /// Moves the items of a landscape into the layout of <see cref="FileLayout"/>; files left without statements are deleted.
    /// With <c>--check</c> only lists the moves and fails when there are any.
    /// </summary>
    private static async Task<int> SplitAsync(Options o, TextWriter output, TextWriter error)
    {
        var root = Root(o);
        if (!Directory.Exists(root))
        {
            await error.WriteLineAsync($"not found: {root}").ConfigureAwait(false);
            return Usage;
        }

        var files = new List<(string Path, string Text)>();
        foreach (var rel in LandscapeLoader.FindFiles(root).Where(f => f.EndsWith(".atlas", StringComparison.Ordinal)))
        {
            files.Add((rel, (await File.ReadAllTextAsync(Path.Combine(root, rel)).ConfigureAwait(false)).Replace("\r\n", "\n", StringComparison.Ordinal)));
        }

        List<EditOperation> plan;
        try
        {
            plan = FileLayout.Plan(files);
        }
        catch (FormatException e)
        {
            await error.WriteLineAsync(e.Message).ConfigureAwait(false);
            return Failed;
        }

        foreach (var move in plan.OfType<MoveItem>())
        {
            await output.WriteLineAsync($"{move.Item} → {move.File}").ConfigureAwait(false);
        }

        if (plan.Count == 0)
        {
            await output.WriteLineAsync("the landscape is in the layout").ConfigureAwait(false);
            return Ok;
        }

        if (o.Has("--check"))
        {
            return Failed;
        }

        var result = LandscapeEditor.Apply(files, plan);
        if (result.Error is { } refused)
        {
            await error.WriteLineAsync($"nothing changed: {refused.Message}").ConfigureAwait(false);
            return Failed;
        }

        foreach (var file in result.Files)
        {
            var path = Path.Combine(root, file.Path);
            if (string.IsNullOrWhiteSpace(file.Text))
            {
                File.Delete(path);
                await output.WriteLineAsync($"{file.Path}: deleted (empty)").ConfigureAwait(false);
                continue;
            }

            Directory.CreateDirectory(Path.GetDirectoryName(path)!);
            await File.WriteAllTextAsync(path, file.Text).ConfigureAwait(false);
        }

        await output.WriteLineAsync($"{plan.OfType<MoveItem>().Count()} items moved, {result.Files.Count} files written; comments moved with the item after them – check section headers").ConfigureAwait(false);
        return Ok;
    }

    internal static string Gnu(SourceSpan span, Severity severity, string code, string message) =>
        $"{span}: {Diagnostic.Name(severity)}: {message} [{code}]";
}
