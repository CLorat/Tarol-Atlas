using System.Text;

namespace Tarol.Atlas.Language.Tests;

internal static class Support
{
    /// <summary>The repository root (the folder with Tarol.Atlas.slnx).</summary>
    public static string RepoRoot { get; } = FindRoot();

    public static string Example => Path.Combine(RepoRoot, "examples", "webshop-fra1");

    public static string PrototypeYaml => Path.Combine(RepoRoot, "tests", "fixtures", "prototype-yaml");

    private static string FindRoot()
    {
        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        while (dir is not null && !File.Exists(Path.Combine(dir.FullName, "Tarol.Atlas.slnx")))
        {
            dir = dir.Parent;
        }

        return dir?.FullName ?? throw new InvalidOperationException("Tarol.Atlas.slnx not found above the test binaries");
    }

    public static (MapNode Root, IReadOnlyList<Diagnostic> Diagnostics) Parse(string text, string path = "t.atlas")
    {
        var bag = new DiagnosticBag();
        var file = LandscapeLoader.Parse(path, text, bag);
        return (file.Root, bag.Items);
    }

    public static MapNode ParseClean(string text, string path = "t.atlas")
    {
        var (root, diagnostics) = Parse(text, path);
        diagnostics.ShouldBeEmpty(string.Join("\n", diagnostics));
        return root;
    }

    public static Diagnostic Single(string text, string path = "t.atlas")
    {
        var (_, diagnostics) = Parse(text, path);
        diagnostics.Count.ShouldBe(1, string.Join("\n", diagnostics));
        return diagnostics[0];
    }

    /// <summary>The tree as text, keys sorted, without positions and comments: equal dumps mean equal models.</summary>
    public static string Dump(Node? node)
    {
        var sb = new StringBuilder();
        Write(node, sb);
        return sb.ToString();

        static void Write(Node? node, StringBuilder sb)
        {
            switch (node)
            {
                case ScalarNode s:
                    sb.Append('"').Append(s.Value.Replace("\"", "\\\"", StringComparison.Ordinal).Replace("\n", "\\n", StringComparison.Ordinal)).Append('"');
                    break;
                case ListNode l:
                    sb.Append('[');
                    for (var i = 0; i < l.Items.Count; i++)
                    {
                        sb.Append(i > 0 ? "," : "");
                        Write(l.Items[i], sb);
                    }

                    sb.Append(']');
                    break;
                case MapNode m:
                    sb.Append('{');
                    var first = true;
                    foreach (var e in m.Entries.OrderBy(e => e.Key, StringComparer.Ordinal))
                    {
                        sb.Append(first ? "" : ",").Append(e.Key).Append(':');
                        Write(e.Value, sb);
                        first = false;
                    }

                    sb.Append('}');
                    break;
                default:
                    sb.Append("null");
                    break;
            }
        }
    }
}
