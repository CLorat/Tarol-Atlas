using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.Extensions.Options;
using Tarol.Atlas.Analysis;
using Tarol.Atlas.Analysis.Model;
using Tarol.Atlas.Language;
using Tarol.Atlas.Language.Editing;
using Tarol.Atlas.Server.Auth;
using Tarol.Atlas.Server.Sources;

namespace Tarol.Atlas.Server.Drafts;

/// <summary>Why a draft operation was refused; the API turns it into a problem.</summary>
public sealed class DraftException(int status, string code, string message, object? body = null) : Exception(message)
{
    public int Status { get; } = status;

    public string Code { get; } = code;

    /// <summary>A body to send instead of a problem (a file conflict).</summary>
    public object? Body { get; } = body;
}

/// <summary>
/// Edit sessions on git branches (ADR-003 §2). A full clone of the landscape repository in the data directory holds one worktree
/// per draft; edits are applied with <see cref="LandscapeEditor"/>, committed with the editor as author and pushed. Edits of one
/// draft are serialised, so several editors never overwrite each other's files. The list of drafts is kept in
/// <c>drafts.json</c> in the data directory; the branches are the truth.
/// </summary>
public sealed partial class DraftStore : IDisposable, IAsyncDisposable
{
    private readonly LandscapeStore _main;
    private readonly IDraftNotifier _notifier;
    private readonly TimeProvider _time;
    private readonly ILogger<DraftStore> _logger;
    private readonly EditingOptions _options;
    private readonly string _dataDirectory;
    private readonly SemaphoreSlim _gate = new(1, 1);
    private readonly Dictionary<string, Draft> _drafts = new(StringComparer.Ordinal);
    private readonly IDisposable _mainSubscription;
    private readonly CancellationTokenSource _stopping = new();
    private readonly HashSet<Task> _background = [];
    private Workspace? _workspace;
    private bool _loaded;

    public DraftStore(LandscapeStore main, IDraftNotifier notifier, TimeProvider time, ILogger<DraftStore> logger,
        IOptions<EditingOptions> editing, IOptions<AtlasOptions> atlas, IHostEnvironment environment)
    {
        ArgumentNullException.ThrowIfNull(editing);
        ArgumentNullException.ThrowIfNull(atlas);
        ArgumentNullException.ThrowIfNull(environment);
        _main = main;
        _notifier = notifier;
        _time = time;
        _logger = logger;
        _options = editing.Value;
        _dataDirectory = Path.GetFullPath(Path.Combine(environment.ContentRootPath, atlas.Value.DataDirectory));
        // when main moves, drafts are rebased onto it
        _mainSubscription = main.Subscribe(OnMainChanged);
    }

    private void OnMainChanged(Snapshot snapshot) => RunInBackground(() => FollowMainAsync(_stopping.Token));

    /// <summary>
    /// Starts work that outlives the request (following main, a batched push) and keeps it, so disposing waits for it: a git
    /// process still writing into the data directory after the store is gone races whoever deletes or reuses that directory.
    /// </summary>
    private void RunInBackground(Func<Task> work)
    {
        var task = Task.Run(work);
        lock (_background)
        {
            _background.Add(task);
        }

        _ = task.ContinueWith(t =>
        {
            lock (_background)
            {
                _background.Remove(t);
            }
        }, CancellationToken.None, TaskContinuationOptions.ExecuteSynchronously, TaskScheduler.Default);
    }

    /// <summary>Editing needs a git repository as the source; a folder has no branch to commit to.</summary>
    public bool Available => _main.Source is GitSource;

    private sealed class Draft(DraftInfo info, string worktree, string root)
    {
        public DraftInfo Info { get; set; } = info;

        public string Worktree { get; } = worktree;

        /// <summary>The landscape folder inside the worktree.</summary>
        public string Root { get; } = root;

        public SemaphoreSlim Lock { get; } = new(1, 1);

        public Snapshot? Snapshot { get; set; }

        /// <summary>The last commit, to batch quick edits of one person into it while it is not pushed.</summary>
        public (string Author, DateTimeOffset At)? Batch { get; set; }

        public CancellationTokenSource? PendingPush { get; set; }
    }

    /// <summary>The clone that holds the drafts' worktrees.</summary>
    private sealed record Workspace(GitRunner Git, string Repo, string BaseBranch, string? SubPath);

    /// <summary>How long disposing waits for background work to stop after it was cancelled.</summary>
    private static readonly TimeSpan StopTimeout = TimeSpan.FromSeconds(30);

    public void Dispose() => DisposeAsync().AsTask().GetAwaiter().GetResult();

    /// <summary>Cancels the background work and waits for it to end before the store's resources go.</summary>
    public async ValueTask DisposeAsync()
    {
        if (_stopping.IsCancellationRequested)
        {
            return;
        }

        _mainSubscription.Dispose();
        await _stopping.CancelAsync().ConfigureAwait(false);
        Task[] running;
        lock (_background)
        {
            running = [.. _background];
        }

        // wait for the work to end, however it ends: it logs its own failures, and cancelled work is the expected way to stop
        var ended = running.Select(t => t.ContinueWith(static _ => { }, CancellationToken.None, TaskContinuationOptions.ExecuteSynchronously, TaskScheduler.Default));
        try
        {
            await Task.WhenAll(ended).WaitAsync(StopTimeout).ConfigureAwait(false);
        }
        catch (TimeoutException)
        {
            LogStopTimedOut(running.Length);
        }

        _gate.Dispose();
        _stopping.Dispose();
    }

    // ---- reading ------------------------------------------------------------------------------------------------------------

    public async Task<List<DraftInfo>> ListAsync(CancellationToken ct)
    {
        await EnsureAsync(ct).ConfigureAwait(false);
        lock (_drafts)
        {
            return [.. _drafts.Values.Where(d => d.Info.Status is DraftStatus.Open or DraftStatus.Submitted)
                .OrderByDescending(d => d.Info.UpdatedAt).Select(d => View(d))];
        }
    }

    public async Task<DraftInfo> GetAsync(string id, CancellationToken ct) => View(await FindAsync(id, ct).ConfigureAwait(false));

    /// <summary>The draft's analysed state, for <c>?draft=</c> on the read endpoints.</summary>
    public async Task<Snapshot> SnapshotAsync(string id, CancellationToken ct)
    {
        var d = await FindAsync(id, ct).ConfigureAwait(false);
        return d.Snapshot ?? throw new DraftException(503, "Draft.Loading", "The draft is being read.");
    }

    public async Task<ImpactResponse> ImpactAsync(string id, CancellationToken ct)
    {
        var snapshot = await SnapshotAsync(id, ct).ConfigureAwait(false);
        var main = _main.Current ?? throw new DraftException(503, "Landscape.NotLoaded", "The landscape is being loaded.");
        var report = Impact.Compare(main.Analysis, snapshot.Analysis);
        return new ImpactResponse(report, Impact.ToMarkdown(report), main.Revision, snapshot.Revision);
    }

    private static DraftInfo View(Draft d)
    {
        var view = d.Info.Copy();
        view.Summary = d.Snapshot is { } s ? CheckReport.Of(s.Analysis).Summary : null;
        return view;
    }

    private async Task<Draft> FindAsync(string id, CancellationToken ct)
    {
        await EnsureAsync(ct).ConfigureAwait(false);
        lock (_drafts)
        {
            return _drafts.TryGetValue(id, out var d) && d.Info.Status is DraftStatus.Open or DraftStatus.Submitted
                ? d
                : throw new DraftException(404, "Draft.NotFound", $"There is no open draft {id}.");
        }
    }

    // ---- opening, changing, discarding --------------------------------------------------------------------------------------

    /// <summary>Opens an edit session: a branch from the base branch, a worktree, and a first commit that holds the reason.</summary>
    public async Task<DraftInfo> CreateAsync(string title, string reason, AtlasUser user, CancellationToken ct)
    {
        title = title.Trim();
        reason = reason.Trim();
        if (title.Length is 0 or > 120)
        {
            throw new DraftException(400, "Draft.TitleRequired", "Give a title (at most 120 characters).");
        }

        if (reason.Length == 0)
        {
            throw new DraftException(400, "Draft.ReasonRequired", "Give the reason for the change.");
        }

        var ws = await EnsureAsync(ct).ConfigureAwait(false);
        await _gate.WaitAsync(ct).ConfigureAwait(false);
        try
        {
            await ws.Git.RunAsync(ws.Repo, ["fetch", "--quiet", "--prune", "origin"], ct).ConfigureAwait(false);
            var stem = $"{_options.BranchPrefix.Trim('/')}/{user.Slug}/{Slugs.Of(title, 40)}";
            var branch = stem;
            for (var n = 2; await BranchExistsAsync(ws, branch, ct).ConfigureAwait(false); n++)
            {
                branch = $"{stem}-{n}";
            }

            var id = Convert.ToHexStringLower(RandomNumberGenerator.GetBytes(4));
            var worktree = Path.Combine(_dataDirectory, "drafts", id);
            await ws.Git.RunAsync(ws.Repo, ["worktree", "add", "--quiet", "-b", branch, worktree, $"origin/{ws.BaseBranch}"], ct).ConfigureAwait(false);
            await ws.Git.RunAsync(worktree, ["commit", "--quiet", "--allow-empty", "-F", "-"], ct, Identity(user), $"{title}\n\n{reason}\n").ConfigureAwait(false);
            var now = _time.GetUtcNow();
            var info = new DraftInfo
            {
                Id = id,
                Title = title,
                Reason = reason,
                Branch = branch,
                BaseBranch = ws.BaseBranch,
                CreatedBy = user,
                CreatedAt = now,
                UpdatedAt = now,
                Tickets = Tickets(reason),
            };
            var draft = new Draft(info, worktree, RootOf(ws, worktree));
            await RefreshAsync(ws, draft, ct).ConfigureAwait(false);
            await PushAsync(ws, draft, ct).ConfigureAwait(false);
            lock (_drafts)
            {
                _drafts[id] = draft;
            }

            await SaveAsync(ct).ConfigureAwait(false);
            LogOpened(id, branch, user.Name);
            return View(draft);
        }
        finally
        {
            _gate.Release();
        }
    }

    public async Task<DraftInfo> UpdateAsync(string id, UpdateDraft update, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(update);
        var d = await FindAsync(id, ct).ConfigureAwait(false);
        await d.Lock.WaitAsync(ct).ConfigureAwait(false);
        try
        {
            if (update.Title is { } title)
            {
                d.Info.Title = title.Trim().Length is > 0 and <= 120 ? title.Trim() : throw new DraftException(400, "Draft.TitleRequired", "Give a title (at most 120 characters).");
            }

            if (update.Reason is { } reason)
            {
                d.Info.Reason = reason.Trim().Length > 0 ? reason.Trim() : throw new DraftException(400, "Draft.ReasonRequired", "Give the reason for the change.");
                d.Info.Tickets = Tickets(d.Info.Reason);
            }

            d.Info.UpdatedAt = _time.GetUtcNow();
        }
        finally
        {
            d.Lock.Release();
        }

        await SaveAsync(ct).ConfigureAwait(false);
        await _notifier.PublishAsync(new DraftEvent("status", id) { Status = d.Info.Status, Revision = d.Info.Revision }, CancellationToken.None).ConfigureAwait(false);
        return View(d);
    }

    /// <summary>Applies edit operations, commits them with the editor as author and announces them.</summary>
    public async Task<EditResponse> EditAsync(string id, EditRequest request, AtlasUser user, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(request);
        var operations = request.Operations.Select(Operation).ToList();
        if (operations.Count == 0)
        {
            throw new DraftException(400, "Edit.Empty", "Give at least one operation.");
        }

        var ws = await EnsureAsync(ct).ConfigureAwait(false);
        var d = await FindAsync(id, ct).ConfigureAwait(false);
        await d.Lock.WaitAsync(ct).ConfigureAwait(false);
        try
        {
            if (request.Revision is { } expected && expected != d.Info.Revision)
            {
                throw new DraftException(412, "Draft.Stale", $"The draft is at {d.Info.Revision} now; reload it.");
            }

            var snapshot = d.Snapshot ?? throw new DraftException(503, "Draft.Loading", "The draft is being read.");
            var result = LandscapeEditor.Apply(snapshot.Files.Select(f => (f.Key, f.Value)), operations);
            if (result.Error is { } error)
            {
                throw error.Code switch
                {
                    EditCodes.Conflict => new DraftException(409, "Edit.Conflict", error.Message, new EditConflict(error.Message, error.Current)),
                    EditCodes.NotFound => new DraftException(404, "Edit.NotFound", error.Message),
                    EditCodes.Unsupported => new DraftException(422, "Edit.Unsupported", error.Message),
                    _ => new DraftException(400, $"Edit.{(error.Code == EditCodes.Ambiguous ? "Ambiguous" : "Invalid")}", error.Message),
                };
            }

            var files = result.Files.Select(f => f.Path).ToList();
            if (files.Count > 0)
            {
                foreach (var f in result.Files)
                {
                    var full = Path.Combine(d.Root, f.Path);
                    Directory.CreateDirectory(Path.GetDirectoryName(full)!);
                    await File.WriteAllTextAsync(full, f.Text, ct).ConfigureAwait(false);
                }

                await CommitAsync(ws, d, user, files, Describe(request.Operations), ct).ConfigureAwait(false);
            }

            var items = request.Operations.Select(o => o.Item ?? (o.Parent is null ? o.Kind : $"{o.Parent}/{o.Kind}")).OfType<string>().Distinct().ToList();
            await _notifier.PublishAsync(new DraftEvent("changed", id) { Revision = d.Info.Revision, Author = user, Items = items, Files = files }, CancellationToken.None).ConfigureAwait(false);
            return new EditResponse(View(d), files);
        }
        finally
        {
            d.Lock.Release();
        }
    }

    /// <summary>
    /// Saves a file from the code editor. <paramref name="baseRevision"/> is the revision the editor loaded it at: when someone
    /// changed the file since, both changes are merged (three-way); only overlapping changes are a conflict.
    /// </summary>
    public async Task<EditResponse> SaveFileAsync(string id, string path, string text, string? baseRevision, AtlasUser user, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(text);
        if (!ValidPath(path))
        {
            throw new DraftException(400, "File.InvalidName", $"\"{path}\" is not a landscape file name (a relative path ending in .atlas).");
        }

        var ws = await EnsureAsync(ct).ConfigureAwait(false);
        var d = await FindAsync(id, ct).ConfigureAwait(false);
        await d.Lock.WaitAsync(ct).ConfigureAwait(false);
        try
        {
            var snapshot = d.Snapshot ?? throw new DraftException(503, "Draft.Loading", "The draft is being read.");
            text = text.Replace("\r\n", "\n", StringComparison.Ordinal);
            var current = snapshot.Files.GetValueOrDefault(path);
            if (baseRevision is not null && baseRevision != d.Info.Revision && current is not null && current != text)
            {
                var repoPath = ws.SubPath is null ? path : $"{ws.SubPath}/{path}";
                var show = await ws.Git.TryAsync(d.Worktree, ["show", $"{baseRevision}:{repoPath}"], ct).ConfigureAwait(false);
                var original = show.ExitCode == 0 ? show.Output : "";
                if (original != current)
                {
                    text = await MergeAsync(ws, d, path, current, original, text, ct).ConfigureAwait(false);
                }
            }

            var files = new List<string>();
            if (current != text)
            {
                var full = Path.Combine(d.Root, path);
                Directory.CreateDirectory(Path.GetDirectoryName(full)!);
                await File.WriteAllTextAsync(full, text, ct).ConfigureAwait(false);
                await CommitAsync(ws, d, user, [path], $"Edit {path}", ct).ConfigureAwait(false);
                files.Add(path);
            }

            await _notifier.PublishAsync(new DraftEvent("changed", id) { Revision = d.Info.Revision, Author = user, Files = files, Items = [] }, CancellationToken.None).ConfigureAwait(false);
            return new EditResponse(View(d), files);
        }
        finally
        {
            d.Lock.Release();
        }
    }

    private static async Task<string> MergeAsync(Workspace ws, Draft d, string path, string current, string original, string mine, CancellationToken ct)
    {
        var dir = Directory.CreateTempSubdirectory("atlas-merge-");
        try
        {
            var a = Path.Combine(dir.FullName, "current");
            var o = Path.Combine(dir.FullName, "base");
            var b = Path.Combine(dir.FullName, "yours");
            await File.WriteAllTextAsync(a, current, ct).ConfigureAwait(false);
            await File.WriteAllTextAsync(o, original, ct).ConfigureAwait(false);
            await File.WriteAllTextAsync(b, mine, ct).ConfigureAwait(false);
            var merge = await ws.Git.TryAsync(d.Worktree, ["merge-file", "-p", "-L", "current", "-L", "base", "-L", "yours", a, o, b], ct).ConfigureAwait(false);
            if (merge.ExitCode == 0)
            {
                return merge.Output;
            }

            if (merge.ExitCode > 0)
            {
                throw new DraftException(409, "File.Conflict", $"{path} was changed meanwhile in the same lines; merge the changes and save again.",
                    new FileConflict(path, current, mine, merge.Output));
            }

            throw new DraftException(500, "File.MergeFailed", merge.Error.Trim());
        }
        finally
        {
            dir.Delete(recursive: true);
        }
    }

    /// <summary>Ends a session without a pull request: the worktree and the branch (also on the remote) are removed.</summary>
    public async Task DiscardAsync(string id, AtlasUser user, CancellationToken ct)
    {
        var ws = await EnsureAsync(ct).ConfigureAwait(false);
        var d = await FindAsync(id, ct).ConfigureAwait(false);
        await d.Lock.WaitAsync(ct).ConfigureAwait(false);
        try
        {
            await CloseAsync(ws, d, DraftStatus.Discarded, ct).ConfigureAwait(false);
            await ws.Git.TryAsync(ws.Repo, ["push", "--quiet", "origin", "--delete", d.Info.Branch], ct).ConfigureAwait(false);
            LogClosed(id, DraftStatus.Discarded, user.Name);
        }
        finally
        {
            d.Lock.Release();
        }
    }

    /// <summary>Pushes now (Save / PR needs the branch on the remote).</summary>
    public async Task<DraftInfo> FlushAsync(string id, CancellationToken ct)
    {
        var ws = await EnsureAsync(ct).ConfigureAwait(false);
        var d = await FindAsync(id, ct).ConfigureAwait(false);
        await d.Lock.WaitAsync(ct).ConfigureAwait(false);
        try
        {
            await PushAsync(ws, d, ct).ConfigureAwait(false);
            return View(d);
        }
        finally
        {
            d.Lock.Release();
        }
    }

    /// <summary>Records what the pull request host says (WP5); a merged or abandoned request closes the session.</summary>
    public async Task SetPullRequestAsync(string id, PullRequestInfo? pr, string? status, CancellationToken ct, string? rollback = null,
        string? raisedRisk = null)
    {
        var ws = await EnsureAsync(ct).ConfigureAwait(false);
        var d = await FindAsync(id, ct).ConfigureAwait(false);
        await d.Lock.WaitAsync(ct).ConfigureAwait(false);
        try
        {
            d.Info.PullRequest = pr;
            d.Info.Rollback = rollback ?? d.Info.Rollback;
            d.Info.RaisedRisk = raisedRisk ?? d.Info.RaisedRisk;
            d.Info.UpdatedAt = _time.GetUtcNow();
            if (status is DraftStatus.Merged or DraftStatus.Discarded)
            {
                await CloseAsync(ws, d, status, ct).ConfigureAwait(false);
            }
            else if (status is not null)
            {
                d.Info.Status = status;
            }
        }
        finally
        {
            d.Lock.Release();
        }

        await SaveAsync(ct).ConfigureAwait(false);
        await _notifier.PublishAsync(new DraftEvent("status", id) { Status = d.Info.Status, Revision = d.Info.Revision }, CancellationToken.None).ConfigureAwait(false);
    }

    private async Task CloseAsync(Workspace ws, Draft d, string status, CancellationToken ct)
    {
        d.PendingPush?.Cancel();
        await ws.Git.TryAsync(ws.Repo, ["worktree", "remove", "--force", d.Worktree], ct).ConfigureAwait(false);
        await ws.Git.TryAsync(ws.Repo, ["branch", "-D", d.Info.Branch], ct).ConfigureAwait(false);
        d.Info.Status = status;
        d.Info.UpdatedAt = _time.GetUtcNow();
        d.Snapshot = null;
        await SaveAsync(ct).ConfigureAwait(false);
        await _notifier.PublishAsync(new DraftEvent("status", d.Info.Id) { Status = status }, CancellationToken.None).ConfigureAwait(false);
    }

    // ---- git ------------------------------------------------------------------------------------------------------------------

    private Dictionary<string, string> Identity(AtlasUser user) => new(StringComparer.Ordinal)
    {
        ["GIT_AUTHOR_NAME"] = user.Name,
        ["GIT_AUTHOR_EMAIL"] = user.Email ?? $"{user.Slug}@users.atlas.invalid",
        ["GIT_COMMITTER_NAME"] = _options.CommitterName,
        ["GIT_COMMITTER_EMAIL"] = _options.CommitterEmail,
    };

    /// <summary>Commits the files; quick edits of the same person go into the previous commit while it is not pushed.</summary>
    private async Task CommitAsync(Workspace ws, Draft d, AtlasUser user, List<string> files, string message, CancellationToken ct)
    {
        var paths = files.Select(f => ws.SubPath is null ? f : $"{ws.SubPath}/{f}").ToList();
        await ws.Git.RunAsync(d.Worktree, ["add", "--", .. paths], ct).ConfigureAwait(false);
        var now = _time.GetUtcNow();
        var amend = d.Batch is { } batch && batch.Author == user.Id && now - batch.At < _options.BatchWindow && d.PendingPush is not null;
        if (amend)
        {
            var previous = (await ws.Git.RunAsync(d.Worktree, ["log", "-1", "--format=%B"], ct).ConfigureAwait(false)).TrimEnd();
            await ws.Git.RunAsync(d.Worktree, ["commit", "--quiet", "--amend", "-F", "-"], ct, Identity(user), $"{previous}\n{message}\n").ConfigureAwait(false);
        }
        else
        {
            await ws.Git.RunAsync(d.Worktree, ["commit", "--quiet", "-F", "-"], ct, Identity(user), $"{message}\n").ConfigureAwait(false);
            d.Info.Changes++;
        }

        d.Batch = (user.Id, now);
        if (!d.Info.Editors.Exists(e => e.Id == user.Id))
        {
            d.Info.Editors.Add(user);
        }

        d.Info.UpdatedAt = now;
        await RefreshAsync(ws, d, ct).ConfigureAwait(false);
        SchedulePush(ws, d);
        await SaveAsync(ct).ConfigureAwait(false);
    }

    /// <summary>Pushes when the draft has been quiet for the batch window.</summary>
    private void SchedulePush(Workspace ws, Draft d)
    {
        d.PendingPush?.Cancel();
        var cts = CancellationTokenSource.CreateLinkedTokenSource(_stopping.Token);
        d.PendingPush = cts;
        RunInBackground(async () =>
        {
            try
            {
                await Task.Delay(_options.BatchWindow, _time, cts.Token).ConfigureAwait(false);
                await d.Lock.WaitAsync(cts.Token).ConfigureAwait(false);
                try
                {
                    if (ReferenceEquals(d.PendingPush, cts) && d.Info.Status is DraftStatus.Open or DraftStatus.Submitted)
                    {
                        await PushAsync(ws, d, cts.Token).ConfigureAwait(false);
                    }
                }
                finally
                {
                    d.Lock.Release();
                }
            }
            catch (OperationCanceledException)
            {
            }
            catch (SourceException e)
            {
                LogPushFailed(d.Info.Id, e.Message);
            }
        });
    }

    /// <summary>Pushes the branch (forced with lease: a rebase or a batched commit rewrites it; only Atlas writes it).</summary>
    private static async Task PushAsync(Workspace ws, Draft d, CancellationToken ct)
    {
        await ws.Git.RunAsync(d.Worktree, ["push", "--quiet", "--force-with-lease", "origin", $"HEAD:refs/heads/{d.Info.Branch}"], ct).ConfigureAwait(false);
        // the remote-tracking ref is the lease of the next push
        await ws.Git.RunAsync(d.Worktree, ["update-ref", $"refs/remotes/origin/{d.Info.Branch}", "HEAD"], ct).ConfigureAwait(false);
        d.PendingPush = null;
        d.Batch = null;
    }

    /// <summary>Reads the draft's files and analyses them.</summary>
    private async Task RefreshAsync(Workspace ws, Draft d, CancellationToken ct)
    {
        var commit = (await ws.Git.RunAsync(d.Worktree, ["rev-parse", "HEAD"], ct).ConfigureAwait(false)).Trim();
        var files = Directory.Exists(d.Root) ? await LandscapeStore.ReadAsync(d.Root, ct).ConfigureAwait(false) : [];
        var today = DateOnly.FromDateTime(_time.GetUtcNow().UtcDateTime);
        var load = LandscapeLoader.LoadTexts(files.Select(f => (f.Key, f.Value)), rel => LandscapeStore.ReadAsset(d.Root, rel));
        var analysis = Checker.Analyze(load, new AnalyzeOptions { Now = today });
        d.Info.Revision = commit[..12];
        d.Snapshot = new Snapshot(d.Info.Revision, $"draft {d.Info.Id}", _time.GetUtcNow(), files, analysis);
    }

    private static async Task<bool> BranchExistsAsync(Workspace ws, string branch, CancellationToken ct) =>
        (await ws.Git.TryAsync(ws.Repo, ["rev-parse", "--verify", "--quiet", $"refs/heads/{branch}"], ct).ConfigureAwait(false)).ExitCode == 0
        || (await ws.Git.TryAsync(ws.Repo, ["rev-parse", "--verify", "--quiet", $"refs/remotes/origin/{branch}"], ct).ConfigureAwait(false)).ExitCode == 0;

    private static string RootOf(Workspace ws, string worktree) => ws.SubPath is null ? worktree : Path.Combine(worktree, ws.SubPath);

    /// <summary>
    /// After <c>main</c> moved: every draft is rebased onto it; a draft that cannot be rebased without conflicts keeps its
    /// commits and lists the conflicting files. A draft whose commits are all in <c>main</c> is merged.
    /// </summary>
    private async Task FollowMainAsync(CancellationToken ct)
    {
        try
        {
            // nothing to rebase before the first draft: no workspace yet and no drafts of an earlier run (it is cloned on demand)
            if (!Available || (_workspace is null && !File.Exists(StateFile)))
            {
                return;
            }

            var ws = await EnsureAsync(ct).ConfigureAwait(false);
            await ws.Git.RunAsync(ws.Repo, ["fetch", "--quiet", "--prune", "origin"], ct).ConfigureAwait(false);
            List<Draft> open;
            lock (_drafts)
            {
                open = [.. _drafts.Values.Where(d => d.Info.Status is DraftStatus.Open or DraftStatus.Submitted)];
            }

            foreach (var d in open)
            {
                await d.Lock.WaitAsync(ct).ConfigureAwait(false);
                try
                {
                    await RebaseAsync(ws, d, ct).ConfigureAwait(false);
                }
                finally
                {
                    d.Lock.Release();
                }
            }
        }
        catch (Exception e) when (e is SourceException or IOException or DraftException)
        {
            LogFollowFailed(e.Message);
        }
        catch (OperationCanceledException)
        {
        }
    }

    private async Task RebaseAsync(Workspace ws, Draft d, CancellationToken ct)
    {
        var target = $"origin/{d.Info.BaseBranch}";
        if ((await ws.Git.TryAsync(d.Worktree, ["merge-base", "--is-ancestor", target, "HEAD"], ct).ConfigureAwait(false)).ExitCode == 0)
        {
            return;   // already on top of main
        }

        if (d.Info.Changes > 0 && (await ws.Git.TryAsync(d.Worktree, ["merge-base", "--is-ancestor", "HEAD", target], ct).ConfigureAwait(false)).ExitCode == 0)
        {
            await CloseAsync(ws, d, DraftStatus.Merged, ct).ConfigureAwait(false);
            return;
        }

        var rebase = await ws.Git.TryAsync(d.Worktree, ["rebase", "--quiet", target], ct, Identity(new AtlasUser("atlas", _options.CommitterName, _options.CommitterEmail))).ConfigureAwait(false);
        if (rebase.ExitCode != 0)
        {
            var conflicts = await ws.Git.TryAsync(d.Worktree, ["diff", "--name-only", "--diff-filter=U"], ct).ConfigureAwait(false);
            await ws.Git.TryAsync(d.Worktree, ["rebase", "--abort"], ct).ConfigureAwait(false);
            d.Info.Conflicts = [.. conflicts.Output.Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
                .Select(p => ws.SubPath is not null && p.StartsWith(ws.SubPath + "/", StringComparison.Ordinal) ? p[(ws.SubPath.Length + 1)..] : p)];
            LogRebaseConflict(d.Info.Id, string.Join(", ", d.Info.Conflicts));
        }
        else
        {
            d.Info.Conflicts = [];
            await RefreshAsync(ws, d, ct).ConfigureAwait(false);
            await PushAsync(ws, d, ct).ConfigureAwait(false);
        }

        await SaveAsync(ct).ConfigureAwait(false);
        await _notifier.PublishAsync(new DraftEvent("changed", d.Info.Id) { Revision = d.Info.Revision, Items = [], Files = [] }, CancellationToken.None).ConfigureAwait(false);
    }

    // ---- set-up and persistence ---------------------------------------------------------------------------------------------

    private string StateFile => Path.Combine(_dataDirectory, "drafts.json");

    /// <summary>The workspace clone and the drafts of an earlier run (worktrees recreated where missing).</summary>
    private async Task<Workspace> EnsureAsync(CancellationToken ct)
    {
        if (_main.Source is not GitSource source)
        {
            throw new DraftException(409, "Editing.NoRepository",
                "Editing needs a git repository as the landscape source (Atlas:Source:Repository); a folder cannot be edited.");
        }

        if (_workspace is { } ready && _loaded)
        {
            return ready;
        }

        await _gate.WaitAsync(ct).ConfigureAwait(false);
        try
        {
            if (_workspace is { } w && _loaded)
            {
                return w;
            }

            var git = new GitRunner(source.Url, source.Config);
            var key = Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes($"{source.Url}\n{source.Branch}")))[..16];
            var clone = Path.Combine(_dataDirectory, "edit-" + key);
            if (!Directory.Exists(Path.Combine(clone, ".git")))
            {
                Directory.CreateDirectory(_dataDirectory);
                await git.RunAsync(null, ["clone", "--quiet", "--no-tags", "--", source.FetchUrl, clone], ct).ConfigureAwait(false);
            }
            else
            {
                await git.RunAsync(clone, ["fetch", "--quiet", "--prune", "origin"], ct).ConfigureAwait(false);
            }

            var baseBranch = source.Branch;
            if (baseBranch is null)
            {
                var head = await git.TryAsync(clone, ["symbolic-ref", "--short", "refs/remotes/origin/HEAD"], ct).ConfigureAwait(false);
                baseBranch = head.ExitCode == 0 ? head.Output.Trim().Replace("origin/", "", StringComparison.Ordinal) : "main";
            }

            var ws = new Workspace(git, clone, baseBranch, source.SubPath);
            _workspace = ws;
            await LoadAsync(ws, ct).ConfigureAwait(false);
            _loaded = true;
            return ws;
        }
        finally
        {
            _gate.Release();
        }
    }

    private async Task LoadAsync(Workspace ws, CancellationToken ct)
    {
        if (!File.Exists(StateFile))
        {
            return;
        }

        await using var stream = File.OpenRead(StateFile);
        var infos = await JsonSerializer.DeserializeAsync(stream, DraftJson.Default.ListDraftInfo, ct).ConfigureAwait(false) ?? [];
        await ws.Git.TryAsync(ws.Repo, ["worktree", "prune"], ct).ConfigureAwait(false);
        foreach (var info in infos.Where(i => i.Status is DraftStatus.Open or DraftStatus.Submitted))
        {
            var worktree = Path.Combine(_dataDirectory, "drafts", info.Id);
            if (!Directory.Exists(worktree))
            {
                // the data directory was moved or cleaned: the branch on the remote is the truth
                var added = await ws.Git.TryAsync(ws.Repo, ["worktree", "add", "--quiet", "-B", info.Branch, worktree, $"origin/{info.Branch}"], ct).ConfigureAwait(false);
                if (added.ExitCode != 0)
                {
                    LogLost(info.Id, info.Branch);
                    continue;
                }
            }

            var d = new Draft(info, worktree, RootOf(ws, worktree));
            await RefreshAsync(ws, d, ct).ConfigureAwait(false);
            lock (_drafts)
            {
                _drafts[info.Id] = d;
            }
        }
    }

    private async Task SaveAsync(CancellationToken ct)
    {
        List<DraftInfo> infos;
        lock (_drafts)
        {
            infos = [.. _drafts.Values.Where(d => d.Info.Status is DraftStatus.Open or DraftStatus.Submitted).Select(d => d.Info)];
        }

        Directory.CreateDirectory(_dataDirectory);
        var temp = StateFile + ".tmp";
        await File.WriteAllBytesAsync(temp, JsonSerializer.SerializeToUtf8Bytes(infos, DraftJson.Default.ListDraftInfo), ct).ConfigureAwait(false);
        File.Move(temp, StateFile, overwrite: true);
    }

    // ---- helpers --------------------------------------------------------------------------------------------------------------

    private List<string> Tickets(string reason) =>
        string.IsNullOrWhiteSpace(_options.TicketPattern) ? [] :
        [.. Regex.Matches(reason, _options.TicketPattern, RegexOptions.None, TimeSpan.FromSeconds(1)).Select(m => m.Value).Distinct()];

    private static bool ValidPath(string path) =>
        path.EndsWith(".atlas", StringComparison.Ordinal) && !path.StartsWith('/') && !path.Contains('\\', StringComparison.Ordinal)
        && !path.Contains(':', StringComparison.Ordinal) && path.Split('/').All(s => s.Length > 0 && !s.StartsWith('.'));

    private static EditOperation Operation(EditOp op)
    {
        try
        {
            return op.Op switch
            {
                "set" => new SetProperty(ItemPath.Parse(op.Item ?? ""), op.Property ?? throw Missing("property"), op.Value,
                    op.ExpectAbsent || op.Expected is { Count: 0 } ? Expectation.Absent : op.Expected is null ? null : new Expectation(op.Expected)),
                "add" => new AddItem(op.Kind ?? throw Missing("kind"),
                    [.. (op.Properties ?? []).Select(p => new PropertyValue(p.Key, p.Value))],
                    op.Parent is null ? null : ItemPath.Parse(op.Parent), op.File),
                "remove" => new RemoveItem(ItemPath.Parse(op.Item ?? "")),
                "move" => new MoveItem(ItemPath.Parse(op.Item ?? ""), op.Parent is null ? null : ItemPath.Parse(op.Parent), op.File),
                _ => throw new DraftException(400, "Edit.Invalid", $"unknown operation \"{op.Op}\" (set, add, remove, move)"),
            };
        }
        catch (Exception e) when (e is FormatException or ArgumentException)
        {
            throw new DraftException(400, "Edit.Invalid", e.Message);
        }

        static DraftException Missing(string what) => new(400, "Edit.Invalid", $"give the {what}");
    }

    /// <summary>A commit message line per operation: <c>Set owner of element:web</c>.</summary>
    private static string Describe(List<EditOp> ops) => string.Join("\n", ops.Select(o => o.Op switch
    {
        "set" when o.Value is null => $"Remove {o.Property} of {o.Item}",
        "set" => $"Set {o.Property} of {o.Item}",
        "add" => $"Add {o.Kind} {(o.Properties?.GetValueOrDefault("id") ?? o.Properties?.GetValueOrDefault("to"))?.FirstOrDefault()}{(o.Parent is null ? "" : $" to {o.Parent}")}",
        "remove" => $"Remove {o.Item}",
        _ => $"Move {o.Item}",
    }));

    [LoggerMessage(Level = LogLevel.Information, Message = "Draft {Id} opened on {Branch} by {User}")]
    private partial void LogOpened(string id, string branch, string user);

    [LoggerMessage(Level = LogLevel.Information, Message = "Draft {Id} {Status} by {User}")]
    private partial void LogClosed(string id, string status, string user);

    [LoggerMessage(Level = LogLevel.Warning, Message = "{Count} background tasks of the drafts did not stop in time")]
    private partial void LogStopTimedOut(int count);

    [LoggerMessage(Level = LogLevel.Warning, Message = "Draft {Id}: push failed: {Error}")]
    private partial void LogPushFailed(string id, string error);

    [LoggerMessage(Level = LogLevel.Warning, Message = "Following main failed: {Error}")]
    private partial void LogFollowFailed(string error);

    [LoggerMessage(Level = LogLevel.Warning, Message = "Draft {Id} conflicts with main in {Files}")]
    private partial void LogRebaseConflict(string id, string files);

    [LoggerMessage(Level = LogLevel.Warning, Message = "Draft {Id}: branch {Branch} is gone; the draft is dropped")]
    private partial void LogLost(string id, string branch);
}

/// <summary>A field edit refused because someone changed the field meanwhile.</summary>
public sealed record EditConflict(string Message, IReadOnlyList<string>? Current);
