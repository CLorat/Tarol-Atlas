using Tarol.Atlas.Server.Auth;

namespace Tarol.Atlas.Server.Drafts;

/// <summary>
/// Announces what happens in an edit session to everyone looking at it. One implementation today (server-sent events, in this
/// process); Tarol's application events replace it when they exist (docs/upstream/tarol-app-events.md), without other changes.
/// </summary>
public interface IDraftNotifier
{
    void Publish(DraftEvent e);

    /// <summary>Who has the session open.</summary>
    List<AtlasUser> Present(string draft);
}

/// <summary>Live updates through server-sent events; presence is who holds a stream of the draft open.</summary>
public sealed class DraftEvents : IDraftNotifier
{
    private readonly Lock _lock = new();
    private readonly Dictionary<string, List<(AtlasUser? User, Action<DraftEvent> Listener)>> _listeners = new(StringComparer.Ordinal);

    public void Publish(DraftEvent e)
    {
        ArgumentNullException.ThrowIfNull(e);
        List<Action<DraftEvent>> targets;
        lock (_lock)
        {
            targets = _listeners.TryGetValue(e.Draft, out var list) ? [.. list.Select(l => l.Listener)] : [];
        }

        foreach (var t in targets)
        {
            t(e);
        }
    }

    public List<AtlasUser> Present(string draft)
    {
        lock (_lock)
        {
            return _listeners.TryGetValue(draft, out var list)
                ? [.. list.Select(l => l.User).OfType<AtlasUser>().DistinctBy(u => u.Id)]
                : [];
        }
    }

    /// <summary>Listens to a draft; joining and leaving announce the new presence to everyone.</summary>
    public IDisposable Subscribe(string draft, AtlasUser? user, Action<DraftEvent> listener)
    {
        var entry = (user, listener);
        lock (_lock)
        {
            if (!_listeners.TryGetValue(draft, out var list))
            {
                _listeners[draft] = list = [];
            }

            list.Add(entry);
        }

        Publish(new DraftEvent("presence", draft) { Users = Present(draft) });
        return new Subscription(this, draft, entry);
    }

    private sealed class Subscription(DraftEvents owner, string draft, (AtlasUser?, Action<DraftEvent>) entry) : IDisposable
    {
        public void Dispose()
        {
            lock (owner._lock)
            {
                if (owner._listeners.TryGetValue(draft, out var list))
                {
                    list.Remove(entry);
                    if (list.Count == 0)
                    {
                        owner._listeners.Remove(draft);
                    }
                }
            }

            owner.Publish(new DraftEvent("presence", draft) { Users = owner.Present(draft) });
        }
    }
}
