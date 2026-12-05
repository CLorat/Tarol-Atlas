# Prompt for Tarol-Net (and Tarol-Svelte): application events to the UI without an event store

Written for the Tarol-Net agent (Tarol-Svelte part at the end). Requested by Tarol Atlas, milestone 2 (ADR-003 §2).

---

## Goal

Let an application **define events in the backend and push them to UI clients over the existing hub
(`Tarol.Messaging.SignalR`)**, and let Svelte apps **consume them typed** – **without an event store, aggregates, an outbox or a
message transport**. Today the only way a server-side message reaches the hub is `UiPushForwarder`: a contract published from the
outbox of an event-store commit, carried by a transport (`AddTarol(...)` → `AddMessaging(...)` → `PushToUi(...)`). Applications
that keep their state elsewhere (Tarol Atlas: a git repository) cannot announce anything to their users.

Read first: `src/Messaging/Tarol.Messaging.SignalR/{UiPush.cs,MessageHub.cs,UiPushTopics.cs,TopicAuthorization.cs,README.md}`,
`src/Messaging/Tarol.Messaging/MessagingHost.cs` (`AddMessaging`), `docs/architecture/messaging.md`, and in Tarol-Svelte
`packages/tarol-client/src/push.ts` and the `x-tarol-topics` handling in `packages/tarol-codegen`. Build from that code, not from
memory. Follow `AGENTS.md` and `docs/architecture/conventions.md` (§8 checklist), Native AOT, warnings as errors, PublicAPI files,
a migration/design note listing every public API change, the package skill updated.

## The use case (Tarol Atlas)

Several editors work in one *edit session* (a git branch). When the server applies an edit, everyone in that session must see it at
once: `atlas.session-changed { sessionId, revision, author, changed: [ids…] }`, plus `atlas.session-presence { sessionId, users }`
and `atlas.pull-request-status { sessionId, status, url }`. Only users allowed to see that session may receive them (role `viewer`
or `editor`, identity from Zitadel or Microsoft Entra ID via JwtBearer). There is no database and no broker; one process (scale-out
later with a SignalR backplane, not required now).

## What to add

1. **Registration without `AddTarol`**: e.g. `services.AddUiEvents("atlas", e => e.Event<SessionChanged>("session-changed")…)`
   (names are suggestions – choose what fits Tarol's conventions), usable on a plain `IServiceCollection`. Also usable together
   with `AddTarol`/`AddMessaging` in apps that have both: one hub, one set of rules, one `x-tarol-topics`.
2. **Typed event contracts defined in the backend**: a record per event, its topic name `<app>.<name>`, a version, source-generated
   JSON (the app's `JsonSerializerContext`), no reflection.
3. **Publishing from application code**: an injectable publisher, e.g. `IUiEvents.PublishAsync<T>(T data, string? key = null,
   CancellationToken ct = default)`. In-process straight to the hub's groups; returns when handed to SignalR. The message shape stays
   `PushedMessage` (`topic, id (UUIDv7), version, subject, time, sender = the application, data, revision?, position?`).
4. **Keyed topics** (per resource): subscribe to `atlas.session-changed` *for key* `<sessionId>`; publish with that key; group =
   tenant / topic / key. The key appears in `PushedMessage` (`subject` or a new `key` – decide and document). Clients that subscribe
   without a key: decide whether allowed (probably not for keyed topics).
5. **Authorization per subscribe, including the key**: the existing `ITopicAuthorizer` / rules extended so an app can decide with the
   user, the topic and the key (e.g. "may this user see session X?"), async, fail closed. Role-based rules as today for the simple
   cases.
6. **Optional presence** (nice to have, may be a later step): who is subscribed to a topic+key (user ids/names from claims), as an
   event the hub emits on join/leave, so an app can show "who is here". Say explicitly if you leave it out.
7. **OpenAPI `x-tarol-topics`**: these events appear like the forwarded contracts (topic, version, payload schema, keyed or not), so
   `tarol-codegen` generates them.
8. **Works with JwtBearer generally**, not only Zitadel: the hub's identity comes from `HttpContext.User`; the tenant claim is
   optional (single-tenant apps). Check that nothing in the hub requires Tarol's tenant or actor setup.

## Tests (prove each check fails when broken)

Unit tests for registration and validation; integration tests with a real Kestrel host and the SignalR .NET client
(`MessagePushClient`): publish → received by a subscriber of the same key, not by another key, not by an unauthorized user, typed
payload round trip, reconnect re-subscribes; an AOT smoke app with 0 IL warnings; the package's skill updated with the new API and
its common mistakes.

## Tarol-Svelte part

* `@clorat/tarol-client` push: `subscribe(topic, key, handler)` (or an options object), re-subscribe with the key after reconnect.
* `@clorat/tarol-codegen`: generate typed topics from `x-tarol-topics` for these events, including the key's presence.
* A small Svelte helper (in `tarol-svelte`) that turns a keyed topic into a store/rune, e.g. `liveEvents(topic, key)`, closing the
  subscription when the component is destroyed. Tests and the skill as the repository requires.

## Out of scope

Durable delivery, replay of missed events (clients re-read via REST after a reconnect), cross-process fan-out (backplane), web push
to closed apps.
