# What comes next (proposal after step 5)

Steps 1 … 5 recorded ISO/IEC 27001 clauses 4 and 5 for the fictional company, business domain first (D-6): business areas
with their processes and the process landscape, issues, interested parties and their requirements, scopes with their
statement, policies, roles and the Due list. This is the proposal for the next steps, in ADR-007's order (§10), each one small
PR usable on its own. **It waits for the parent's go**, and for the owner's answers where a step names a question.

**Taken out (D-24):** issues (4.1) and named people are removed until the assets are settled; management roles lead teams,
approve policies and chair reviews. Issues come back before risk (step 14); who holds a role comes back later.

## Before more model: three small steps that make the first five usable

| # | What | Why now | Questions |
|---|---|---|---|
| 5a | **Scope approval**: a scope has a version, an approver and an approval day like a policy; changing what is in or out starts a new draft; the statement shows the version | ADR-007 Q-24, left out of step 4: "since when is FRA excluded, and who decided?" | Q-24 |
| 5b | **Persistence** (done, D-15): the Npgsql event store and read models instead of memory, a container image, the seed only into an empty store | everything is lost on a restart today (D-8); the test site can't move to this cycle without it | — |
| 5c | **Move the test site** to this cycle (done, D-16): Atlas with PostgreSQL at atlas.<domain> from `main`, the first cycle at legacy.<domain> from `legacy/v1` | the owner sees steps 1 … 5 | the parent |

## Then: from processes to assets (ADR-007 steps 6 … 10)

| # | What | Usable result | Questions |
|---|---|---|---|
| 6 | **Processes, the rest**: sub-processes (two levels), processes in scopes (a scope may narrow an area to some processes) | the scope statement names processes, not only areas | Q-12, Q-25 |
| 7 | **Assets and needs**: spaces and their needs (D-20), technical systems (typed as data) and their needs, with protection needs earned by the assets (D-21), requirements that apply to spaces, systems and their types (D-22), and protection needs set on each need instead of the process (D-23) are done; next, recurring checks with their interval in Due (F-gas leak checks, temperature mapping), what a technical system consists of (applications, IoT devices, …), operational roles with head counts (a role kind), devices and vehicles as further asset classes | "what does Line haul need, and who owns each piece?" | Q-1, Q-2, Q-5, Q-8 … Q-10, Q-21 |
| 8 | **Rooms** at sites (done as spaces, D-20) | the server room, the cold store as needed assets | — |
| 9 | **Physical assets and devices**, fleets by default, fitted in | "the telematics boxes in the trailers" | Q-3 |
| 10 | **What stops**: the impact of an outage over needs | "telematics down → Line haul impaired" | — |

## Then: requirements, risk and the rest of the ISMS

| # | What | Note |
|---|---|---|
| K2 | **Objectives, management reviews, communication** (6.2, 9.3, 7.4; done, D-18); 7.1 … 7.3 come with step 11 | the whitepaper's K2 |
| 11 | Trainings and qualifications (counts, expiries in Due); with them resources, competence and awareness (7.1 … 7.3) | Q-2, Q-14 |
| 12 | Import from CSV/XLSX | a real organisation can be loaded |
| 13 | **Regimes and requirements**: regimes with their clauses as data and processes under regimes are done (D-17); next, policies, roles and later assets meeting clauses (Q-19), ISO/IEC 27001 Annex A grouped after the DQS whitepaper's ISMS processes P1 … P14 (D-6), TAPA's sections from the owner's copy | by codes and our own short titles: the whitepaper's text is DQS's and is not copied |
| 14 | **Risk** (6.1): risks of the value-creating processes and the assets they need, impact measured on the process (the whitepaper's approach), treatment with due days | ADR-007 Q-22 put it after the issues; the processes and needs of steps 6 … 10 are what it needs |
| 15 | My area, reviews per owner team; reports and the activity feed | Q-15 |
| G | **GLPI** (D-44), Atlas leads with some read-back: 1a GLPI 12 for development and tests (`deploy/glpi`, `GlpiFixture`); 1b GLPI on the test VM at glpi.lorat.eu; 2 the mapping of Atlas's items to GLPI's ([docs/glpi-mapping.md](glpi-mapping.md), questions G-1 … G-9); 3 the sync, idempotent by the Atlas id, with a dry run and a to-do view of the differences (3a the client, 3b1 sites and spaces as Locations, D-47; 3b2 the other item types; 3c every 15 minutes and the read-back); 4 the fields GLPI needs that the owner wants in Atlas | steps 2 … 4 only on the owner's go |

## Questions for the owner that these steps need first

* ADR-007 Q-1 (words: asset, application), Q-2 (people: roles and counts), Q-3 (fleets), Q-4 (describe, link, check), Q-20
  (one organisation); the parent reports Q-1 … Q-4, Q-19 and Q-20 still open (#83).
* Whether persistence (5b) and the test site (5c) come before step 6, as proposed here.
* Whether the DQS structure (K1 … K4, P1 … P14) is to be used for the requirements catalogue (step 13), and in which form.

Roles as the backbone of access (the owner, 2026-12-16): the proposal and its open questions are in [roles.md](roles.md).
