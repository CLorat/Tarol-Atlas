namespace Tarol.Atlas.Language.Tests;

public sealed class LoaderTests
{
    [Fact]
    public void Files_Are_Found_Sorted_Per_Folder_Skipping_Dot_Names()
    {
        var root = Directory.CreateTempSubdirectory("atlas-").FullName;
        try
        {
            foreach (var f in new[] { "b.atlas", "a.yaml", "c.yml", "notes.md", ".hidden.atlas", "net/z.atlas", "net/a.atlas", ".git/x.atlas", "B.atlas" })
            {
                Directory.CreateDirectory(Path.GetDirectoryName(Path.Combine(root, f))!);
                File.WriteAllText(Path.Combine(root, f), "");
            }

            LandscapeLoader.FindFiles(root).ShouldBe(["B.atlas", "a.yaml", "b.atlas", "c.yml", "net/a.atlas", "net/z.atlas"]);
        }
        finally
        {
            Directory.Delete(root, recursive: true);
        }
    }

    [Fact]
    public void Image_Icons_Become_Data_Uris_Relative_To_The_File()
    {
        string? asked = null;
        var result = LandscapeLoader.LoadTexts(
            [("net/fw.atlas", "element fw { icon images/fw.svg; element inner { icon shield } }\nzone z { icon images/fw.svg }")],
            path =>
            {
                asked = path;
                return "<svg/>"u8.ToArray();
            });
        result.Diagnostics.ShouldBeEmpty();
        asked.ShouldBe("net/images/fw.svg");
        var fw = result.Files[0].Root.Items("elements")[0];
        fw.Str("icon").ShouldBe("data:image/svg+xml;base64,PHN2Zy8+");
        fw.Items("children")[0].Str("icon").ShouldBe("shield");
        result.Files[0].Root.Items("zones")[0].Str("icon")!.ShouldStartWith("data:image/svg+xml");
    }

    [Fact]
    public void Folder_Icons_Outside_The_Root_Are_Not_Read()
    {
        var root = Directory.CreateTempSubdirectory("atlas-").FullName;
        try
        {
            File.WriteAllText(Path.Combine(root, "a.atlas"), "element a { icon ../secret.svg }");
            var result = LandscapeLoader.LoadFolder(root);
            result.Diagnostics.ShouldHaveSingleItem().Code.ShouldBe(Codes.MissingIcon);
        }
        finally
        {
            Directory.Delete(root, recursive: true);
        }
    }
}
