using System.Security.Claims;
using Microsoft.Extensions.Options;
using Tarol.Atlas.Server.Auth;
using Tarol.Messaging.SignalR;

namespace Tarol.Atlas.Server.Drafts;

/// <summary>Announces what happens in an edit session to everyone looking at it.</summary>
public interface IDraftNotifier
{
    Task PublishAsync(DraftEvent e, CancellationToken cancellationToken);
}

/// <summary>
/// Live updates of edit sessions through Tarol's application events (Tarol.Messaging.SignalR): <c>atlas.session-changed</c>
/// keyed by the draft's id; subscribing to it is being present, which the hub announces on <c>atlas.session-presence</c>.
/// </summary>
public sealed class DraftEvents(IUiEvents events) : IDraftNotifier
{
    /// <summary>The application: the topics' prefix.</summary>
    public const string Application = "atlas";

    /// <summary>The keyed event of a draft (the key is the draft's id).</summary>
    public const string Changed = "session-changed";

    /// <summary>Who is in a draft: everyone subscribed to <see cref="Changed"/> with its id.</summary>
    public const string Presence = "session-presence";

    /// <summary>Registers the events, the hub's rules and who may follow which draft.</summary>
    public static void Register(IServiceCollection services)
    {
        services.AddUiEvents(Application, DraftJson.Default, e =>
        {
            e.Keyed<DraftEvent>(Changed).Presence(Presence, of: Changed);
            // any logged-in user; SessionAccess checks Atlas's roles (Zitadel's role claim is an object, not IsInRole) and the draft
            e.Rules.Subscribe($"{Application}.session-*");
        });
        services.AddSingleton<ITopicKeyAuthorizer, SessionAccess>();
        services.AddSingleton<IDraftNotifier, DraftEvents>();
    }

    public Task PublishAsync(DraftEvent e, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(e);
        return events.Publish(e, key: e.Draft, cancellationToken: cancellationToken);
    }
}

/// <summary>A draft's events and presence are for viewers and editors, and only of a draft that is open or submitted.</summary>
internal sealed class SessionAccess(IOptions<AuthOptions> options, IServiceProvider services) : ITopicKeyAuthorizer
{
    public async ValueTask<bool> Authorize(ClaimsPrincipal principal, TopicOperation operation, string topic, string key, CancellationToken cancellationToken)
    {
        if (operation != TopicOperation.Subscribe || AtlasPolicies.RolesOf(principal, options.Value).Count == 0)
        {
            return false;
        }

        try
        {
            // DraftStore needs the notifier, so it is resolved here rather than injected
            await services.GetRequiredService<DraftStore>().GetAsync(key, cancellationToken).ConfigureAwait(false);
            return true;
        }
        catch (DraftException)
        {
            return false;
        }
    }
}
