using System.Net;
using Microsoft.AspNetCore.HttpOverrides;
using Tarol.Atlas.Analysis;
using Tarol.Atlas.Server.Api;
using Tarol.Atlas.Server.Auth;
using Tarol.Messaging.SignalR;

namespace Tarol.Atlas.Server;

/// <summary>Builds the Atlas web application: the API, the static web app and the landscape monitor.</summary>
public static class AtlasServer
{
    public static WebApplication Build(string[] args, Action<WebApplicationBuilder>? configure = null)
    {
        // the web app (wwwroot) and the example live next to the binary, wherever the service manager starts it
        var contentRoot = args.Any(a => a.StartsWith("--contentRoot", StringComparison.OrdinalIgnoreCase)) ? null : AppContext.BaseDirectory;
        var builder = WebApplication.CreateSlimBuilder(new WebApplicationOptions { Args = args, ContentRootPath = contentRoot });
        // run as a systemd service or a Windows service when started by one; no-ops otherwise
        builder.Host.UseSystemd();
        builder.Host.UseWindowsService();
        builder.Services.AddOptions<AtlasOptions>().Bind(builder.Configuration.GetSection(AtlasOptions.Section));
        builder.Services.AddSingleton(TimeProvider.System);
        builder.Services.AddSingleton<LandscapeStore>();
        builder.Services.AddSingleton<SourceMonitor>();
        builder.Services.AddHostedService(sp => sp.GetRequiredService<SourceMonitor>());
        builder.Services.AddOptions<Drafts.EditingOptions>().Bind(builder.Configuration.GetSection($"{AtlasOptions.Section}:Editing"));
        Drafts.DraftEvents.Register(builder.Services);
        builder.Services.AddSingleton<Drafts.DraftStore>();
        builder.Services.AddHttpClient(PullRequests.PullRequestHosts.Client, c => c.Timeout = TimeSpan.FromSeconds(30));
        builder.Services.AddSingleton(sp => PullRequests.PullRequestHosts.Create(
            sp.GetRequiredService<Microsoft.Extensions.Options.IOptions<Drafts.EditingOptions>>().Value,
            sp.GetRequiredService<Microsoft.Extensions.Options.IOptions<AtlasOptions>>().Value.Source.Repository,
            sp.GetRequiredService<IHttpClientFactory>()));
        builder.Services.AddSingleton<PullRequests.PullRequestService>();
        builder.Services.AddHostedService<PullRequests.PullRequestMonitor>();
        builder.AddAtlasAuth();
        builder.Services.ConfigureHttpJsonOptions(o =>
        {
            o.SerializerOptions.TypeInfoResolverChain.Insert(0, ServerJson.Default);
            o.SerializerOptions.TypeInfoResolverChain.Insert(1, AtlasJson.Default);
            o.SerializerOptions.TypeInfoResolverChain.Insert(2, Drafts.DraftJson.Default);
        });
        builder.Services.AddOpenApi();
        configure?.Invoke(builder);

        var options = builder.Configuration.GetSection(AtlasOptions.Section).Get<AtlasOptions>() ?? new AtlasOptions();
        builder.Services.Configure<ForwardedHeadersOptions>(o =>
        {
            o.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto | ForwardedHeaders.XForwardedHost;
            foreach (var proxy in options.KnownProxies)
            {
                o.KnownProxies.Add(IPAddress.Parse(proxy));
            }
        });

        var app = builder.Build();
        _ = app.Services.GetRequiredService<PullRequests.IPullRequestHost>();   // a wrong host setting stops the start, not the first Save / PR
        app.UseForwardedHeaders();
        if (!string.IsNullOrEmpty(options.PathBase))
        {
            app.UsePathBase(options.PathBase);
        }

        app.UseAuthentication();
        app.UseAuthorization();
        app.UseDefaultFiles();
        app.UseStaticFiles();
        app.MapOpenApi();
        app.MapAtlasApi();
        app.MapMessageHub();   // /tarol/messages: the edit sessions' live updates (Tarol.Messaging.SignalR)
        // the web app's own routes (deep links) all serve index.html
        app.MapFallbackToFile("index.html");
        return app;
    }
}
