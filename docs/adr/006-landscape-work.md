# ADR-006: What the landscape needs for operations, planning and review

* Status: **proposed** (2026-12-12). This is a thinking phase: nothing is built until the owner decides §6.
* Asked by the owner (2026-12-12): "what we need to easily manage a landscape, so that the tool is helpful for operations,
  planning and reviewing".
* Builds on: ADR-005 (one app, accepted), catalogue D-22 (no findings), D-23 (hosts), O-8 (saved views per browser),
  O-9 (data in memory).

## 1. Where the app stands

**What it records [verified by reading `catalogue/model/*.tarol` and `catalogue/docs/model.md`]:**

| Area | What the catalogue holds |
|---|---|
| Structure | systems (Planned → Live → Sunset → Retired, an owner, C/I/A, documentation links); components (a kind, a host, a vendor, frameworks with their major, an own assessment with a reason); interfaces; links (kind, purpose, authentication, account); hosts (a kind, an operating system as a framework major, an owner) |
| Technology | frameworks with majors and their end of support (D-4: databases, brokers and operating systems too) |
| Parties | vendors (roles, contract end, notice period, SLA, DPA, certifications) |
| Security | accounts (credential, rotation days, rotated on); certificates (expiry, renewal, where installed); protection needs inherited along links (D-11) |
| History | every change is an event with its actor and time; Tarol.Audit shows it per item and per system |

**How you can look at it:**
* lists with facet filters, the query bar, the URL state and saved views (M2, M3, M6);
* the landscape map, a system's context, and dependencies with isolate and n hops (M4, M5);
* global search, generated detail pages and CSV.

**What the app does not do (decided, or not built yet):**
* It reports nothing (D-22): no findings, no warnings, no checks beyond the guards that refuse an invalid change.
* Its data is in memory (O-9): every deploy starts again from the seed.
* It has two roles, Viewer and Editor, behind basic auth on the test site.
* It doesn't model business processes, zones and networks, firewall rules, people and teams, or dates for plans.

## 2. The three jobs

Each job is a set of questions a person brings to the tool. A tick means the app answers that question today
**[verified by reading the screens and lists]**.

### 2.1 Operations: "something is happening, or is due"

| Question | Today |
|---|---|
| Incident: X is down. What else breaks, and whom do I call? | ✓ partly: V3 dependencies show what needs X. The answer has no contact per component or system beyond `owner` (free text), and no runbook beyond documentation links |
| Maintenance: host H is patched tonight. What goes down with it? | ✓ partly: the host's page lists its components. Nothing shows what needs those components across systems, or which protection needs they carry |
| What is due in the next 30/90 days? (certificates expiring, credentials to rotate, framework majors out of support, contracts to give notice on) | ✗ the dates are in the lists, one list at a time, sortable. No "due" view across them, and no reminder (D-22) |
| Who owns this? Who is on call? | ✗ `owner` is free text on systems, hosts, accounts, certificates and vendors. There are no people or teams, so "everything team X owns" is a text search |
| Where is the runbook, monitoring, ticket queue? | ✓ partly: documentation links on systems only |

### 2.2 Planning: "what should the landscape look like later?"

| Question | Today |
|---|---|
| What is being retired, and what still depends on it? | ✓ partly: the Sunset tab. Dependants show on the map, but no list shows "still needed by others" |
| When? A plan has dates: go-live, sunset, decommission | ✗ the lifecycle has states but no dates |
| Which systems run on a framework major whose support ends before date D? Which hosts run an OS major past support? | ✓ partly: frameworks list majors with an end of support, and components and hosts name a major. The question "which of mine are affected by date D" means reading three lists |
| What if? A planned change (move a component, retire a system, replace a vendor) and its impact before it is done | ✗ the catalogue's changes are immediate commands. Atlas legacy had edit sessions and impact analysis (ADR-003), which ADR-005 dropped |
| A target picture: the landscape in a year | ✗ no notion of a planned state beyond `Planned` systems |

### 2.3 Review: "is the landscape still right, and who says so?"

| Question | Today |
|---|---|
| Is each system's data still correct? When was it last confirmed, and by whom? | ✗ the history shows changes, not confirmations. Nothing records "reviewed, still right" |
| Are the protection needs still right? (a yearly reclassification, an ISMS requirement) | ✗ the same: no review date, no reviewer |
| What changed in the last month, across the landscape? | ✓ partly: the history is per item or per system. No landscape-wide change log or filter by period or person |
| Gaps: a system without an owner, a component without a host, a link without authentication, a live system on an unsupported framework | ✗ by decision (D-22): no findings. Today a person can find each gap with a list filter, if they know which filter to use |
| A report for an auditor or management (a system's sheet, the inventory at a date) | ✓ partly: CSV per list. No report, no "as of" date |

## 3. What the jobs have in common

Five needs come back in all three jobs.

1. **Data that lasts.** Operations and review are worthless on data that vanishes with every deploy. O-9's "in memory" was
   right for prototyping. It is the first thing to change before anyone relies on the tool.
2. **People instead of text.** Owner, contact and on-call are the backbone of "whom do I call", "what is mine to review"
   and "who confirmed it". A `Team` (or `Person`) aggregate, referenced where `owner` is text today.
3. **Dates.** Due dates exist already (expiry, end of support, contract end, rotation). Planning needs dates on lifecycles,
   and review needs a "last reviewed" date per item.
4. **Work lists instead of findings.** D-22 says the catalogue does not judge. Operations and review still need "what is
   due" and "what is incomplete". The proposal is to keep D-22's spirit: no severity, no red badges, no codes. Lists with
   a clear question as their title ("Certificates expiring in 90 days", "Systems not reviewed this year") are queries a
   person opens, not warnings the app raises. Whether that stays inside D-22 is the owner's decision (P-3).
5. **Impact before change.** The dependency graph (M5) already answers "what needs X". Planning and maintenance need the
   same answer as a list, with protection needs and owners, for a set of items (a host, a system, a framework major).

## 4. Proposed features

Grouped by need. Each item names the model change, the UI and its size: S fits one PR, M fits two or three.

### F-1 Persistence (prerequisite)
PostgreSQL through Tarol-Net's Npgsql event store, on the staging VM, with a backup. The seed runs only on an empty
store. This reverses O-9 and is the owner's decision (P-1). **M**: host configuration, the compose file, a volume and
backup, and a deploy check that the data survives a redeploy.

### F-2 Teams and contacts
A `Team` aggregate: a name, members as text (until an identity provider is connected), a contact channel (mail, chat,
phone), on-call notes. Systems, hosts, accounts, certificates and vendors reference a team instead of (or next to) free-text
`owner`. The seed's owners become teams. Lists gain a team facet, and a team's page shows everything it owns.
**M** (the model and migration of the field; the UI).

### F-3 "Due" view across the landscape
One screen, "Due", over the next N days (30/90/365, in the URL):
* certificates by expiry;
* accounts by rotation (rotated on + rotation days);
* framework majors by end of support, with the components and hosts on them;
* vendor contracts by end minus notice period;
* (F-6) reviews by their due date.

Each row has its owner (F-2) and a link. This is a query, not a finding (P-3). Rollups the server already computes
(D-50) feed it where they can; what Tarol-Language can't express goes to upstream suggestions, not into UI code. **M**.

### F-4 Impact list
For any set of items (one component, a host, a system, a framework major, or the rows of a list), show what needs them,
transitively. Each row has its system, protection needs and owner team, and the whole can be exported. It uses the same
paths as V3 and D-11. A "What is affected?" button goes on a host's page, a system's page, a framework major and a list's
selection. **S–M**: the graph logic exists in `map/`; this is a list over it.

### F-5 Lifecycle dates and a roadmap
* Systems get planned dates: go-live, sunset start, retirement. Components get a decommission date, hosts a decommission
  date.
* A **Roadmap** screen shows a timeline per quarter: what goes live, what retires, what falls out of support (framework
  majors and OS majors on hosts, from the existing data). Past-due plans are visibly past due, but they are a list, not a
  finding.
* **M**: the model's dates, and a timeline component. Tarol-Svelte has none, so it goes to upstream suggestions first;
  until then the roadmap is a list grouped by quarter.

### F-6 Reviews (attestation)
* `ReviewSystem` (and later per host, account and vendor) records "reviewed, still right" with the reviewer, the date and
  an optional note, as an event, so it is in the history.
* A system has a review interval (default yearly; shorter for very high protection needs), so a review falls due. That
  feeds F-3 and a "Reviews" tab ("not reviewed in 12 months", "reviewed by me").
* Reclassifying the protection needs is a review with changes.
* **S–M**.

### F-7 Completeness lists
Named tabs or saved views shipped with the app, for the gaps listed in §2.3:
* live systems without an owner team;
* active components without a host;
* active links without authentication;
* components on a major past its end of support;
* hosts without an operating system.

Each is a filter on an existing list, so most need no model change, only list columns the server computes. A count per
tab gives an overview page ("Landscape health" is the wrong name under D-22; "Open questions" or "Gaps" is P-3's
choice). **S** per list. Whether they ship at all depends on P-3.

### F-8 Landscape-wide change log
The audit rows of all aggregates in one list, filterable by period, person, aggregate and system, with CSV export.
Tarol.Audit's `GET /api/history` already serves per-item queries; a landscape-wide query, if it lacks one, goes to Tarol-Net
upstream. **S–M**.

### F-9 Planned changes (later, larger)
A "change plan" that collects planned commands (move, retire, decommission, assign host) without running them, and shows
their impact (F-4) and the map with the plan applied. It runs them when approved. This brings back the useful part of
ADR-003 (edit sessions, impact) on the event model. It needs a framework concept (commands as data, a staged projection)
and is an upstream question for Tarol-Net first. **L**; not before F-1 … F-6.

### F-10 Reports
A system sheet (facts, C/I/A with reasons, components, hosts, dependencies, vendors, last review, history) as a printable
page, and the inventory "as of" a date from the event history. **M**; "as of" needs a projection at a point in time, which
is an upstream question for Tarol-Net.

### Not proposed now
* Zones, networks and firewall rules (ADR-005 O-5): the legacy app keeps them. They matter for security reviews, but not
  for the three jobs above, so they come after F-1 … F-7.
* Live status (monitoring, CMDB sync): this tool is the planned, documented landscape. Linking out (F-2's channels,
  documentation links per component) covers operations without becoming a monitoring tool.
* Business processes: wanted only if review must be per process (P-6).

## 5. Proposed order

| Step | Feature | Why here |
|---|---|---|
| N1 | F-1 persistence | everything else is worth little without it |
| N2 | F-2 teams | owners carry operations, review and the due view |
| N3 | F-4 impact list | biggest operations gain for the least work; it reuses M5 |
| N4 | F-3 due view | data exists already; needs F-2 for "whose" |
| N5 | F-6 reviews | makes the tool the place where a landscape is confirmed |
| N6 | F-7 gaps lists (if P-3 allows) | cheap once N2 … N5 exist |
| N7 | F-5 dates and roadmap | planning; needs a timeline upstream or a grouped list |
| N8 | F-8 change log | review |
| later | F-10 reports, F-9 planned changes | larger, and both need framework work first |

Each step is one PR or a few, merged when green and deployed, like ADR-005's steps. Every new check fails once on purpose,
and screenshots are retaken.

## 6. Questions for the owner

| # | Question | Options | Recommendation |
|---|---|---|---|
| P-1 | Persistence (reverses O-9) | stay in memory / PostgreSQL on the VM with a backup | PostgreSQL now: operations and review need data that survives a deploy |
| P-2 | Owners | free text as now / `Team` aggregate / `Person` and `Team` | `Team` first; people come with an identity provider |
| P-3 | Due and gap lists under D-22 | none (D-22 as is) / due dates only (F-3) / due dates and gap lists (F-3, F-7) as plain lists without severity | due dates and gap lists, as queries without severity, badges or codes |
| P-4 | Reviews | no / per system / per system, host, account, vendor | per system first, the interval by protection needs |
| P-5 | Planning depth | dates and a roadmap list (F-5) / also planned changes with impact (F-9) | dates and roadmap now; F-9 after a framework design |
| P-6 | Business processes | not modelled / modelled with C/I/A, RTO/RPO, inherited down to systems (as the prototype) | not now; reconsider if reviews must be per process |
| P-7 | Who uses the tool day to day | architects only / also operations (on call) / also management (reports) | decides priorities: operations → N3, N4 first; management → F-10 earlier |
| P-8 | Sign-in | basic auth as now / an identity provider (Zitadel or Entra, as legacy's ADR-003 auth) | an identity provider with N5, so a review records a real person |
