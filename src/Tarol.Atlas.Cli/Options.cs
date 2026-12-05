namespace Tarol.Atlas.Cli;

/// <summary>Command line options: positional values, <c>--flag</c>, <c>--key value</c> and <c>--key=value</c>.</summary>
internal sealed class Options
{
    private static readonly HashSet<string> WithValue = ["--now", "--format", "--view", "--open", "-o", "--out"];

    private readonly HashSet<string> _flags = [];
    private readonly Dictionary<string, string> _values = [];

    public List<string> Positional { get; } = [];

    public bool Has(string flag) => _flags.Contains(flag);

    public string? Value(string key) => _values.GetValueOrDefault(key);

    /// <summary>Every flag and option given (<c>--strict</c>, <c>--now</c>).</summary>
    public IEnumerable<string> Names => _flags.Concat(_values.Keys);

    public static Options Parse(string[] args)
    {
        var o = new Options();
        for (var i = 0; i < args.Length; i++)
        {
            var a = args[i];
            if (!a.StartsWith('-'))
            {
                o.Positional.Add(a);
                continue;
            }

            var eq = a.IndexOf('=', StringComparison.Ordinal);
            if (eq > 0)
            {
                o._values[a[..eq]] = a[(eq + 1)..];
            }
            else if (WithValue.Contains(a))
            {
                if (i + 1 >= args.Length)
                {
                    throw new ArgumentException($"{a} needs a value");
                }

                o._values[a] = args[++i];
            }
            else
            {
                o._flags.Add(a);
            }
        }

        return o;
    }
}
