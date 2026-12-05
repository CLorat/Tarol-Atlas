namespace Tarol.Atlas.Language;

/// <summary>What a property holds.</summary>
public enum FieldKind
{
    /// <summary>One value: <c>trust low</c>.</summary>
    Text,

    /// <summary>Values separated by commas, or the statement repeated: <c>cidrs 10.0.0.0/16, 10.1.0.0/16</c>.</summary>
    List,

    /// <summary>A boolean: the statement alone is true, <c>no</c> / <c>false</c> is false; absent is unknown.</summary>
    Flag,

    /// <summary>One nested object: <c>layout { after db }</c>.</summary>
    Nested,

    /// <summary>A list of objects, one statement each: <c>zone dmz { … }</c>, <c>-&gt; db:pg { … }</c>.</summary>
    Items,

    /// <summary>Free keys and values, nestable: <c>meta { rack C10 }</c>. Keys are taken as written.</summary>
    Free,

    /// <summary>A map of lists keyed by the first value: <c>baseline high mfa, no-local-admin</c>.</summary>
    KeyedList,
}

/// <summary>A property of a construct.</summary>
/// <param name="Key">The key in the node tree and in YAML (the prototype's key).</param>
/// <param name="Dsl">The statement name in the DSL.</param>
/// <param name="Kind">What the property holds.</param>
/// <param name="Type">The construct of an object or item property.</param>
public sealed record Field(string Key, string Dsl, FieldKind Kind, TypeDef? Type = null);

/// <summary>A construct of the language (zone, element, rule …).</summary>
public sealed class TypeDef(string name)
{
    public string Name { get; } = name;

    /// <summary>Keys filled from the values after the statement name, in order (<c>zone dmz "DMZ"</c> → id, name).</summary>
    public IReadOnlyList<string> Header { get; private set; } = [];

    /// <summary>Printed on one line when it fits (rules, interfaces …).</summary>
    public bool Compact { get; private set; }

    public IReadOnlyList<Field> Fields { get; private set; } = [];

    private readonly Dictionary<string, Field> _byDsl = new(StringComparer.Ordinal);
    private readonly Dictionary<string, Field> _byKey = new(StringComparer.Ordinal);

    public Field? ByDsl(string name) => _byDsl.GetValueOrDefault(name);

    public Field? ByKey(string key) => _byKey.GetValueOrDefault(key);

    public bool HasKey(string key) => _byKey.ContainsKey(key);

    internal TypeDef Define(string[] header, bool compact, params Field[] fields)
    {
        Header = header;
        Compact = compact;
        Fields = fields;
        foreach (var f in fields)
        {
            _byDsl[f.Dsl] = f;
            _byKey[f.Key] = f;
        }

        return this;
    }

    public override string ToString() => Name;
}

/// <summary>The constructs of the Atlas language and their properties (docs/language/reference.md).</summary>
public static class Schema
{
    public static TypeDef File { get; } = new("file");
    public static TypeDef Diagram { get; } = new("diagram");
    public static TypeDef Zone { get; } = new("zone");
    public static TypeDef Layout { get; } = new("layout");
    public static TypeDef Element { get; } = new("element");
    public static TypeDef Interface { get; } = new("interface");
    public static TypeDef Connection { get; } = new("connection");
    public static TypeDef InlineConnection { get; } = new("connection");
    public static TypeDef Cia { get; } = new("cia");
    public static TypeDef Rule { get; } = new("rule");
    public static TypeDef Policy { get; } = new("policy");
    public static TypeDef Deny { get; } = new("deny");
    public static TypeDef RequireEncryption { get; } = new("require-encryption");
    public static TypeDef Aspect { get; } = new("aspect");
    public static TypeDef Selector { get; } = new("selector");
    public static TypeDef System { get; } = new("system");
    public static TypeDef Process { get; } = new("process");
    public static TypeDef Risk { get; } = new("risk");
    public static TypeDef Covers { get; } = new("covers");
    public static TypeDef Role { get; } = new("role");
    public static TypeDef Access { get; } = new("access");
    public static TypeDef Profile { get; } = new("profile");
    public static TypeDef Vpn { get; } = new("vpn");
    public static TypeDef Pool { get; } = new("pool");
    public static TypeDef Site { get; } = new("site");
    public static TypeDef Vendor { get; } = new("vendor");
    public static TypeDef Contract { get; } = new("contract");
    public static TypeDef Location { get; } = new("location");

    /// <summary>
    /// The levels of a physical location, highest first. Each is a statement (<c>site</c>, <c>building</c> …) declaring a
    /// <see cref="Location"/>, kept under the key <c>&lt;level&gt;s</c>; a location contains only lower levels.
    /// </summary>
    public static IReadOnlyList<string> LocationLevels { get; } = ["site", "building", "floor", "room", "rack"];

    /// <summary>The DSL name of the property (kebab-case of the YAML key).</summary>
    public static string Kebab(string key)
    {
        var sb = new global::System.Text.StringBuilder(key.Length + 4);
        foreach (var c in key)
        {
            if (char.IsUpper(c))
            {
                sb.Append('-').Append(char.ToLowerInvariant(c));
            }
            else
            {
                sb.Append(c);
            }
        }

        return sb.ToString();
    }

    private static Field T(string key, string? dsl = null) => new(key, dsl ?? Kebab(key), FieldKind.Text);

    private static Field L(string key, string? dsl = null) => new(key, dsl ?? Kebab(key), FieldKind.List);

    private static Field B(string key) => new(key, Kebab(key), FieldKind.Flag);

    private static Field O(string key, TypeDef type, string? dsl = null) => new(key, dsl ?? Kebab(key), FieldKind.Nested, type);

    private static Field I(string key, string dsl, TypeDef type) => new(key, dsl, FieldKind.Items, type);

    private static Field F(string key) => new(key, Kebab(key), FieldKind.Free);

    static Schema()
    {
        Field[] connectionProps =
        [
            T("id"), T("type"), T("protocol"), L("port"), T("app"), B("encrypted"), T("auth"), T("access"), T("description"),
            L("data"), F("meta"),
        ];

        Diagram.Define([], true, T("direction"), T("spacing"), T("detail"));
        Layout.Define([], true, L("after"), L("before"), T("column"), B("collapsed"), B("hidden"));
        Cia.Define([], true, T("c"), T("i"), T("a"));

        Zone.Define(["id", "name"], true,
            T("id"), T("name"), T("icon"), T("trust"), T("vlan"), L("cidrs"), T("parent"), B("microsegmented"),
            T("description"), O("layout", Layout), F("meta"), I("zones", "zone", Zone));

        Interface.Define(["id", "name"], true,
            T("id"), T("name"), T("protocol"), L("port"), T("app"), T("exposure"), T("endpoint"), T("description"), F("meta"));

        InlineConnection.Define(["to"], true, [T("to"), T("from"), .. connectionProps]);
        Connection.Define(["from", "to"], true, [T("from"), T("to"), .. connectionProps]);

        Element.Define(["id", "name"], false,
            T("id"), T("name"), T("kind"), T("icon"), T("zone"), T("location"), T("parent", "runs-on"), T("tech"), T("owner"),
            T("description"), T("vendor"), L("supportBy"), L("ip"), L("tags"), L("systems"), L("aspects"), T("redundancy"), O("cia", Cia), T("ciaReason"),
            T("hostname"), L("inventory"), L("monitor"), O("layout", Layout), F("links"), F("meta"),
            I("interfaces", "interface", Interface), I("connections", "->", InlineConnection), I("children", "element", Element));

        Rule.Define(["id"], true,
            T("id"), T("action"), L("from"), L("to"), T("protocol"), L("ports"), T("device"), T("ticket"), T("comment"), F("meta"));

        Deny.Define([], true, L("from"), L("to"), L("ports"));
        RequireEncryption.Define([], true, L("from"), L("to"));
        Policy.Define(["id"], false,
            T("id"), T("description"), T("severity"), O("deny", Deny), O("requireEncryption", RequireEncryption));

        Selector.Define([], true, L("ids"), L("kinds"), L("zones"), L("tags"), L("systems"), L("runsOn"), L("exclude"));
        Aspect.Define(["id", "name"], false,
            T("id"), T("name"), T("description"), T("icon"), T("color"), T("target"), T("direction"), T("type"),
            B("encrypted"), T("auth"), T("severity"), O("interface", Interface), O("members", Selector), O("expect", Selector));

        System.Define(["id", "name"], false,
            T("id"), T("name"), T("description"), T("owner"), T("criticality"), T("hosting"), T("vendor"), L("supportBy"),
            T("zone"), T("tech"), T("icon"), T("color"), O("cia", Cia), T("ciaReason"), O("layout", Layout), F("links"),
            F("meta"), I("interfaces", "interface", Interface));

        Contract.Define([], true, T("id"), T("ends"), T("notice"), T("sla"));
        Vendor.Define(["id", "name"], false,
            T("id"), T("name"), L("roles"), T("description"), T("owner"), T("contact"), T("support"), T("url"),
            O("contract", Contract), B("dpa"), L("certifications"), F("links"), F("meta"));

        Field[] levels = [.. LocationLevels.Select(l => I(l + "s", l, Location))];
        Location.Define(["id", "name"], false,
            [T("id"), T("name"), T("parent"), T("address"), T("description"), T("icon"), F("links"), F("meta"), .. levels.Skip(1)]);

        Process.Define(["id", "name"], false,
            T("id"), T("name"), T("description"), T("owner"), T("hours"), O("cia", Cia), T("rto"), T("rpo"), L("systems"),
            F("links"), F("meta"));

        Covers.Define([], true, L("code"), L("refs"), T("from"), T("to"), T("message"));
        Risk.Define(["id", "title"], false,
            T("id"), T("title"), T("description"), T("owner"), T("status"), T("level"), I("covers", "covers", Covers),
            L("systems"), L("elements"), T("acceptedBy"), T("acceptedOn"), T("until"), T("reason"), T("treatment"),
            T("change"), F("meta"));

        Access.Define(["to"], true, [T("to"), .. connectionProps]);
        Role.Define(["id", "name"], false,
            T("id"), T("name"), T("description"), T("group"), B("privileged"), L("profiles"), L("software"),
            I("access", "access", Access), F("meta"));

        Profile.Define(["id", "name"], false,
            T("id"), T("name"), T("kind"), T("description"), T("zone"), L("ip"), T("count"), B("shared"), L("roles"),
            T("managedBy"), L("controls"), T("owner"), F("inventory"), F("links"), F("meta"));

        Pool.Define(["profile"], true, T("profile"), T("cidr"), T("zone"));
        Site.Define(["gateway"], true, T("gateway"), L("zones"), L("networks"));
        Vpn.Define(["id", "name"], false,
            T("id"), T("name"), T("type"), T("description"), T("gateway"), T("ike"), T("proposal"), L("auth"), T("trust"),
            I("pools", "pool", Pool), I("sites", "site", Site), F("meta"));

        File.Define([], false,
            [T("title"), O("diagram", Diagram), new Field("baselines", "baseline", FieldKind.KeyedList), F("integrations"),
            I("zones", "zone", Zone), I("systems", "system", System), I("processes", "process", Process),
            I("elements", "element", Element), I("connections", "->", Connection), I("firewall", "rule", Rule),
            I("policies", "policy", Policy), I("aspects", "aspect", Aspect), I("profiles", "profile", Profile),
            I("roles", "role", Role), I("vpns", "vpn", Vpn), I("risks", "risk", Risk), I("vendors", "vendor", Vendor),
            .. levels]);
    }

    /// <summary>The closest of <paramref name="candidates"/> to a misspelt <paramref name="word"/>, if any is close.</summary>
    public static string? Suggest(string word, IEnumerable<string> candidates)
    {
        string? best = null;
        var bestDistance = int.MaxValue;
        foreach (var c in candidates)
        {
            var d = Distance(word, c);
            if (d < bestDistance)
            {
                bestDistance = d;
                best = c;
            }
        }

        return bestDistance <= Math.Max(1, word.Length / 3) ? best : null;
    }

    /// <summary>Edit distance where swapping two neighbouring letters counts as one edit (optimal string alignment).</summary>
    private static int Distance(string a, string b)
    {
        var d = new int[a.Length + 1, b.Length + 1];
        for (var i = 0; i <= a.Length; i++)
        {
            d[i, 0] = i;
        }

        for (var j = 0; j <= b.Length; j++)
        {
            d[0, j] = j;
        }

        for (var i = 1; i <= a.Length; i++)
        {
            for (var j = 1; j <= b.Length; j++)
            {
                var cost = a[i - 1] == b[j - 1] ? 0 : 1;
                d[i, j] = Math.Min(Math.Min(d[i - 1, j] + 1, d[i, j - 1] + 1), d[i - 1, j - 1] + cost);
                if (i > 1 && j > 1 && a[i - 1] == b[j - 2] && a[i - 2] == b[j - 1])
                {
                    d[i, j] = Math.Min(d[i, j], d[i - 2, j - 2] + 1);
                }
            }
        }

        return d[a.Length, b.Length];
    }
}
