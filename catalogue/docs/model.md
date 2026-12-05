# The domain model (milestone 1: apps)

Context `Landscape`, Tarol language v2. Status: **proposed**, checked with `tarol check` (no errors) **[verified]**, not yet
generated.

## Aggregates

| Aggregate | State | Lifecycle | Commands |
|---|---|---|---|
| **System** | name, owner?, description?, criticality, documentation links | Planned → Live → Retiring → Retired (Planned and Live may retire directly) | Plan, Rename, ChangeOwner, Describe, ChangeCriticality, PutLive, StartRetiring, Retire, Link/UnlinkDocumentation |
| **Component** | system, name, kind, description?, frameworks (framework + major), links | Active → Decommissioned | Add, Rename, Describe, ChangeKind, Move, Use/DropFramework, Add/Change/RemoveLink, Decommission |
| **Framework** | name, category, website?, majors (version + end of support?) | none | Register, Rename, AddMajor, SetEndOfSupport, RemoveMajor |

Roles: **Viewer** reads everything, **Editor** runs every command. Every command is an event with actor and time; the
history of an item is its stream, shown through Tarol.Audit (`AuditQuery { Target = id }`), wired in the host.

## Decisions

**D-1 A link is a record of the needing component, not its own aggregate.**
* The needing component's owner declares what it needs; one stream holds the component and its needs, so its history tells
  the whole story ("since March it also writes to the archive share").
* "One link per target and kind" is a guard inside one aggregate. As its own aggregate it would need a unique constraint
  across streams, which Tarol doesn't have yet.
* Decommissioning a component ends its needs with it; no orphan links.
* What a link loses: its own id. A link is addressed by (component, target, kind), which is also what the text format of
  milestone 3 and the server flows of milestone 2 need. If firewall rules later have to reference one link, that key is it.
* "Needed by" is read from the other components' links (a read model), not stored twice.

**D-2 Majors and links are record lists, not entities.** The language generates entity *creation* events; for an event on
an existing entity (`emits Major.SupportEndSet at input.major`) the generator emits no entity id **[verified by reading]**
(`emit.ts`, `Raise(new …)` ignores `at`; to be confirmed by a test in step 2). Record lists with `add` / `update … where` /
`remove … where` are proven by the rentals example, and their natural keys (major version; target + kind) are what users
reason in anyway.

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
address, framework major, or link (same target and kind: `AddLink` refuses, `UseFramework` is idempotent); an unknown
major or link in a change; a lifecycle step out of order; a reference to a system, component or framework that doesn't
exist (`reads … at input.x`: the pipeline loads it).

Reported (computed over the read models, application code):

| Code | Severity | When |
|---|---|---|
| `component-of-retired-system` | warning | an active component's system is retired |
| `component-of-retiring-system` | info | an active component's system is retiring |
| `link-to-retired` | warning | an active component needs a decommissioned component or one of a retired system |
| `link-to-retiring` | info | an active component of another system needs a component of a retiring system |
| `major-out-of-support` | warning | an active component uses a major past its end of support |
| `major-support-ending` | info | … within 180 days |
| `unknown-major` | error | a component uses a major its framework doesn't list |
| `unused-database`, `unused-share` | warning | an active database or share no active component needs |
| `database-without-engine` | info | a database uses no framework of category database engine |
| `self-link` | warning | a component needs itself (stop-gap until L-04) |
| `duplicate-name` | warning | two systems, or two components of one system, share a name (stop-gap until L-02) |

Expected on the seed: 2× component-of-retired-system, 3× component-of-retiring-system, 1× link-to-retired,
1× link-to-retiring, 12× major-out-of-support (as of 2026-12-05), 1× unused-share **[unverified]**: counted by hand.

## Upstream candidates (checked against the code; requests are written in step 2 when generation confirms them)

| # | Repo | Need | Check |
|---|---|---|---|
| L-01 | Tarol-Language | guards read a `reads` aggregate's fields (`guard: System.state != Retired`) | `reads` exists; the guard scope doesn't include it (`build.ts`) **[verified by reading]**; "reading another aggregate's fields" is listed as not yet in the language |
| L-02 | Tarol-Language + Tarol-Net | unique names (`unique name raises …`) | planned (`framework-changes.md` N-7); no `Unique` in Tarol-Net **[verified by reading]** |
| L-03 | Tarol-Language | record-list columns in a `list` (row JSON only, not sortable), so components come with their links and frameworks in one list | refused today: "a column holds one value"; Tarol-Net keeps non-scalars in the row's JSON **[verified by reading]** |
| L-04 | Tarol-Language | the aggregate's own id in expressions (refuse a self-link) | no such name in `typing.ts` **[verified by reading]** |
| L-05 | Tarol-Language | events on an existing entity (D-2) | to confirm by generating |
| S-01 | Tarol-Svelte | a generic list screen: filter, sort, CSV (its S-3 `AutoTable`) | open in Tarol-Language's `framework-changes.md` |
| S-02 | Tarol-Svelte | a generic graph component (boxes, nested boxes, rolled-up edges, ELK in a worker) | none in Tarol-Svelte yet; the prototype's viewer is the reference |
