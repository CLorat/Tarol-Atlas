using System.Diagnostics;
using System.Text.Json.Nodes;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http.Connections;
using Microsoft.AspNetCore.TestHost;
using Tarol.Messaging.SignalR;

namespace Tarol.Atlas.Server.Tests;

/// <summary>The real server (same composition as Program) on a test server, configured through command-line arguments.</summary>
internal sealed class AtlasHost : IAsyncDisposable
{
    private readonly WebApplication _app;

    private AtlasHost(WebApplication app)
    {
        _app = app;
        Client = app.GetTestClient();
    }

    public HttpClient Client { get; }

    public static string RepoRoot { get; } = FindRoot();

    public static string Example => Path.Combine(RepoRoot, "examples", "webshop-fra1");

    public static Task<AtlasHost> StartAsync(params string[] settings) => StartAsync(users: false, settings);

    /// <summary>With <paramref name="users"/>, requests log in through <see cref="TestUsers"/> (header <c>X-Test-User</c>).</summary>
    public static Task<AtlasHost> StartAsync(bool users, params string[] settings) => StartAsync(users, null, settings);

    /// <summary>With <paramref name="configure"/>, the test changes the services (a fake pull request host's HTTP API).</summary>
    public static async Task<AtlasHost> StartAsync(bool users, Action<WebApplicationBuilder>? configure, params string[] settings)
    {
        var app = AtlasServer.Build(["--environment", "Testing", .. settings], b =>
        {
            b.WebHost.UseTestServer();
            if (users)
            {
                TestUsers.Register(b.Services);
            }

            configure?.Invoke(b);
        });
        await app.StartAsync();
        return new AtlasHost(app);
    }

    /// <summary>A started client of the message hub, logged in as <paramref name="user"/> (long polling: the test server has no sockets).</summary>
    public async Task<MessagePushClient> PushAsync(string user, CancellationToken cancellationToken)
    {
        var server = _app.GetTestServer();
        var push = MessagePushClient.Connect(new Uri(server.BaseAddress, "/tarol/messages"), configure: o =>
        {
            o.HttpMessageHandlerFactory = _ => server.CreateHandler();
            o.Transports = HttpTransportType.LongPolling;
            o.Headers["X-Test-User"] = user;
        });
        await push.Start(cancellationToken);
        return push;
    }

    public T Service<T>()
        where T : notnull => (T)_app.Services.GetService(typeof(T))!;

    public async Task<JsonNode> JsonAsync(string url)
    {
        var response = await Client.Get(url);
        var text = await response.Body();
        response.IsSuccessStatusCode.ShouldBeTrue($"{url}: {(int)response.StatusCode} {text}");
        return JsonNode.Parse(text)!;
    }

    public async Task<JsonNode> LandscapeAsync() => await JsonAsync("/api/landscape");

    /// <summary>Waits until <c>/api/landscape</c> satisfies <paramref name="condition"/> (reloads run in the background).</summary>
    public async Task<JsonNode> WaitAsync(Func<JsonNode, bool> condition, string what, int seconds = 15)
    {
        var watch = Stopwatch.StartNew();
        while (true)
        {
            var info = await LandscapeAsync();
            if (condition(info))
            {
                return info;
            }

            if (watch.Elapsed > TimeSpan.FromSeconds(seconds))
            {
                throw new TimeoutException($"{what} – last state: {info.ToJsonString()}");
            }

            await Task.Delay(100, TestContext.Current.CancellationToken);
        }
    }

    public async ValueTask DisposeAsync()
    {
        Client.Dispose();
        await _app.StopAsync();
        await _app.DisposeAsync();
    }

    private static string FindRoot()
    {
        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        while (dir is not null && !File.Exists(Path.Combine(dir.FullName, "Tarol.Atlas.slnx")))
        {
            dir = dir.Parent;
        }

        return dir?.FullName ?? throw new InvalidOperationException("Tarol.Atlas.slnx not found");
    }
}

/// <summary>A temporary folder, deleted on dispose (git marks objects read-only, so attributes are reset first).</summary>
internal sealed class TempDir : IDisposable
{
    public string Path { get; } = Directory.CreateTempSubdirectory("atlas-server-").FullName;

    public string Write(string relative, string text)
    {
        var full = System.IO.Path.Combine(Path, relative);
        Directory.CreateDirectory(System.IO.Path.GetDirectoryName(full)!);
        File.WriteAllText(full, text);
        return full;
    }

    public void CopyFrom(string folder)
    {
        foreach (var file in Directory.EnumerateFiles(folder, "*", SearchOption.AllDirectories))
        {
            var target = System.IO.Path.Combine(Path, System.IO.Path.GetRelativePath(folder, file));
            Directory.CreateDirectory(System.IO.Path.GetDirectoryName(target)!);
            File.Copy(file, target, overwrite: true);
        }
    }

    public void Dispose()
    {
        foreach (var f in Directory.EnumerateFiles(Path, "*", SearchOption.AllDirectories))
        {
            File.SetAttributes(f, FileAttributes.Normal);
        }

        Directory.Delete(Path, recursive: true);
    }
}

/// <summary>Runs git in a folder (tests only).</summary>
internal static class Git
{
    public static string Run(string dir, params string[] args)
    {
        var start = new ProcessStartInfo("git") { WorkingDirectory = dir, RedirectStandardOutput = true, RedirectStandardError = true };
        foreach (var a in args)
        {
            start.ArgumentList.Add(a);
        }

        // a fixed identity, independent of the machine's git configuration
        start.Environment["GIT_AUTHOR_NAME"] = start.Environment["GIT_COMMITTER_NAME"] = "Atlas Test";
        start.Environment["GIT_AUTHOR_EMAIL"] = start.Environment["GIT_COMMITTER_EMAIL"] = "test@atlas.invalid";
        start.Environment["GIT_CONFIG_NOSYSTEM"] = "1";
        using var p = Process.Start(start)!;
        var output = p.StandardOutput.ReadToEnd();
        var error = p.StandardError.ReadToEnd();
        p.WaitForExit();
        p.ExitCode.ShouldBe(0, $"git {string.Join(' ', args)}: {error}");
        return output.Trim();
    }

    public static string Init(string dir)
    {
        Run(dir, "init", "--quiet", "--initial-branch", "main");
        Run(dir, "add", "--all");
        Run(dir, "commit", "--quiet", "-m", "initial landscape");
        return Run(dir, "rev-parse", "HEAD");
    }

    public static string Commit(string dir, string message)
    {
        Run(dir, "add", "--all");
        Run(dir, "commit", "--quiet", "-m", message);
        return Run(dir, "rev-parse", "HEAD");
    }
}

/// <summary>Requests with relative URLs that end with the test (xUnit's cancellation token).</summary>
internal static class HttpExtensions
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    public static Task<HttpResponseMessage> Get(this HttpClient client, string url) => client.GetAsync(new Uri(url, UriKind.Relative), Token);

    public static Task<string> Text(this HttpClient client, string url) => client.GetStringAsync(new Uri(url, UriKind.Relative), Token);

    public static Task<HttpResponseMessage> Post(this HttpClient client, string url) =>
        client.PostAsync(new Uri(url, UriKind.Relative), new StringContent("{}", System.Text.Encoding.UTF8, "application/json"), Token);

    public static Task<HttpResponseMessage> Request(this HttpClient client, HttpRequestMessage request) => client.SendAsync(request, Token);

    public static Task<string> Body(this HttpResponseMessage response) => response.Content.ReadAsStringAsync(Token);
}
