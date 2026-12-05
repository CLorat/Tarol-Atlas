using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.Extensions.Options;
using Tarol.Atlas.Server.Api;

namespace Tarol.Atlas.Server.Auth;

/// <summary>
/// Token validation for the configured provider and the role checks of the API. Zitadel and Microsoft Entra ID both issue JWTs
/// with the roles in a claim, so one JwtBearer setup serves both; only the defaults differ (ADR-003 §1).
/// </summary>
public static class AuthSetup
{
    public static void AddAtlasAuth(this WebApplicationBuilder builder)
    {
        ArgumentNullException.ThrowIfNull(builder);
        var section = builder.Configuration.GetSection($"{AtlasOptions.Section}:Auth");
        builder.Services.AddOptions<AuthOptions>().Bind(section);
        var options = section.Get<AuthOptions>() ?? new AuthOptions();
        var authentication = builder.Services.AddAuthentication();
        builder.Services.AddAuthorization();
        if (!options.Enabled)
        {
            return;
        }

        if (options.Provider is not ("zitadel" or "entra"))
        {
            throw new InvalidOperationException($"Atlas:Auth:Provider is none, zitadel or entra, not \"{options.Provider}\"");
        }

        if (string.IsNullOrWhiteSpace(options.Authority))
        {
            throw new InvalidOperationException("Atlas:Auth:Authority is required with a provider");
        }

        builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme);
        builder.Services.AddHttpClient(UserInfo.Client, c => c.Timeout = TimeSpan.FromSeconds(10));
        builder.Services.AddSingleton<UserInfo>();
        authentication.AddJwtBearer(o =>
        {
            o.Authority = options.Authority;
            o.RequireHttpsMetadata = !options.AllowHttp;
            o.MapInboundClaims = false;   // keep "sub", "name", "roles" as issued
            o.TokenValidationParameters.NameClaimType = "name";
            // the issuer must be the configured authority (Zitadel's URL; Entra's v2.0 endpoint of the tenant)
            o.TokenValidationParameters.ValidIssuers = [options.Authority, options.Authority.TrimEnd('/')];
            o.TokenValidationParameters.RoleClaimType = options.Provider == "entra" ? "roles" : "role";
            var audience = Audience(options);
            o.TokenValidationParameters.ValidateAudience = audience is not null;
            o.Audience = audience;
            o.Events = new JwtBearerEvents
            {
                // EventSource and WebSockets cannot send headers: the revision stream and the message hub take the token from
                // the query string
                OnMessageReceived = ctx =>
                {
                    var path = ctx.Request.Path.Value ?? "";
                    if ((path.EndsWith("/events", StringComparison.Ordinal) || path.StartsWith("/tarol/messages", StringComparison.Ordinal))
                        && ctx.Request.Query["access_token"].ToString() is { Length: > 0 } token)
                    {
                        ctx.Token = token;
                    }

                    return Task.CompletedTask;
                },
                OnTokenValidated = ctx => ctx.HttpContext.RequestServices.GetRequiredService<UserInfo>().EnrichAsync(ctx),
            };
        });
    }

    /// <summary>The audience to validate: configured, or (Zitadel) the project id in <see cref="AuthOptions.ProjectFile"/>.</summary>
    internal static string? Audience(AuthOptions options)
    {
        if (!string.IsNullOrWhiteSpace(options.Audience))
        {
            return options.Audience;
        }

        return options.ProjectFile is { } file && File.Exists(file) ? File.ReadAllText(file).Trim() : null;
    }

    /// <summary>
    /// With a provider every <c>/api</c> call needs the viewer (or editor) role; <c>/api/auth</c> (to log in) and the webhook (its
    /// own secret) are open. Without a provider everything is readable.
    /// </summary>
    public static ValueTask<object?> RequireViewer(EndpointFilterInvocationContext context, EndpointFilterDelegate next)
    {
        ArgumentNullException.ThrowIfNull(context);
        ArgumentNullException.ThrowIfNull(next);
        var http = context.HttpContext;
        var path = http.Request.Path.Value ?? "";
        var options = http.RequestServices.GetRequiredService<IOptions<AuthOptions>>().Value;
        if (!options.Enabled || path is "/api/auth" or "/api/webhook" || AtlasPolicies.RolesOf(http.User, options).Count > 0)
        {
            return next(context);
        }

        return ValueTask.FromResult<object?>(http.User.Identity?.IsAuthenticated == true
            ? new Problem(StatusCodes.Status403Forbidden, "Auth.NoRole", $"Your account has neither the {options.Roles.Viewer} nor the {options.Roles.Editor} role.")
            : new Problem(StatusCodes.Status401Unauthorized, "Auth.LoginRequired", "Log in to see the landscape."));
    }

    /// <summary>Editing needs a logged-in user with the editor role, whatever the provider.</summary>
    public static ValueTask<object?> RequireEditor(EndpointFilterInvocationContext context, EndpointFilterDelegate next)
    {
        ArgumentNullException.ThrowIfNull(context);
        ArgumentNullException.ThrowIfNull(next);
        var http = context.HttpContext;
        var options = http.RequestServices.GetRequiredService<IOptions<AuthOptions>>().Value;
        if (AtlasPolicies.Has(http.User, options.Roles.Editor))
        {
            return next(context);
        }

        return ValueTask.FromResult<object?>(http.User.Identity?.IsAuthenticated == true
            ? new Problem(StatusCodes.Status403Forbidden, "Auth.NotEditor", $"Editing needs the {options.Roles.Editor} role.")
            : new Problem(StatusCodes.Status401Unauthorized, "Auth.LoginRequired", "Log in as an editor to change the landscape."));
    }
}
