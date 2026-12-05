# ADR-003: Editing – roles, drafts on git branches, pull requests with an impact analysis, the code editor

* Status: proposed (2026-12-05)
* Decided by the owner (2026-12-05): one milestone with roles, editing in the viewer and a code editor; every edit is
  committed automatically to a branch, "Save / PR" is the explicit step and opens a pull request that carries an impact
  analysis (risk), a rollback plan and the reason; Zitadel in local development, Microsoft Entra ID in QA and production;
  pull requests on Azure DevOps and GitHub; CodeMirror 6 (or something as small that fits).
* Decided by the owner (2026-12-05): an editor **opens an edit session** before changing anything; opening it creates the
  branch and asks for the **reason of the change** right away.
* Decided by the owner (2026-12-05), answers to the open questions: with an identity provider nobody reads without
  logging in; several editors can work in the same edit session, like developers on one branch, and see each other's
  changes live (ideally through Tarol messaging); the change-risk rule of §3 is accepted; the session bar shows the pull
  request's status read-only with a link to it.
* Everything else below is a proposal of this ADR, marked **[proposal]** where the owner has not decided it.

## Context

Atlas reads a landscape from git and only reads (ADR-002). The repository is and stays the truth: reviewed, versioned,
checked in CI with `atlas check`. Editing must not create a second source of truth, must keep the files readable for people
who edit them by hand, and must let a reviewer see what a change does to the landscape before it is merged.

The language already has what editing needs: the parser keeps every statement with its position and its comments (full-line
and end-of-line), and the printer writes the canonical text back (`atlas format`). Tarol-Net has `Tarol.Security` (roles
mapped onto operations) and `Tarol.Security.Zitadel`; Tarol-Svelte has `@clorat/tarol-oidc` (PKCE, tokens in memory) with a
Zitadel preset. Neither has an Entra ID preset.

## Decision

### 1. Roles

| Role | May |
|---|---|
| `viewer` | everything the app does today: read, search, export |
| `editor` | in addition: drafts (create, edit, discard), Save / PR |

Without a login nobody is an editor. A deployment without an identity provider stays read-only and works as today, so the
example and a quick start need no IdP **[proposal]**. With an IdP every API call needs a token and the `viewer` role (or
`editor`) – nothing is readable anonymously (decided). Only `/health/*` stays open.

Roles come from the token, per provider:

| | Local development | QA and production |
|---|---|---|
| Identity provider | Zitadel (container, as in Tarol-Net's samples) | Microsoft Entra ID |
| Backend | `Tarol.Security.Zitadel` (project roles → `role` claims) | JwtBearer on the tenant's v2.0 issuer; app roles in the `roles` claim |
| Browser | `@clorat/tarol-oidc` with its `zitadel` preset | `@clorat/tarol-oidc` `createOidc` with Entra's endpoints and the API scope `api://<app>/.default` **[proposal]** |
| Role names | project roles `viewer`, `editor` | app roles `Atlas.Viewer`, `Atlas.Editor`, mapped by configuration |

Configuration: `Atlas:Auth:Provider` (`none` \| `zitadel` \| `entra`), the provider's settings (authority, project / tenant
and client ids) and `Atlas:Auth:Roles:{Viewer,Editor}` (the claim values). No secrets: the SPA is a public client (PKCE), the
API validates tokens. An Entra preset for `tarol-oidc` and a generic "JwtBearer with a role claim" helper for
`Tarol.Security` go to `docs/upstream-suggestions.md`; Atlas writes the small Entra part itself until then.

### 2. Edit sessions: every edit is a commit on the session's branch

An **edit session** (in the API: a *draft*) is opened explicitly with "Edit…". The dialog asks for:

* a **title** (short, becomes the pull request's title and the branch name: `atlas/edit/<user>/<slug-of-title>`), and
* the **reason** for the change (required; a ticket number is linked if it matches `Atlas:Git:TicketPattern`).

Opening it creates the branch from the branch Atlas follows (`main`) and a worktree in the server's data directory. The
first commit on the branch is an empty commit whose message is the title and the reason, so the reason is in git from the
start, not only in the pull request. The session bar shows the title; the reason can be refined until Save / PR.

* **Auto-save.** Every edit (a field in the sidebar, a node added in the graph, a file saved in the code editor) is applied
  to the draft's files, checked, committed and pushed. Commits are **[proposal]** batched: edits within 2 s become one commit,
  so typing in a field does not make a commit per key. Author = the user (name and e-mail from the token), committer = Atlas.
* **What the editor sees.** In a session the viewer shows the session's landscape and its findings, live, with a bar
  "*title* – n changes – who is in it – Save / PR – Discard". Viewers see `main`; they can open a session read-only.
* **Several editors in one session** (decided), like developers sharing a branch. Any editor can join an open session
  from the list. Edits are serialised per session on the server: each edit operation is applied to the latest state,
  checked, and committed with its author, so two editors never overwrite each other's files.
  * *Same field*: an edit carries the value it started from; if someone changed that field meanwhile, the edit is
    refused (`409`) with the new value, and the field shows "changed by *name*" instead of silently overwriting
    **[proposal]**.
  * *Code editor*: saving a file that someone changed meanwhile merges both changes (`git merge-file`, three-way); only a
    real conflict is shown, with both versions **[proposal]**. Simultaneous typing in one file (character by character,
    like Google Docs) is not part of this milestone.
  * *Presence*: the bar lists who is in the session; a file or element someone else is editing is marked.
* **Live updates** (decided: ideally Tarol messaging). Every applied edit is announced to everyone looking at the session
  (topic `atlas.session.<id>`, payload: revision, author, what changed); their viewer re-reads the changed parts and the
  code editor updates open files. Transport: `Tarol.Messaging.SignalR`'s authenticated hub if it can run without an event
  store and a message transport, which Atlas does not have **[verified by reading: not possible yet]**; otherwise the
  server-sent events Atlas already has (`/api/events`), extended per session, and the gap goes to the upstream
  suggestions. Checked by reading Tarol-Net (2026-12-05): the hub only forwards outbox contracts, so the gap is real; the
  owner has it added to Tarol in parallel ([prompt](../upstream/tarol-app-events.md)). Atlas starts with server-sent events
  behind an `ISessionNotifier` and switches when the Tarol feature is released. **Switched (2026-12-05):** Tarol
  0.1.0-preview.12 has application events (`AddUiEvents`); the sessions use the keyed topic `atlas.session-changed` and the
  hub's presence `atlas.session-presence` (docs/operating.md); the landscape's reload stream stays a server-sent event
  stream, because the hub needs a logged-in user (docs/upstream-suggestions.md §5).
* **Sessions** live until they are merged or discarded; an editor can be in several over time **[proposal]**.
* **When `main` moves**, the draft is rebased automatically if git can do it without conflicts; otherwise the bar shows the
  conflicting files and the code editor opens them with both versions **[proposal]**.
* A **folder source** (`Atlas:Source:Path`) cannot be edited: there is no branch to commit to. Editing needs
  `Atlas:Source:Repository`; a local repository (a path) works for development.

### 3. Save / PR

"Save / PR" is the only explicit step. It opens a dialog and then a pull request from the draft branch into `main`:

1. **Reason** – entered when the session was opened (§2), shown again here and editable.
2. **Impact analysis** – computed by the server, not written by hand: the landscape of `main` and of the draft are analysed
   and compared.
   * *What changed*: elements, connections, interfaces, firewall rules, zones, systems, processes, aspects, risks – added,
     removed, changed (field by field).
   * *Findings*: new and resolved findings, by severity; new errors are highlighted.
   * *Security*: changes in the attack surface (newly reachable from the internet, fewer hops), in the needed firewall flows
     (new rules needed, rules no longer needed), in protection needs (C, I, A) of elements and zones.
   * *Affected*: systems and business processes whose parts changed or whose protection needs changed, with their owners.
   * *Change risk*: low / medium / high / critical, from the above (rule **[proposal]**: critical if a new error finding or
     a new internet exposure of an element with a high need; high if firewall flows or protection needs change; medium if
     connections or elements of a critical system change; else low). The editor may raise it, not lower it.
3. **Rollback** – prefilled: "revert the merge commit of this pull request (`git revert -m 1 <merge>`)", plus anything the
   analysis knows must be undone outside the repository (firewall rules to remove again); editable.

The pull request's description holds all three (Markdown, same structure every time), the title is the editor's, the labels
carry the change risk. The impact analysis is also available while editing (a panel), so nobody meets it first in the dialog.

**Pull request hosts**: an `IPullRequestHost` with two implementations, **Azure DevOps** (Azure Repos REST API) and
**GitHub** (REST API); `Atlas:Editing:Host` = `azure-devops` \| `github` \| `none` (push the branch, show the analysis, the
request is opened by hand). Credentials of the host (a GitHub token, an Azure DevOps PAT) come from environment variables,
never from files. *Built (WP5):* the git push uses the source's git credential, not the host token (one place for git
credentials; a GitHub App or a service principal is not built). The repository is read from the source URL where possible.
The editor may raise the change risk (`Draft.RiskLowered` when lower than the analysis); the rollback lists the firewall flows
the change needs, which must be closed again outside the repository. Azure DevOps takes at most 4000 characters: the impact
section is shortened there, the rest of the description stays.

### 4. Editing in the viewer

* **Sidebar fields** become editable for editors: name, description, kind, tech, owner, tags, zone, systems, IPs, interfaces,
  connections, CIA, links. Each field is validated by the server (the same binder and checks as for files), errors appear
  at the field.
* **Graph**: "Add" (element, zone, system, connection) at the toolbar and on a box's context menu; draw a connection by
  dragging from a box to another; delete with confirmation; move an element to another zone by dropping it there **[proposal,
  later in the milestone]**. Positions are not stored: the layout stays automatic (ADR-001), `layout { … }` hints remain
  the way to steer it.
* All of these send **edit operations** to the server (`POST /api/drafts/{id}/edits`: set a property, add, remove, move),
  never file text. The server applies them to the node tree of the file that declares the item, prints that file with the
  printer and commits. New items go to the file where similar items are (the file of the zone, of the system …) or to a
  file the editor picks.

### 5. The code editor

* **CodeMirror 6** (MIT): modular, accessible, small enough to load only for editors (its own chunk; size measured before it is
  added, as the repository's rules require).
* A file view: the draft's files as a tree, the editor, diagnostics inline, Save = auto-save (debounced) as above.
* **Completion, diagnostics, hover and go-to-definition come from the server**, from the same parser, binder and checks as
  `atlas check` (`POST /api/drafts/{id}/language/{complete|check|hover|definition}`), so the editor never disagrees with CI.
  Highlighting runs in the browser (a small CodeMirror language for `.atlas`).
* The graph and the code editor show the same draft; an edit in one appears in the other after the next check.

### 6. Formatting and comments

The printer is the only writer. A file edited through Atlas is written in the canonical layout; comments (full-line and
end-of-line) are kept. If a file is not canonical, the first Atlas edit reformats it; the pull request says so. **[proposal]**
`atlas format --check` in the landscape repository's CI keeps files canonical, so diffs stay small. A round-trip test
(`print(parse(x)) == x` for canonical files, every construct) guards this.

### 7. API and caching

* `GET /api/…` reads `main` as today; `?draft=<id>` reads a draft (editor or the draft's owner).
* `POST /api/drafts` (title, reason: opens the session), `PATCH /api/drafts/{id}` (title, reason), `GET /api/drafts`, `DELETE /api/drafts/{id}`, `POST /api/drafts/{id}/edits`,
  `PUT /api/drafts/{id}/files/{path}`, `GET /api/drafts/{id}/impact`, `POST /api/drafts/{id}/pull-request`.
* Concurrency: every edit carries the draft's revision (`If-Match`); a stale one gets `412` and the UI reloads the draft.
* Server-sent events report draft changes to the editor's other tabs.

## Consequences

* Atlas becomes a writer: it needs push rights and, for pull requests, host credentials; both are secrets in the
  environment. The data directory holds worktrees (size grows with drafts; discarded drafts are removed).
* The read-only deployment (no IdP) keeps working unchanged.
* New dependencies: CodeMirror 6 packages (UI, editors only), no new backend package beyond Tarol's own security packages.
* Tests: Zitadel and a GitHub/Azure DevOps fake for integration tests; the pull request APIs are faked (no real
  repositories in tests); Entra is configured but not exercised in CI **[proposal]** (no test tenant).

## Pull request status

Who may merge stays in Azure DevOps / GitHub (branch policies). After Save / PR the session bar shows the pull request's
status read-only – open, approved, changes requested, merged, abandoned – with a link to it (decided). Atlas polls the host
(and takes its webhook where configured); a merged pull request closes the session, and `main` is re-read. Further edits
after Save / PR go on the same branch and update the pull request, including a refreshed impact analysis.
*Built (WP5):* polling every `Atlas:Editing:StatusInterval`; the hosts' webhooks are not taken yet. The status is the
reviewers' latest review on GitHub (one request for changes outweighs approvals) and the votes on Azure DevOps. An
**abandoned** pull request opens the session again (the edits stay; Save / PR opens a new pull request) rather than
discarding it, so nothing is lost by closing a request.
