# The domain model (milestone 1: apps)

Context `Landscape`, Tarol language v2. Status: **proposed**, checked with `tarol check` (no errors) **[verified]**, not yet
generated.

## Aggregates

| Aggregate | State | Lifecycle | Commands |
|---|---|---|---|
| **System** | name, owner?, description?, criticality, documentation links | Planned → Live → Retiring → Retired (Planned and Live may retire directly) | Plan, Rename, ChangeOwner, Describe, ChangeCriticality, PutLive, StartRetiring, Retire, Link/UnlinkDocumentation |
| **Component** | system, name, kind, description?, frameworks (framework + major) | Active → Decommissioned | Add, Rename, Describe, ChangeKind, Move, Use/DropFramework, Decommission |
| **Link** | source, target (components), kind, purpose?, protocol?; id derived from source + target + kind | New → Active ⇄ Removed | AddLink (finds or starts it by its key), ChangeLink, RemoveLink |
| **Framework** | name, category, website?, majors (version + end of support?) | none | Register, Rename, AddMajor, SetEndOfSupport, RemoveMajor |

Roles: **Viewer** reads everything, **Editor** runs every command. Every command is an event with actor and time; the
history of an item is its stream, shown through Tarol.Audit (`AuditQuery { Target = id }`), wired in the host.

## Decisions

**D-1 A link is its own aggregate, keyed by source, target and kind** (owner's decision, 2026-12-05, after weighing a value
object or an entity inside the component).
* No rule has to hold for a component and its links in one transaction: "no duplicate" is the key (`key source, target,
  kind` → `Id<Link>.Derive`: the same link is always the same stream), "not to itself" is a guard on the input, and "not
  to something retired" reads another aggregate either way. Small aggregates are the default, so the link stands alone.
* A list of links serves "what does it need" (filter source), "what needs it" (filter target), the users of a database or
  share and the system map's edges on the server, with today's language.
* Server flows (milestone 2) and firewall rules (later) can reference a link by its root id, as DDD wants.
* A removed link added again is the same stream, with its whole history.
* Costs: decommissioning a component doesn't remove its links (fan-out from one event to many streams, Tarol-Net N-8, is
  planned); until then they are findings (`link-of-decommissioned`). A component's history page merges two audit queries
  (the component's and its links').

**D-2 Majors are a record list, not entities.** The language generates entity *creation* events; for an event on
an existing entity (`emits Major.SupportEndSet at input.major`) the generator emits no entity id **[verified by reading]**
(`emit.ts`, `Raise(new …)` ignores `at`; to be confirmed by a test in step 2). Record lists with `add` / `update … where` /
`remove … where` are proven by the rentals example; a major has no life of its own and is named by its version.

**D-3 A component names a major by its version** (`.NET` + `"8"`), not by an id. Readable in lists and in the text format;
majors never get renamed. Whether the framework has that major is a finding (it can't be refused yet, see L-01).

**D-4 Database engines, brokers and (in milestone 2) operating systems are frameworks** with a category. A database's
"engine + major version" is the framework major it uses (`PostgreSQL 16`), so "who is still on PostgreSQL 12?" and the
end-of-support finding work the same for every technology.

**D-5 Retiring is not refused by what depends on it.** A system retires even while components still need it; the
dependants are reported. Refusing would need reading other aggregates in a decision, and in practice the retirement date
is decided first and the findings drive the clean-up.

**D-6 Tenancy is Tarol's default (per tenant):** one tenant per organisation.

## Invariants (refused) and findings (reported)

Refused, inside one aggregate: a change to a retired system or a decommissioned component; a duplicate documentation
address or framework major (`UseFramework` again is no change); an active link added again (`LinkState.NotAllowed`); a
link from a component to itself; a change to a removed link; an unknown major; a lifecycle step out of order; a reference
to a system, component or framework that doesn't exist (`reads … at input.x`: the pipeline loads it).

Reported (computed over the read models, application code):

| Code | Severity | When |
|---|---|---|
| `component-of-retired-system` | warning | an active component's system is retired |
| `component-of-retiring-system` | info | an active component's system is retiring |
| `link-to-retired` | warning | an active component needs a decommissioned component or one of a retired system |
| `link-of-decommissioned` | warning | an active link's source is decommissioned (until N-8 removes them) |
| `link-to-retiring` | info | an active component of another system needs a component of a retiring system |
| `major-out-of-support` | warning | an active component uses a major past its end of support |
| `major-support-ending` | info | … within 180 days |
| `unknown-major` | error | a component uses a major its framework doesn't list |
| `unused-database`, `unused-share` | warning | an active database or share no active component needs |
| `database-without-engine` | info | a database uses no framework of category database engine |
| `duplicate-name` | warning | two systems, or two components of one system, share a name (stop-gap until L-02) |

Expected on the seed: 2× component-of-retired-system, 3× component-of-retiring-system, 1× link-to-retired,
1× link-to-retiring, 12× major-out-of-support (as of 2026-12-05), 1× unused-share **[unverified]**: counted by hand.

## Upstream candidates (checked against the code; requests are written in step 2 when generation confirms them)

| # | Repo | Need | Check |
|---|---|---|---|
| L-01 | Tarol-Language | guards read a `reads` aggregate's fields (`guard: System.state != Retired`) | `reads` exists; the guard scope doesn't include it (`build.ts`) **[verified by reading]**; "reading another aggregate's fields" is listed as not yet in the language |
| L-02 | Tarol-Language + Tarol-Net | unique names (`unique name raises …`) | planned (`framework-changes.md` N-7); no `Unique` in Tarol-Net **[verified by reading]** |
| L-03 | Tarol-Language | an aggregate reference in a list row is a `Guid` column (filter `source`, `target`, `system`) | the row gets `Id<Component>`, which Tarol.Queries maps to no column (`Discovery.Column`), so it stays in the JSON and the filter can't work **[verified by reading]** |
| L-04 | Tarol-Language (or Tarol-Net `IdPart`) | an enum in a key (`key source, target, kind`) | the generator writes `Id<Link>.Derive("link", source.Value, target.Value, kind)`; `IdPart` converts Guid, string, int, long, DateOnly, no enum: won't compile **[verified by reading]**. The enum's name, not its number, keeps ids stable when members are reordered |
| L-05 | Tarol-Language | `then emits Added` in a test resolves to another aggregate's event of the same name; `tarol check` passes, `generate` crashes | reproduced with Link.Added and Component.Added **[verified]**; Link's events are named `LinkAdded` … meanwhile |
| L-06 | Tarol-Language | the frameworks a component uses as a list column (Tarol-Net has array columns with set filters), for "frameworks by major" | refused today: "a column holds one value" **[verified by reading]** |
| N-8 | Tarol-Net + Tarol-Language | fan-out: `Component.Decommissioned` removes its links | planned in `framework-changes.md` |
| S-01 | Tarol-Svelte | a generic list screen: filter, sort, CSV (its S-3 `AutoTable`) | open in Tarol-Language's `framework-changes.md` |
| S-02 | Tarol-Svelte | a generic graph component (boxes, nested boxes, rolled-up edges, ELK in a worker) | none in Tarol-Svelte yet; the prototype's viewer is the reference |
