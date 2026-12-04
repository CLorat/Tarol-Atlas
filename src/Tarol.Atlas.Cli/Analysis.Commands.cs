namespace Tarol.Atlas.Cli;

public static partial class AtlasCli
{
    private static async Task<int> CheckAsync(Options o, TextWriter output, TextWriter error)
    {
        _ = o;
        _ = output;
        await error.WriteLineAsync("check: not implemented yet").ConfigureAwait(false);
        return Usage;
    }

    private static Task<int> RulesAsync(Options o, TextWriter output, TextWriter error) => CheckAsync(o, output, error);

    private static Task<int> ExportAsync(Options o, TextWriter output, TextWriter error) => CheckAsync(o, output, error);
}
