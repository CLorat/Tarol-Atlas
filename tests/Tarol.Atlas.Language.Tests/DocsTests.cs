using System.Text.RegularExpressions;
using static Tarol.Atlas.Language.Tests.Support;

namespace Tarol.Atlas.Language.Tests;

/// <summary>Every <c>```atlas</c> example in the docs and the skill reads without diagnostics.</summary>
public sealed partial class DocsTests
{
    [GeneratedRegex("```atlas\\n(.*?)```", RegexOptions.Singleline)]
    private static partial Regex AtlasBlock();

    public static TheoryData<string, int> Examples()
    {
        var data = new TheoryData<string, int>();
        var files = Directory.GetFiles(Path.Combine(RepoRoot, "docs"), "*.md", SearchOption.AllDirectories)
            .Concat(Directory.GetFiles(Path.Combine(RepoRoot, "skills"), "*.md", SearchOption.AllDirectories))
            .Append(Path.Combine(RepoRoot, "README.md"));
        foreach (var file in files.Order(StringComparer.Ordinal))
        {
            var count = AtlasBlock().Count(File.ReadAllText(file));
            for (var i = 0; i < count; i++)
            {
                data.Add(Path.GetRelativePath(RepoRoot, file).Replace('\\', '/'), i);
            }
        }

        return data;
    }

    [Theory]
    [MemberData(nameof(Examples))]
    public void Example_Reads_Without_Diagnostics(string file, int index)
    {
        var block = AtlasBlock().Matches(File.ReadAllText(Path.Combine(RepoRoot, file)))[index].Groups[1].Value;
        ParseClean(block, $"{file}#{index}.atlas");
    }
}
