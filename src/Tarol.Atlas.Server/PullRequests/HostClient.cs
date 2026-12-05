using System.Net;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace Tarol.Atlas.Server.PullRequests;

/// <summary>JSON over HTTP for the hosts: a failed call becomes a <see cref="PullRequestHostException"/> with the host's message.</summary>
internal abstract class HostClient(HttpClient http, string name)
{
    protected abstract void Authorize(HttpRequestMessage request);

    /// <summary>Sends a request; returns the status and the parsed body (null when empty). Statuses in <paramref name="accept"/> are not failures.</summary>
    protected async Task<(HttpStatusCode Status, JsonNode? Body)> SendAsync(HttpMethod method, Uri url, JsonNode? body, CancellationToken ct,
        params HttpStatusCode[] accept)
    {
        using var request = new HttpRequestMessage(method, url);
        Authorize(request);
        if (body is not null)
        {
            request.Content = new StringContent(body.ToJsonString(), Encoding.UTF8, "application/json");
        }

        HttpResponseMessage response;
        try
        {
            response = await http.SendAsync(request, ct).ConfigureAwait(false);
        }
        catch (HttpRequestException e)
        {
            throw new PullRequestHostException($"{name} cannot be reached: {e.Message}");
        }

        using (response)
        {
            var text = await response.Content.ReadAsStringAsync(ct).ConfigureAwait(false);
            JsonNode? json = null;
            try
            {
                json = text.Length == 0 ? null : JsonNode.Parse(text);
            }
            catch (JsonException)
            {
            }

            if (!response.IsSuccessStatusCode && !accept.Contains(response.StatusCode))
            {
                var message = json?["message"]?.GetValue<string>() ?? (text.Length > 300 ? text[..300] : text);
                throw new PullRequestHostException($"{name} answered {(int)response.StatusCode} {response.ReasonPhrase}: {message}");
            }

            return (response.StatusCode, json);
        }
    }

    protected static string Text(JsonNode? node, string property) =>
        node?[property]?.GetValue<string>() ?? throw new PullRequestHostException($"the answer has no {property}");
}
