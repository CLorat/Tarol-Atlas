# Extension points

Atlas checks what the landscape files *intend*. Comparing it with what *is* (live status, inventory, alerts), authorising
users, and adding findings from other tools are out of scope for this version. This page fixes where those extensions plug
in, so they can be added without changing the language, the engine's findings or the API's shape. Sections 1–5 are
**[design]**: none of those interfaces exists in the code yet; the hooks they need are marked. Section 6 lists what exists
in the viewer today **[verified by reading]**.

## 1. `IStatusProvider` – live status

The prototype compared the landscape with GLPI (inventory), Prometheus (targets) and Alertmanager (alerts) in `status.ts`.
Its codes are reserved and treated as *not rated* by the engine, so a provider can report them unchanged:
`inventory-missing`, `inventory-ip-mismatch`, `inventory-inactive`, `inventory-stale`, `inventory-unmodelled`,
`monitoring-missing`, `monitoring-unmodelled`, `target-down`, `alert-firing`, `status-stale`, `profile-count`.

```csharp
namespace Tarol.Atlas.Server.Extensions;

/// <summary>Reads the live state of the landscape from an outside system.</summary>
public interface IStatusProvider
{
    /// <summary>A short name for the UI ("GLPI", "Prometheus").</summary>
    string Name { get; }

    /// <summary>Called after each analysis and every <c>Atlas:Status:Interval</c>; the result is cached with its age.</summary>
    Task<StatusReport> ReadAsync(Landscape landscape, CancellationToken cancellationToken);
}

public sealed record StatusReport(
    DateTimeOffset Taken,
    IReadOnlyList<Finding> Findings,                              // codes above, refs = element ids
    IReadOnlyDictionary<string, ElementStatus> Elements);         // per element id

public sealed record ElementStatus(string? Health, IReadOnlyList<OpsLink> Links, IReadOnlyDictionary<string, string> Facts);
```

* **Where it plugs in:** the server registers providers with DI (`services.AddSingleton<IStatusProvider, GlpiStatus>()`);
  `LandscapeStore` merges their findings into the snapshot's findings *after* `Checker.Analyze`, so risks can cover them
  (`RiskRules.ApplyRisks` runs on the merged list – hook: make it callable on its own).
* **Configuration:** the landscape's `integrations { … }` block already says where the systems are (URLs, label names,
  dashboards); tokens come from environment variables (`Atlas__Status__Glpi__Token`), never from the files.
* **CLI:** `atlas check --status <dir>` reads a status snapshot written by a provider (`atlas status sync`), as the prototype's
  `npm run sync` did; CI stays deterministic without it.

## 2. Findings sources

Other tools know things Atlas does not: a vulnerability scanner, a firewall config export, a CMDB audit.

```csharp
public interface IFindingSource
{
    string Name { get; }
    Task<IReadOnlyList<Finding>> FindAsync(AnalysisResult analysis, CancellationToken cancellationToken);
}
```

Findings keep the shape of `docs/language/findings.md`: a stable code (prefix it, `scanner-cve`), severity, message, refs to
element/rule ids. Rating and the risk register then apply to them like to the built-in codes. A file-based variant for CI:
`atlas check --findings extra.json` merges a JSON array of findings.

## 3. Element operations info

The viewer's sidebar shows an element's facts and links (`links`, the Grafana links from `integrations.grafana`). An
`IElementInfo` provider adds live facts (owner on call, last change ticket, backup age) per element:

```csharp
public interface IElementInfo
{
    Task<IReadOnlyList<InfoItem>> DescribeAsync(Element element, CancellationToken cancellationToken);
}

public sealed record InfoItem(string Label, string Value, Uri? Link, string? Severity);
```

API: `GET /api/elements/{id}/info` (not cached; the UI loads it when an element is selected).

## 4. `IAccessPolicy` – who may see what

Atlas has no login; it is meant to run behind a reverse proxy that authenticates (ADR-002). If parts of a landscape must be
hidden from some users, an access policy filters the snapshot per request:

```csharp
public interface IAccessPolicy
{
    /// <summary>The element, zone and system ids the user may see; null = everything.</summary>
    ValueTask<IReadOnlySet<string>?> VisibleAsync(ClaimsPrincipal user, Snapshot snapshot);
}
```

Hook: `AtlasApi.Cached` keys responses by path and query only; with a policy, the key must include the visible set.

## 5. Editing

Edits through the UI would become git commits on a branch (and a merge request), never a second source of truth – the
repository stays the landscape. The printer (`atlas format`) already writes canonical `.atlas` text, which keeps such
commits small.

## 6. Viewer: what can be changed today

* **Icons.** An `icon` in the model is any [Lucide](https://lucide.dev/icons) name or an image file next to the `.atlas` file
  (inlined by the server as a data URI). The names the viewer itself uses are in the main bundle (`BUILT_IN` in
  `ui/src/lib/view/icons.svelte.ts`); any other Lucide name loads the full set once, lazily. Default icons per element kind
  and zone trust: `KIND_ICON`, `TRUST_ICON` there.
* **Colours.** Per element kind (`KIND_COLOR`), zone trust (`TRUST_STYLE`) and connection type in `ui/src/lib/view/theme.ts`; system
  and aspect colours come from the model (`color`). Text in a status colour is darkened to 4.5:1 by `readable()`
  (`contrast.ts`), so a new colour stays readable as text without a second palette.
* **Layout engine.** `layout()` in `ui/src/lib/view/graph.ts` takes a `LayoutEngine` (`layout(graph: ElkNode):
  Promise<ElkNode>`): the app passes `WorkerLayout` (ELK in a web worker, `elk-engine.ts`), the tests the bundled ELK. A
  server-side layout or a cache would plug in there. The ELK options and the threshold for large diagrams
  (`LARGE_GRAPH_EDGES`) are next to it.
* **Theme.** The app runs inside Tarol-Svelte's `ThemeRoot` with `@clorat/tarol-design` tokens; its own styles are in
  `ui/src/app.css` and take the font and the focus colour from the tokens (`--t-font-sans`, `--t-color-focus`); the rest
  of the palette is still the prototype's.
* **Display presets.** `PRESETS` in `ui/src/lib/view/display.ts`; the model chooses the default (`diagram { detail … }`).
