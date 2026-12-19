using System.Net;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json.Nodes;

namespace Atlas.Hosting.Glpi;

/// <summary>Where GLPI is and how Atlas signs in (D-44, D-45): the OAuth client and the API user that provision.php set up.</summary>
/// <param name="Url">GLPI's root, e.g. <c>http://glpi/</c> inside the test site's stack.</param>
/// <param name="ClientId">The OAuth client's id (<c>ATLAS_API_CLIENT_ID</c>).</param>
/// <param name="ClientSecret">The OAuth client's secret, also the older API's app token (<c>ATLAS_API_CLIENT_SECRET</c>).</param>
/// <param name="User">The API user, <c>atlas-sync</c>.</param>
/// <param name="Password">The API user's password (<c>ATLAS_API_PASSWORD</c>).</param>
public sealed record GlpiOptions(Uri Url, string ClientId, string ClientSecret, string User, string Password);

/// <summary>GLPI refused a call or answered what the client does not understand. Carries the status and GLPI's answer, never a secret.</summary>
public sealed class GlpiException(HttpStatusCode? status, string message) : Exception(message)
{
    /// <summary>GLPI's HTTP status, or none when the answer could not be read.</summary>
    public HttpStatusCode? Status { get; } = status;
}

/// <summary>
/// Talks to GLPI 12 the way D-45 decides: the newer API (<c>/api.php/v3.0</c>, OAuth 2 password grant) for everything it
/// has a route for, its read-only GraphQL (<c>/api.php/GraphQL</c>, same token) to read what it lacks a route for, and the
/// older API (<c>/apirest.php</c>, a session for the same user and the OAuth secret as app token) only to write what the
/// newer one can't: a contract's supplier, an operating system entry, items into an appliance, and the Atlas id in the
/// Fields plugin (D-46). The token is kept until a minute before it runs out (by <paramref name="time"/>), the session until
/// <see cref="DisposeAsync"/> ends it.
/// </summary>
public sealed class GlpiClient(HttpClient http, GlpiOptions options, TimeProvider time) : IAsyncDisposable
{
    /// <summary>A client on the system clock.</summary>
    public GlpiClient(HttpClient http, GlpiOptions options) : this(http, options, TimeProvider.System)
    {
    }

    /// <summary>The Fields plugin's field for the Atlas id (provision.php: the block "Atlas", the field "Atlas id").</summary>
    public const string AtlasIdField = "atlasidfield";

    private const string AtlasIdSearchOption = "Atlas - Atlas id";
    private readonly SemaphoreSlim signIn = new(1, 1);
    private readonly Dictionary<string, string> atlasIdOptions = new(StringComparer.Ordinal);
    private string? token;
    private DateTimeOffset tokenUntil;
    private string? session;

    // ---- the newer API -------------------------------------------------------------------------------------------------

    /// <summary>Creates an item (<c>POST /api.php/v3.0/{path}</c>) and gives its GLPI id.</summary>
    public async Task<long> Create(string path, JsonObject body, CancellationToken cancellationToken)
    {
        var answer = await Send(HttpMethod.Post, Newer(path), body, cancellationToken);
        return Id(answer, path);
    }

    /// <summary>Reads one item (<c>GET /api.php/v3.0/{path}</c>).</summary>
    public async Task<JsonObject> Get(string path, CancellationToken cancellationToken) =>
        await Send(HttpMethod.Get, Newer(path), null, cancellationToken) as JsonObject
            ?? throw new GlpiException(null, $"GET {path}: not an object");

    /// <summary>Changes an item (<c>PATCH /api.php/v3.0/{path}</c>).</summary>
    public async Task Update(string path, JsonObject body, CancellationToken cancellationToken) =>
        await Send(HttpMethod.Patch, Newer(path), body, cancellationToken);

    /// <summary>Lists the items of <paramref name="path"/> (<c>GET /api.php/v3.0/{path}</c>), e.g. a software's versions.</summary>
    public async Task<JsonArray> List(string path, CancellationToken cancellationToken) =>
        await Send(HttpMethod.Get, Newer(path), null, cancellationToken) as JsonArray
            ?? throw new GlpiException(null, $"GET {path}: not a list");

    /// <summary>Lists the items of <paramref name="path"/> that match an RSQL filter, e.g. <c>code==atlas:…</c>.</summary>
    public async Task<JsonArray> Search(string path, string filter, CancellationToken cancellationToken) =>
        await Send(HttpMethod.Get, Newer($"{path}?filter={Uri.EscapeDataString(filter)}"), null, cancellationToken) as JsonArray
            ?? throw new GlpiException(null, $"GET {path}: not a list");

    /// <summary>
    /// How many items of <paramref name="path"/> match an RSQL filter: GLPI's <c>Content-Range: 0-0/&lt;total&gt;</c> of a one-item
    /// page, so nothing but the count crosses the wire.
    /// </summary>
    public async Task<int> Count(string path, string filter, CancellationToken cancellationToken)
    {
        var uri = Newer($"{path}?filter={Uri.EscapeDataString(filter)}&limit=1");
        using var request = new HttpRequestMessage(HttpMethod.Get, uri);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", await Token(cancellationToken));
        using var response = await http.SendAsync(request, cancellationToken);
        await Read(response, $"GET {uri.PathAndQuery}", cancellationToken);
        var range = response.Content.Headers.TryGetValues("Content-Range", out var content) ? content.FirstOrDefault()
            : response.Headers.TryGetValues("Content-Range", out var header) ? header.FirstOrDefault() : null;
        return range?.Split('/') is [_, var total] && int.TryParse(total, System.Globalization.CultureInfo.InvariantCulture, out var count)
            ? count
            : throw new GlpiException(null, $"GET {path}: no total in Content-Range '{range}'");
    }

    /// <summary>Runs a GraphQL query (read-only) and gives its <c>data</c>.</summary>
    public async Task<JsonObject> Query(string graphQl, CancellationToken cancellationToken)
    {
        var answer = await Send(HttpMethod.Post, new Uri(options.Url, "api.php/GraphQL"), new JsonObject { ["query"] = graphQl }, cancellationToken);
        if (answer?["errors"] is JsonArray errors)
            throw new GlpiException(HttpStatusCode.OK, "GraphQL: " + errors.ToJsonString());
        return answer?["data"] as JsonObject ?? throw new GlpiException(null, "GraphQL: no data");
    }

    // ---- the older API (D-45: only what the newer one can't) -------------------------------------------------------------

    /// <summary>Adds an item through the older API (<c>POST /apirest.php/{itemtype}</c>) and gives its GLPI id.</summary>
    public async Task<long> AddItem(string itemtype, JsonObject input, CancellationToken cancellationToken)
    {
        var answer = await SendOlder(HttpMethod.Post, itemtype, new JsonObject { ["input"] = input }, cancellationToken);
        return Id(answer, itemtype);
    }

    /// <summary>Changes an item through the older API (<c>PUT /apirest.php/{itemtype}/{id}</c>).</summary>
    public async Task UpdateItem(string itemtype, long id, JsonObject input, CancellationToken cancellationToken)
    {
        var answer = await SendOlder(HttpMethod.Put, $"{itemtype}/{id}", new JsonObject { ["input"] = input }, cancellationToken);
        if (answer is not JsonArray results || results.Count == 0 || results[0]?[id.ToString(System.Globalization.CultureInfo.InvariantCulture)]?.GetValue<bool>() != true)
            throw new GlpiException(HttpStatusCode.OK, $"PUT {itemtype}/{id}: not changed: {answer?.ToJsonString()}");
    }

    /// <summary>
    /// Deletes an item through the older API (<c>DELETE /apirest.php/{itemtype}/{id}</c>): only an impact relation the sync wrote
    /// itself (D-77).
    /// </summary>
    public async Task DeleteItem(string itemtype, long id, CancellationToken cancellationToken)
    {
        var answer = await SendOlder(HttpMethod.Delete, $"{itemtype}/{id}", null, cancellationToken);
        if (answer is not JsonArray results || results.Count == 0 || results[0]?[id.ToString(System.Globalization.CultureInfo.InvariantCulture)]?.GetValue<bool>() != true)
            throw new GlpiException(HttpStatusCode.OK, $"DELETE {itemtype}/{id}: not deleted: {answer?.ToJsonString()}");
    }

    /// <summary>Reads an item through the older API (<c>GET /apirest.php/{itemtype}/{id}</c>).</summary>
    public async Task<JsonObject> GetItem(string itemtype, long id, CancellationToken cancellationToken) =>
        await SendOlder(HttpMethod.Get, $"{itemtype}/{id}", null, cancellationToken) as JsonObject
            ?? throw new GlpiException(null, $"GET {itemtype}/{id}: not an object");

    /// <summary>Reads a list through the older API, e.g. a contract's suppliers (<c>GET /apirest.php/Contract/{id}/Contract_Supplier</c>).</summary>
    public async Task<JsonArray> ListItems(string path, CancellationToken cancellationToken) =>
        await SendOlder(HttpMethod.Get, path, null, cancellationToken) as JsonArray ?? [];

    /// <summary>The GLPI ids of the items of <paramref name="itemtype"/> whose Atlas id (Fields plugin) is <paramref name="atlasId"/>.</summary>
    public async Task<IReadOnlyList<long>> FindByAtlasId(string itemtype, string atlasId, CancellationToken cancellationToken)
    {
        var option = await AtlasIdOption(itemtype, cancellationToken);
        // withindexes keys the rows by the item's id: the search option 2 is the id on most item types, not on an Appliance
        var query = $"search/{itemtype}?criteria[0][field]={option}&criteria[0][searchtype]=contains"
            + $"&criteria[0][value]={Uri.EscapeDataString("^" + atlasId + "$")}&forcedisplay[0]={option}&withindexes=true";
        var answer = await SendOlder(HttpMethod.Get, query, null, cancellationToken);
        if (answer?["data"] is not JsonObject rows)
            return [];
        return [.. rows.Select(row => long.TryParse(row.Key, System.Globalization.CultureInfo.InvariantCulture, out var id) ? id : 0).Where(id => id > 0)];
    }

    /// <summary>
    /// Every item of <paramref name="itemtype"/> whose Atlas id (Fields plugin) starts with <c>atlas:</c>, with that id (the
    /// GLPI clean-up, D-94). GLPI's search leaves out what is in its trash; it pages the rows, so they are read 500 at a time.
    /// </summary>
    public async Task<IReadOnlyList<(long Id, string AtlasId)>> ListAtlasIds(string itemtype, CancellationToken cancellationToken)
    {
        var option = await AtlasIdOption(itemtype, cancellationToken);
        var found = new List<(long, string)>();
        for (var start = 0; ; start += SearchPage)
        {
            var query = $"search/{itemtype}?criteria[0][field]={option}&criteria[0][searchtype]=contains"
                + $"&criteria[0][value]={Uri.EscapeDataString("^atlas:")}&forcedisplay[0]={option}&withindexes=true"
                + $"&range={start}-{start + SearchPage - 1}";
            var answer = await SendOlder(HttpMethod.Get, query, null, cancellationToken);
            if (answer?["data"] is JsonObject rows)
                foreach (var (key, row) in rows)
                    if (long.TryParse(key, System.Globalization.CultureInfo.InvariantCulture, out var id)
                        && row?[option] is JsonValue value && value.TryGetValue(out string? atlasId) && !string.IsNullOrEmpty(atlasId))
                        found.Add((id, atlasId));
            var total = answer?["totalcount"] is JsonValue count && count.TryGetValue(out int t) ? t : 0;
            if (start + SearchPage >= total)
                return found;
        }
    }

    private const int SearchPage = 500;

    /// <summary>
    /// Moves an item to GLPI's trash, only for the GLPI clean-up (D-94): its <c>is_deleted</c> set through the older API
    /// (<c>PUT /apirest.php/{itemtype}/{id}</c>), which is all GLPI's trash is, and GLPI's <em>Restore</em> undoes. Never a
    /// <c>DELETE</c>: GLPI 12.0.3 purges on a delete whatever has no trash, and also an item of a type with <c>is_dynamic</c> that
    /// isn't dynamic unless its class says otherwise (a PDU is purged, a Computer trashed; <c>CommonDBTM::delete</c>). An item
    /// without <c>is_deleted</c> (a Location, a Group) is refused; afterwards the item must be there, in the trash.
    /// </summary>
    public async Task TrashItem(string itemtype, long id, CancellationToken cancellationToken)
    {
        if (!HasTrash(await GetItem(itemtype, id, cancellationToken)))
            throw new GlpiException(null, $"{itemtype} {id} has no trash in GLPI; it is left as it is");
        await UpdateItem(itemtype, id, new JsonObject { ["is_deleted"] = 1 }, cancellationToken);
        if (!InTrash(await GetItem(itemtype, id, cancellationToken)))
            throw new GlpiException(HttpStatusCode.OK, $"PUT {itemtype}/{id}: not in the trash afterwards");
    }

    /// <summary>Whether an item read through the older API has a trash (GLPI's <c>is_deleted</c>).</summary>
    public static bool HasTrash(JsonObject item) => item.ContainsKey("is_deleted");

    /// <summary>Whether an item read through the older API is in GLPI's trash.</summary>
    public static bool InTrash(JsonObject item) => item["is_deleted"] is JsonValue flag
        && (flag.TryGetValue(out long number) ? number == 1 : flag.TryGetValue(out bool deleted) && deleted);

    public async ValueTask DisposeAsync()
    {
        if (session is not null)
        {
            using var request = new HttpRequestMessage(HttpMethod.Get, Older("killSession"));
            request.Headers.Add("Session-Token", session);
            request.Headers.Add("App-Token", options.ClientSecret);
            using var _ = await http.SendAsync(request);
            session = null;
        }
        signIn.Dispose();
    }

    // ---- sign-in and transport -------------------------------------------------------------------------------------------

    private async Task<string> Token(CancellationToken cancellationToken)
    {
        await signIn.WaitAsync(cancellationToken);
        try
        {
            if (token is not null && time.GetUtcNow() < tokenUntil)
                return token;
            using var form = new FormUrlEncodedContent(new Dictionary<string, string>
            {
                ["grant_type"] = "password",
                ["client_id"] = options.ClientId,
                ["client_secret"] = options.ClientSecret,
                ["username"] = options.User,
                ["password"] = options.Password,
                ["scope"] = "api graphql",
            });
            using var response = await http.PostAsync(new Uri(options.Url, "api.php/token"), form, cancellationToken);
            var answer = await Read(response, "token", cancellationToken);
            token = answer?["access_token"]?.GetValue<string>() ?? throw new GlpiException(response.StatusCode, "token: no access_token");
            var seconds = answer["expires_in"]?.GetValue<int>() ?? 300;
            tokenUntil = time.GetUtcNow().AddSeconds(Math.Max(seconds - 60, 30));
            return token;
        }
        finally
        {
            signIn.Release();
        }
    }

    private async Task<string> Session(CancellationToken cancellationToken)
    {
        await signIn.WaitAsync(cancellationToken);
        try
        {
            if (session is not null)
                return session;
            using var request = new HttpRequestMessage(HttpMethod.Get, Older("initSession"));
            request.Headers.Authorization = new AuthenticationHeaderValue(
                "Basic", Convert.ToBase64String(Encoding.UTF8.GetBytes($"{options.User}:{options.Password}")));
            request.Headers.Add("App-Token", options.ClientSecret);
            using var response = await http.SendAsync(request, cancellationToken);
            var answer = await Read(response, "initSession", cancellationToken);
            session = answer?["session_token"]?.GetValue<string>() ?? throw new GlpiException(response.StatusCode, "initSession: no session_token");
            return session;
        }
        finally
        {
            signIn.Release();
        }
    }

    private async Task<JsonNode?> Send(HttpMethod method, Uri uri, JsonObject? body, CancellationToken cancellationToken)
    {
        using var request = new HttpRequestMessage(method, uri);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", await Token(cancellationToken));
        if (body is not null)
            request.Content = Json(body);
        using var response = await http.SendAsync(request, cancellationToken);
        return await Read(response, $"{method} {uri.PathAndQuery}", cancellationToken);
    }

    private async Task<JsonNode?> SendOlder(HttpMethod method, string path, JsonObject? body, CancellationToken cancellationToken)
    {
        using var request = new HttpRequestMessage(method, Older(path));
        request.Headers.Add("Session-Token", await Session(cancellationToken));
        request.Headers.Add("App-Token", options.ClientSecret);
        if (body is not null)
            request.Content = Json(body);
        using var response = await http.SendAsync(request, cancellationToken);
        return await Read(response, $"{method} apirest.php/{path.Split('?')[0]}", cancellationToken);
    }

    private async Task<string> AtlasIdOption(string itemtype, CancellationToken cancellationToken)
    {
        if (atlasIdOptions.TryGetValue(itemtype, out var known))
            return known;
        var list = await SendOlder(HttpMethod.Get, $"listSearchOptions/{itemtype}", null, cancellationToken) as JsonObject
            ?? throw new GlpiException(null, $"listSearchOptions/{itemtype}: not an object");
        var found = list.FirstOrDefault(o => o.Value is JsonObject option && option["name"]?.GetValue<string>() == AtlasIdSearchOption).Key
            ?? throw new GlpiException(null, $"{itemtype} has no field \"{AtlasIdSearchOption}\" (Fields plugin, provision.php)");
        atlasIdOptions[itemtype] = found;
        return found;
    }

    private static async Task<JsonNode?> Read(HttpResponseMessage response, string what, CancellationToken cancellationToken)
    {
        var text = await response.Content.ReadAsStringAsync(cancellationToken);
        if (!response.IsSuccessStatusCode)
            throw new GlpiException(response.StatusCode, $"{what}: {(int)response.StatusCode} {Shorten(text)}");
        try
        {
            return text.Length == 0 ? null : JsonNode.Parse(text);
        }
        catch (System.Text.Json.JsonException)
        {
            throw new GlpiException(response.StatusCode, $"{what}: not JSON: {Shorten(text)}");
        }
    }

    // GLPI's GraphQL reads the body as JSON only for exactly "application/json" (12.0.3, src/Glpi/Api/HL/GraphQL.php);
    // with "; charset=utf-8", which .NET adds by default, it takes the whole body as the query
    private static StringContent Json(JsonObject body)
    {
        var content = new StringContent(body.ToJsonString(), Encoding.UTF8);
        content.Headers.ContentType = new MediaTypeHeaderValue("application/json");
        return content;
    }

    private static long Id(JsonNode? answer, string what) =>
        answer?["id"]?.GetValue<long>() ?? throw new GlpiException(null, $"{what}: no id in {answer?.ToJsonString()}");

    private static string Shorten(string text) => text.Length <= 300 ? text : text[..300] + "…";

    private Uri Newer(string path) => new(options.Url, "api.php/v3.0/" + path);

    // a custom asset's item type is a class name (Glpi\CustomAsset\ProcessAsset): its backslashes go escaped, or .NET makes them slashes
    private Uri Older(string path) => new(options.Url, "apirest.php/" + path.Replace("\\", "%5C", StringComparison.Ordinal));
}
