using Tarol.Atlas.Language.Syntax;
using Tarol.Atlas.Language.Yaml;

namespace Tarol.Atlas.Language;

/// <summary>A landscape file read into the node tree.</summary>
/// <param name="Path">The path relative to the landscape root, with <c>/</c>.</param>
/// <param name="Root">The file's content as a node tree.</param>
public sealed record SourceFile(string Path, MapNode Root);

/// <summary>All files of a landscape and what reading them reported.</summary>
public sealed record LoadResult(IReadOnlyList<SourceFile> Files, IReadOnlyList<Diagnostic> Diagnostics);

/// <summary>Reads <c>*.atlas</c>, <c>*.yaml</c> and <c>*.yml</c> files (ADR-001).</summary>
public static class LandscapeLoader
{
    private static readonly Dictionary<string, string> ImageTypes = new(StringComparer.OrdinalIgnoreCase)
    {
        [".svg"] = "image/svg+xml",
        [".png"] = "image/png",
        [".jpg"] = "image/jpeg",
        [".jpeg"] = "image/jpeg",
        [".gif"] = "image/gif",
        [".webp"] = "image/webp",
    };

    /// <summary>Is this a landscape file (by its extension)?</summary>
    public static bool IsLandscapeFile(string path) =>
        path.EndsWith(".atlas", StringComparison.OrdinalIgnoreCase)
        || path.EndsWith(".yaml", StringComparison.OrdinalIgnoreCase)
        || path.EndsWith(".yml", StringComparison.OrdinalIgnoreCase);

    /// <summary>
    /// The landscape files below <paramref name="root"/>, relative and with <c>/</c>: each folder sorted by name (ordinal),
    /// folders and files mixed as the prototype did; names starting with a dot are skipped.
    /// </summary>
    public static IReadOnlyList<string> FindFiles(string root)
    {
        var result = new List<string>();
        Walk(root, "", result);
        return result;

        static void Walk(string dir, string prefix, List<string> result)
        {
            var names = Directory.EnumerateFileSystemEntries(dir).Select(Path.GetFileName).OfType<string>()
                .Where(n => !n.StartsWith('.')).Order(StringComparer.Ordinal);
            foreach (var name in names)
            {
                var full = Path.Combine(dir, name);
                if (Directory.Exists(full))
                {
                    Walk(full, prefix + name + "/", result);
                }
                else if (IsLandscapeFile(name))
                {
                    result.Add(prefix + name);
                }
            }
        }
    }

    /// <summary>Parses one file, by its extension.</summary>
    public static SourceFile Parse(string path, string text, DiagnosticBag diagnostics)
    {
        ArgumentNullException.ThrowIfNull(path);
        ArgumentNullException.ThrowIfNull(text);
        var root = path.EndsWith(".atlas", StringComparison.OrdinalIgnoreCase)
            ? Binder.Bind(Parser.Parse(text, path, diagnostics), path, diagnostics)
            : YamlReader.Read(text, path, diagnostics);
        return new SourceFile(path, root);
    }

    /// <summary>Parses files given as text (tests, the server's in-memory sources).</summary>
    public static LoadResult LoadTexts(IEnumerable<(string Path, string Text)> files, Func<string, byte[]?>? readAsset = null)
    {
        ArgumentNullException.ThrowIfNull(files);
        var diagnostics = new DiagnosticBag();
        var result = new List<SourceFile>();
        foreach (var (path, text) in files)
        {
            var file = Parse(path, text, diagnostics);
            if (readAsset is not null)
            {
                InlineIcons(file, readAsset, diagnostics);
            }

            result.Add(file);
        }

        return new LoadResult(result, diagnostics.Items);
    }

    /// <summary>Reads every landscape file below <paramref name="root"/>.</summary>
    public static LoadResult LoadFolder(string root)
    {
        var files = FindFiles(root).Select(p => (p, File.ReadAllText(Path.Combine(root, p))));
        var prefix = Path.TrimEndingDirectorySeparator(Path.GetFullPath(root)) + Path.DirectorySeparatorChar;
        return LoadTexts(files, rel =>
        {
            // icons are read from inside the landscape only
            var full = Path.GetFullPath(Path.Combine(root, rel));
            var inside = full.StartsWith(prefix, StringComparison.Ordinal);
            return inside && File.Exists(full) ? File.ReadAllBytes(full) : null;
        });
    }

    /// <summary>
    /// <c>icon images/fortinet.svg</c> (relative to the file) becomes a data URI, so the web app needs no extra files
    /// (as in the prototype); a missing file is <c>missing-icon</c>.
    /// </summary>
    private static void InlineIcons(SourceFile file, Func<string, byte[]?> readAsset, DiagnosticBag diagnostics)
    {
        var dir = file.Path.Contains('/', StringComparison.Ordinal) ? file.Path[..(file.Path.LastIndexOf('/') + 1)] : "";

        void Fix(MapNode node)
        {
            if (node.Text("icon") is not { } icon || icon.Value.StartsWith("data:", StringComparison.Ordinal)
                || icon.Value.StartsWith("http:", StringComparison.Ordinal) || icon.Value.StartsWith("https:", StringComparison.Ordinal))
            {
                return;
            }

            var ext = Path.GetExtension(icon.Value);
            if (!ImageTypes.TryGetValue(ext, out var mime))
            {
                return;
            }

            var bytes = readAsset(dir + icon.Value);
            if (bytes is null)
            {
                diagnostics.Warning(Codes.MissingIcon, $"icon file \"{icon.Value}\" of {node.Str("id")} not found", icon.Span);
                node.Remove("icon");
                return;
            }

            node.Set("icon", icon.Span, new ScalarNode($"data:{mime};base64,{Convert.ToBase64String(bytes)}", icon.Span));
        }

        void Walk(MapNode node, string childKey)
        {
            Fix(node);
            foreach (var child in node.Items(childKey))
            {
                Walk(child, childKey);
            }
        }

        foreach (var e in file.Root.Items("elements"))
        {
            Walk(e, "children");
        }

        foreach (var z in file.Root.Items("zones"))
        {
            Walk(z, "zones");
        }

        foreach (var a in file.Root.Items("aspects"))
        {
            Fix(a);
        }

        void Locations(MapNode node)
        {
            foreach (var level in Schema.LocationLevels)
            {
                foreach (var l in node.Items(level + "s"))
                {
                    Fix(l);
                    Locations(l);
                }
            }
        }

        Locations(file.Root);
    }
}
