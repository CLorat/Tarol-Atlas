using System.Threading.Channels;
using Microsoft.Extensions.Options;
using Tarol.Atlas.Server.Sources;

namespace Tarol.Atlas.Server;

/// <summary>
/// Loads the landscape at start and keeps it current: a folder is watched (debounced), a repository is pulled every
/// <see cref="SourceOptions.PollInterval"/>; the webhook and the example request a reload through <see cref="Request"/>. Once
/// an hour the analysis is redone when the day changed (risk acceptances expire by date).
/// </summary>
public sealed partial class SourceMonitor(LandscapeStore store, IOptions<AtlasOptions> options, IHostEnvironment environment, TimeProvider time, ILogger<SourceMonitor> logger)
    : BackgroundService
{
    private readonly Channel<string> _requests = Channel.CreateBounded<string>(new BoundedChannelOptions(1) { FullMode = BoundedChannelFullMode.DropWrite });

    /// <summary>Asks for a reload soon; requests made while one is pending are merged.</summary>
    public void Request(string reason) => _requests.Writer.TryWrite(reason);

    /// <summary>The source the configuration names, or <c>null</c> when none is configured.</summary>
    public static ILandscapeSource? FromOptions(AtlasOptions o, string contentRoot)
    {
        ArgumentNullException.ThrowIfNull(o);
        if (!string.IsNullOrWhiteSpace(o.Source.Repository))
        {
            return new GitSource(o.Source.Repository, o.Source.Branch, o.Source.SubPath, Path.Combine(contentRoot, o.DataDirectory));
        }

        // a relative folder is relative to where the server was started, like any path on a command line
        return string.IsNullOrWhiteSpace(o.Source.Path) ? null : new FolderSource(Path.GetFullPath(o.Source.Path));
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        var o = options.Value;
        if (store.Source is null && FromOptions(o, environment.ContentRootPath) is { } configured)
        {
            store.UseSource(configured);
        }

        if (store.Source is null)
        {
            LogNoSource();
        }
        else
        {
            await store.ReloadAsync("start", stoppingToken).ConfigureAwait(false);
        }

        using var watcher = Watch(store.Source?.WatchPath, o.Source.Debounce);
        var poll = store.Source is GitSource && o.Source.PollInterval > TimeSpan.Zero ? o.Source.PollInterval : TimeSpan.FromHours(1);
        using var timer = new PeriodicTimer(poll, time);
        var ticks = Tick(timer, stoppingToken);
        try
        {
            await foreach (var reason in _requests.Reader.ReadAllAsync(stoppingToken).ConfigureAwait(false))
            {
                await store.ReloadAsync(reason, stoppingToken).ConfigureAwait(false);
            }
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
        {
        }

        await ticks.ConfigureAwait(false);
    }

    private async Task Tick(PeriodicTimer timer, CancellationToken stoppingToken)
    {
        try
        {
            while (await timer.WaitForNextTickAsync(stoppingToken).ConfigureAwait(false))
            {
                Request("poll");
            }
        }
        catch (OperationCanceledException)
        {
        }
    }

    private FileSystemWatcher? Watch(string? path, TimeSpan debounce)
    {
        if (path is null || !Directory.Exists(path))
        {
            return null;
        }

        var watcher = new FileSystemWatcher(path) { IncludeSubdirectories = true, NotifyFilter = NotifyFilters.FileName | NotifyFilters.DirectoryName | NotifyFilters.LastWrite | NotifyFilters.Size };
        ITimer? pending = null;
        var gate = new Lock();
        void Changed(object? sender, FileSystemEventArgs e)
        {
            if (e.FullPath.Contains($"{Path.DirectorySeparatorChar}.git", StringComparison.Ordinal))
            {
                return;
            }

            lock (gate)
            {
                // restart the quiet period on every change; editors write a file in several steps
                pending?.Dispose();
                pending = time.CreateTimer(_ => Request("file change"), null, debounce, Timeout.InfiniteTimeSpan);
            }
        }

        watcher.Changed += Changed;
        watcher.Created += Changed;
        watcher.Deleted += Changed;
        watcher.Renamed += Changed;
        watcher.Error += (_, e) => Request("watcher error");
        watcher.EnableRaisingEvents = true;
        return watcher;
    }

    [LoggerMessage(Level = LogLevel.Information, Message = "No landscape source configured (Atlas:Source:Path or Atlas:Source:Repository); the UI offers the example")]
    private partial void LogNoSource();
}
