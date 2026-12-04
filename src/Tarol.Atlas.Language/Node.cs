namespace Tarol.Atlas.Language;

/// <summary>
/// The landscape as a tree of maps, lists and scalars, shaped like the prototype's YAML (keys are the YAML keys). Both the DSL
/// and the YAML reader produce it; the resolver and the printer only read it (ADR-001).
/// </summary>
public abstract class Node(SourceSpan span)
{
    public SourceSpan Span { get; } = span;

    /// <summary>Comments (without the <c>//</c>) on the lines before the statement that produced this node.</summary>
    public IReadOnlyList<string> Comments { get; set; } = [];

    /// <summary>A comment after the statement on the same line.</summary>
    public string? TrailingComment { get; set; }

    /// <summary>An empty line before the statement in the source (kept by the formatter).</summary>
    public bool BlankBefore { get; set; }
}

/// <summary>Markers in <see cref="Node.Comments"/>.</summary>
public static class Comment
{
    /// <summary>A blank line between comments, or between a comment block and its statement.</summary>
    public const string Blank = "\n";
}

/// <summary>A single value. Every scalar is text; the resolver parses numbers, booleans, ports and CIDRs.</summary>
public sealed class ScalarNode(string value, SourceSpan span, bool quoted = false) : Node(span)
{
    public string Value { get; } = value;

    /// <summary>Written in quotes in the source.</summary>
    public bool Quoted { get; } = quoted;

    public override string ToString() => Value;
}

public sealed class ListNode(IReadOnlyList<Node> items, SourceSpan span) : Node(span)
{
    public IReadOnlyList<Node> Items { get; } = items;
}

public sealed record MapEntry(string Key, SourceSpan KeySpan, Node Value);

public sealed class MapNode(SourceSpan span) : Node(span)
{
    private readonly List<MapEntry> _entries = [];

    public IReadOnlyList<MapEntry> Entries => _entries;

    /// <summary>Comments after the last statement of the block or file.</summary>
    public IReadOnlyList<string> EndComments { get; set; } = [];

    public Node? this[string key] => _entries.FirstOrDefault(e => e.Key == key)?.Value;

    public bool Has(string key) => _entries.Exists(e => e.Key == key);

    public void Set(string key, SourceSpan keySpan, Node value)
    {
        var i = _entries.FindIndex(e => e.Key == key);
        if (i >= 0)
        {
            _entries[i] = new MapEntry(key, keySpan, value);
        }
        else
        {
            _entries.Add(new MapEntry(key, keySpan, value));
        }
    }

    public void Remove(string key) => _entries.RemoveAll(e => e.Key == key);

    /// <summary>The scalar under <paramref name="key"/>, if there is one.</summary>
    public ScalarNode? Text(string key) => this[key] as ScalarNode;

    /// <summary>The text under <paramref name="key"/>, if there is one.</summary>
    public string? Str(string key) => Text(key)?.Value;

    /// <summary>The scalars of a list field (a lone scalar counts as a list of one).</summary>
    public IReadOnlyList<ScalarNode> List(string key) => this[key] switch
    {
        ListNode l => [.. l.Items.OfType<ScalarNode>()],
        ScalarNode s => [s],
        _ => [],
    };

    /// <summary>The texts of a list field.</summary>
    public IReadOnlyList<string> Strs(string key) => [.. List(key).Select(s => s.Value)];

    public MapNode? Obj(string key) => this[key] as MapNode;

    /// <summary>The maps of an item list (a lone map counts as a list of one).</summary>
    public IReadOnlyList<MapNode> Items(string key) => this[key] switch
    {
        ListNode l => [.. l.Items.OfType<MapNode>()],
        MapNode m => [m],
        _ => [],
    };
}
