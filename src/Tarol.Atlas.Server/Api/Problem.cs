using System.Text.Json;

namespace Tarol.Atlas.Server.Api;

/// <summary>
/// An RFC 9457 problem in the shape Tarol.Changes.AspNetCore writes (<c>type</c>, <c>title</c>, <c>status</c>, <c>code</c>,
/// <c>detail</c>, <c>traceId</c>), so <c>@clorat/tarol-client</c> reads it as a violation with a code.
/// </summary>
public sealed class Problem(int status, string code, string? detail = null) : IResult
{
    public int Status { get; } = status;

    public string Code { get; } = code;

    public string? Detail { get; } = detail;

    public async Task ExecuteAsync(HttpContext httpContext)
    {
        ArgumentNullException.ThrowIfNull(httpContext);
        httpContext.Response.StatusCode = Status;
        httpContext.Response.ContentType = "application/problem+json";
        // relaxed escaping: messages quote names in backticks and arrows; the body is JSON, never embedded in HTML
        var writer = new Utf8JsonWriter(httpContext.Response.BodyWriter, new JsonWriterOptions { Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping });
        await using (writer.ConfigureAwait(false))
        {
            writer.WriteStartObject();
            writer.WriteString("type", $"https://tools.ietf.org/html/rfc9110#section-15.{(Status >= 500 ? 6 : 5)}.{Section(Status)}");
            writer.WriteString("title", Code);
            writer.WriteNumber("status", Status);
            writer.WriteString("code", Code);
            if (Detail is not null)
            {
                writer.WriteString("detail", Detail);
            }

            writer.WriteString("traceId", httpContext.TraceIdentifier);
            writer.WriteEndObject();
        }
    }

    private static int Section(int status) => status switch
    {
        400 => 1,
        401 => 2,
        403 => 4,
        404 => 5,
        409 => 10,
        413 => 14,
        503 => 4,
        _ => 1,
    };

    public static Problem NotLoaded(LandscapeStore store) =>
        new(StatusCodes.Status503ServiceUnavailable, "Landscape.NotLoaded",
            store.Source is null ? "No landscape source is configured – set Atlas:Source:Path or Atlas:Source:Repository, or load the example."
                : store.LoadError ?? "The landscape is being loaded.");
}
