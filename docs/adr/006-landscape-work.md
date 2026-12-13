# ADR-006: What Atlas should do for the people who run, plan and review a landscape

* Status: **proposed** (2026-12-12); P-9 decided by the owner the same day: the network is built (§2.5), remote access
  as point-to-site VPN with grouped client networks; P-10 decided the same day: identity (E-24, §2.6), all three parts;
  P-11 decided further the same day: data (E-25) after continuity, environments (E-28) as a label per system only.
  P-1 … P-7 decided by the owner on 2026-12-13 as recommended ("implement your recommendations"); P-13 (devices, E-33)
  and P-14 (subsystems, E-34, named "Subsystem") decided by the owner the same day.
  This is a thinking phase about the product: what a person should be able to do, see and feel. Technical
  prerequisites (persistence, sign-in, framework work) are left out on purpose; they follow from the features the owner
  picks.
* Asked by the owner (2026-12-12): "what we need to easily manage a landscape, so that the tool is helpful for operations,
  planning and reviewing", meaning "from the final user experience, what the tool should do feature-wise".

## 1. Who uses it, and what for

| Person | Comes to the tool when… | Leaves happy when… |
|---|---|---|
| **Operator / on-call** | something is down, a host is patched tonight, a certificate warning arrived by mail | within a minute they know what is affected, whom to call and where the runbook is |
| **System owner** | they are asked to keep their systems' entries right, or a review is due | they see "my systems" on one page, fix what is wrong in place, and confirm the rest with one click |
| **Architect / planner** | a system is replaced, a framework reaches end of support, next year is planned | they can sketch the change, see what it touches, and show a timeline to others |
| **Security / ISMS** | the yearly review, an audit, a new protection-need rule | they get the state of reviews, the gaps and a report they can hand over |
| **Manager** | a budget round, a vendor renegotiation, a question from above | they get an overview in plain words and numbers, without learning the model |

Today the app serves the architect best: lists, a map and detail pages over the whole landscape
**[verified by reading]**. The other four start from a question ("what is mine?", "what breaks?", "what is due?"), and the
app makes them translate that question into list filters.

## 2. The experience, by job

### 2.1 Operations: answer in a minute

**E-1 "What is affected?" from anywhere.** On a host, a system, a component, a framework version, a vendor or a selection
of list rows, one button opens an **impact page**:
* what goes down with it, directly and down the chain;
* each affected system with its protection needs and owner, the most critical first;
* a mini map of the chain, and a sentence on top: "Patching host app-fra1-01 affects 4 systems, 2 of them with very high
  availability."
* a copy or share button, so the page can go into a change ticket or a chat.

**E-2 Contact card everywhere.** Wherever an item appears (list row, map box, detail page), its owner shows as a card:
name, team, how to reach them, on call. "Whom do I call?" is never a search.

**E-3 Runbooks and links where you need them.** Every system and component can carry links (runbook, monitoring
dashboard, logs, ticket queue, repository), shown as buttons at the top of its page and on the impact page. The question
"where do I look?" ends in the tool.

**E-4 The "Due" inbox.** One page, sorted by date: certificates expiring, credentials to rotate, framework and OS
versions running out of support, contracts whose notice period starts, reviews due. Each line says what, when, whose and
what to do ("Renew", "Rotate", "Plan migration"). The page filters by "mine", "my team" or everything, and by the next
30, 90 or 365 days. It is a to-do list, not alarms (D-22 stays: nothing turns red on its own).

**E-5 Notes on an item.** A short note pinned to an item ("Migration to new DB in Q2, don't touch config"), visible on
its page, in lists and on the map. It is the quick context people otherwise keep in chat.

### 2.2 Planning: sketch, see, share

**E-6 Plans (what-if).** A person starts a plan ("Replace CRM", "Move to new data centre") and changes the landscape
inside it without touching the real one: add the new system, move components to new hosts, retire the old system. The
plan shows:
* a **before/after map**, with new items green, removed ones struck through and moved ones with an arrow;
* the **impact** of the plan (E-1), including what still depends on what is removed;
* a **checklist** that the plan generates: "Re-point 3 links to new-crm", "Move 2 accounts", "Notify owners of 4
  systems".

Others can comment on a plan. When it is done, it is applied step by step or all at once, and every step lands in the
history.

**E-7 Roadmap.** A timeline (quarters across, systems down) with go-live, sunset and retirement dates, end of support of
the frameworks and OS versions in use, contract ends and plans (E-6). The timeline filters by team, system, protection
need or plan, and exports as a picture for slides. Dates that pass without the change show as overdue on the timeline.

**E-8 Lifecycle in place.** Moving a system from Planned to Live, or into Sunset, asks for the date and a short reason,
and offers what usually follows: "Sunset started. 3 systems still depend on it. Notify their owners? Add a retirement
date?"

**E-9 Compare.** Two points in time (or now against a plan) side by side: what was added, retired, moved, reclassified.
"What changed since last quarter's review?" becomes one page.

### 2.3 Review: confirm, don't re-enter

**E-10 My landscape.** A home page for a person: their systems, hosts, accounts and certificates, what is due for them
(E-4), the reviews waiting, recent changes by others to their items. It is the start page after sign-in.

**E-11 Review campaigns.** Security starts a campaign ("Yearly review 2027: all live systems", due 31 March). Every
owner gets their items as a checklist. Per item:
* the facts on one screen (owner, protection needs with reasons, components, hosts, vendors, dependencies);
* "Still right" with one click;
* or a fix in place, or a "Not mine" that hands it back.

Security sees the progress per team, who is late, and what changed during the review. Reclassifying protection needs is
part of it, with the reason required.

**E-12 Gaps as a to-do, not as findings.** "What is incomplete": systems without an owner, components without a host,
links without authentication, live systems on unsupported versions. Each is a named list with a count and a fix in
place: pick a host right in the row. It is framed as "help complete the landscape", sorted by importance (protection
needs), never as red errors (D-22).

**E-13 Reports.** One click per item or for the whole landscape: a system sheet, the inventory as a PDF or Excel file,
the review result per campaign, or the landscape "as of" a date. Each is a clean page made to print or attach, without
the app's chrome.

**E-14 Activity.** A landscape-wide feed: who changed what and when, filterable by person, team, system and period. Each
entry links to the item and to the before/after.

### 2.5 Network: as much as the questions need

The catalogue knows what talks to what (links, interfaces) and where it runs (hosts). It doesn't know *where* a host sits
in the network. The legacy app models zones with trust levels, VLANs, CIDRs, firewall rules, VPNs and remote access
(`docs/language/`) **[verified by reading]**. The questions people bring that need the network:

* **Operator:** "The VPN to the Munich site is down. What is affected?" "The firewall in the DMZ is patched. What loses
  its path?"
* **Security:** "What can reach the very-high database from outside, or from the guest network?" "Which links cross
  from a low-trust zone into a high one, and are they encrypted?" "Which firewall openings does this system need?"
* **Architect:** "We move this system to the new data centre. Which VLANs, which site links, which rules have to come
  along?"
* **Manager:** "Which sites depend on which line or VPN, and on which provider?"

What these questions need, from the user's side:

**E-20 Sites and site connections.** Sites (data centre, office, cloud region) with their address and provider. Between
sites are connections: site-to-site VPN, MPLS, a leased line or cloud interconnect, each with its provider (a vendor),
its bandwidth, whether it is redundant, and its contract. A host lives at a site. The impact page (E-1) works for a site
and for a site connection: "VPN Munich ↔ Frankfurt down: 3 systems lose their path, 1 with very high availability".

**E-21 Network segments.** Zones or VLANs with a trust level (untrusted, DMZ, internal, restricted), VLAN id and address
ranges. A host sits in one or more segments. Then:
* the landscape map gets a **network view**: segments as areas, hosts in them, and the links drawn across the
  boundaries they cross;
* a link that crosses from low to high trust, or into a restricted segment, is visible on the map and in the link list
  (a column "crosses", not a finding, D-22).

**E-21a Remote access: point-to-site VPN with client networks** (owner, 2026-12-12: "remote access is just instead of
site to site: point to site, with grouped client networks"). A remote-access VPN is a connection like a site-to-site one,
but its far end is a **client network**: a named group of clients (for example "Admins", "Field staff", "Partner X"),
each with its address pool, the gateway (site, segment) they arrive at, its authentication (MFA or not) and the
segments or systems it may reach. A client network behaves like a segment with its own trust level. So "who can reach
the very-high database from home?" is answered by the same paths, map and impact page as any other network question.

**E-22 Required openings, derived.** From links, interfaces and segments, the tool lists the firewall openings each link
needs: from, to, port, protocol, and the reason (the link). This is the legacy app's derivation. It answers the
architect's "which rules come along" and gives security something to compare with the real firewall, without the tool
managing firewall configuration.

**E-23 Exposure.** An interface is marked as reachable from the internet, partners or internal only. "What do we
expose?" becomes one list, and the impact page shows when an affected path starts outside.

**E-31 Network devices: firewalls, switches and how they are connected** (owner, 2026-12-13: "Firewall also if they act
as HA. Same switches, I guess core switches and 'normal', and how they are connected?"). A network device is a firewall, a
core switch or an access ("normal") switch, later also a wireless controller, VPN gateway or router: its vendor and
product, its operating system as a framework major (so end of support works), its site, management segment, patch window
and support contract. Devices form high-availability groups (an active/passive pair, active/active, a cluster, a switch
stack): "the firewall" a flow passes is often a pair. A firewall says which segments it separates, so the required
openings (E-22) name the firewall or HA pair a flow passes, and site connections and client networks name the firewall they
end on. Devices are connected (uplinks, port channels, stack and HA links, inter-site trunks), and a host names the switch
it hangs on: "what loses connectivity if core-sw-1 fails?" walks devices, hosts, components and systems. An HA pair whose
members share a patch window, or an access switch on a single uplink, is a column, not a finding.

**E-32 Wireless networks** (owner, 2026-12-13: "Yes, add wireless like your proposal"). An SSID with its purpose (corporate,
guest, IoT, production/OT), its security (WPA3- or WPA2-Enterprise through an identity provider, a shared password, or
open with a captive portal), the segment it drops into, the sites it is broadcast at, its trust level and its controller
(a wireless controller or a cloud vendor). It behaves like a client network for paths: "what can the guest Wi-Fi reach?",
"which SSIDs use a shared password?", "which wireless networks reach very-high data?". No access points, no RF planning.

**E-33 Devices: OT, printers and IoT** (owner, 2026-12-13: "I actually like devices. They are a hybrid of components and
hosts."). A PLC, an HMI, a data logger or sensor, a drive, a camera, a badge reader, a printer or an IoT device is the machine
and the thing that talks at once: it has a site (with floor or room), a segment and a patch window like a host, and
interfaces and links like a component. So it is neither a host with a component on it (double bookkeeping) nor a component
kind, but an item of its own. OT and IoT devices are **grouped**, not listed one by one ("Temperature loggers, hall 3, 120
units"); printers may be listed one by one, and a few special OT devices too. A device names its kind, vendor and model, its
firmware as a framework major (so end of support works), its quantity, the system it belongs to ("Production line 3
(SCADA)", "Printing") and its owner team. **Links start or end at a device** (Modbus 502, OPC UA 4840, BACnet 47808, Profinet,
IPP 631, SNMP), and everything that works along links works for devices: protection needs and recovery objectives inherited,
data carried, required openings, exposure, "what goes down" and "What is affected?". The questions: "What can reach the OT
segment?", "Which device groups run firmware past end of support?", "What stops if the SCADA server fails?", "Which
printers are on floor 2 in Munich?". A Devices list with tabs for OT, printers and IoT answers them; the map and the network
view draw a group as one box ("×120").

**Not proposed:**
* modelling the real firewall rule base, routing or IP address management (IPAM): tools like NetBox or the firewall's
  own manager do that better. Atlas links to them (E-3) and may import from them (E-17).

### 2.6 The application at the centre

The owner (2026-12-12): "at the end of the day we run applications, so everything we do should support those". Every
part of the model (hosts, network, accounts, certificates, vendors) exists because an application needs it. So the
question for each gap is: what does someone need to know to **run, change or answer for an application**? Read against
the model **[verified by reading `catalogue/model/*.tarol`]**:

| An application needs… | The model today | Gap |
|---|---|---|
| people to sign in to it | nothing: `Link.authentication` covers machine-to-machine calls, `Account.directory` is a free-text name | **E-24 identity** |
| to run somewhere | components on hosts, hosts in segments at sites | — (built) |
| to talk to others | links, interfaces, exposure, required openings | — (built) |
| technical identities and secrets | accounts, certificates | the directory is text, not an identity provider (E-24) |
| its data protected | C/I/A per system and component | **E-25 data**: what data it holds (personal data, special categories), where it is stored, retention |
| to survive a failure | availability need only | **E-26 continuity**: RTO and RPO, backup (what, where, how often, last restore test), the DR site (a site from §2.5), redundancy |
| to be watched | documentation links on systems | **E-27 operations**: monitoring, logging/SIEM, alerting, on-call, support hours, who patches what |
| more than one copy | nothing: the landscape is production only | **E-28 environments**: production, staging, test, development per system, with their own components, hosts and links. **Reduced by the owner (2026-12-12) to a label per system** (production, QA/test, development; catalogue D-34); copies with their own components and hosts are not built |
| to be paid for and allowed | vendor contracts | **E-29 licences and cost**: licences (kind, count, renewal), running cost per system |
| to serve the business | the system's owner and description | **E-30 business capabilities and processes**: what the business does with it, how many users, who they are (staff, customers, partners) |

**E-24 Identity providers and how people sign in** (asked by the owner).
* An **identity provider** is its own item: Active Directory (forest or domain), Entra ID (tenant), another IdP
  (Keycloak, Okta, Zitadel, ADFS), or the application's own user store. Each has its kind, owner, the site or cloud it
  runs in, whether it enforces MFA, and how it is federated with others (Entra connected to AD, an IdP trusting Entra).
* A system says **how its users sign in**: which identity provider, the protocol (OIDC, SAML, Kerberos/Windows
  integrated, LDAP bind, a local password), whether there is single sign-on and MFA, how users get there
  (provisioning: SCIM, AD groups, by hand), and who its users are (staff, customers, partners). The application's own
  user store is an identity provider of kind "local", so "which applications still have their own passwords?" is one
  list.
* Accounts (D-15) name their identity provider instead of a text directory, so "all service accounts in AD forest
  corp" and "everything that breaks if Entra is down" are answers, not searches.
* The impact page (E-1) works for an identity provider: "AD corp down: 14 systems can't sign users in, 22 service
  accounts fail".
* A client network's MFA (E-21a) names the identity provider that enforces it.

**E-34 Subsystems: a layer down inside a system** (owner, 2026-12-13: "At some point we need subsystems that lay a system
out into sub-parts … in the application context, a bit like a bounded context, basically a layer down. And the system is the
overarching one, where we also put processes in."). A subsystem is a bounded part of a system, like a bounded context: the
ERP's Finance, Logistics and HR, the Webshop's Catalogue, Checkout and Accounts. It has a name (unique in its system), an
owner, a description and a lifecycle; components belong to one subsystem of their system, and devices will too.
* A system's page groups its components by subsystem; a Subsystems list shows each with its system, components, strictest
  protection needs and owner; Components and Links filter by subsystem.
* On the map, a system's box holds its subsystems as boxes that collapse like a system does ("Finance +7"); a link between
  two subsystems of one system is drawn, links inside a collapsed subsystem are not.
* "What is affected?" and "what goes down" name the subsystem: "ERP / Finance".
* A subsystem has no protection needs of its own: it shows the strictest of its members, and the system's needs flow down
  as before. Business processes (E-30) will attach to the **system**, the overarching one, not to subsystems.

**E-30 Capabilities, processes and users: what the business does with its systems** (owner, 2026-12-13, with subsystems:
"the system is the overarching one, where we also put processes in"). Proposed, to be refined by P-20 … P-25:
* **A business process** ("Order to cash", "Payroll", "Pick and ship") is its own item: an owner team, its operating hours,
  protection needs (C/I/A) and recovery objectives (RTO, RPO) as the prototype's `process` has them, and the systems it runs
  on, each optionally narrowed to the subsystems it uses ("ERP / Finance").
* **A business capability** ("Sell online", "Manage stock", "Pay staff") is what the business is able to do: a name, an
  owner team, a description, and the processes that realise it. The systems that support a capability are those of its
  processes.
* **A user group** ("Call centre agents", "Online customers", "Partner support") has a kind (staff, customers, partners),
  a rough count and the systems it uses; "who uses this" is a column on a system, not a search.
* **The questions as lists and columns (D-22, no findings):** "which processes stop if X goes down" (the impact page names
  the processes of the affected systems, most critical first); "which systems support capability Y" (a capability's page
  and a column); "who uses this" (a system's user groups and the users they count); a process's needs beside the system's
  own ("Processes ask: High"), not a red flag.

### 2.4 Everyday ease

**E-15 Edit where you look.** Change a field right in a list row or on the detail page, without a separate form. Bulk
edit: select 12 components, "assign host" or "set owner" once.

**E-16 Add a system in one flow.** A guided "new system" flow: name, owner, protection needs (with help on what high and
very high mean), then its components, hosts, interfaces and who it talks to. At the end a preview of it on the map.

**E-17 Import from what people have.** Paste or upload a spreadsheet (hosts from an inventory, certificates from a
scanner), map its columns once, review the matches ("12 new, 30 updated, 3 unclear") and apply. Real landscapes start in
Excel.

**E-18 Ask in plain words.** The search box understands questions: "what runs on app-fra1-01", "systems of team
Payments", "what expires in March". It answers with the matching list, map or impact page. The query bar (M3) is the
engine; this is the friendly front.

**E-19 Notifications that respect people.** An opt-in weekly digest per person: what is due for me, what changed on my
items, reviews waiting. Nothing else, and no per-event spam.

## 3. What matters most

Not every feature is equal. Value for each kind of user, against the effort felt in the product:

| Feature | Operator | Owner | Architect | Security | Manager | Size |
|---|---|---|---|---|---|---|
| E-1 impact page | ●●● | ● | ●● | ●● | ● | S–M |
| E-2 contact cards | ●●● | ● | ● | ● | ● | S (needs owners as people/teams) |
| E-3 runbook links | ●●● | ● | | | | S |
| E-4 due inbox | ●● | ●●● | ● | ●● | ● | M |
| E-5 notes | ●● | ●● | ● | | | S |
| E-6 plans (what-if) | | ● | ●●● | ● | ●● | L |
| E-7 roadmap | | ● | ●●● | ● | ●●● | M |
| E-8 lifecycle in place | | ●● | ●● | | | S |
| E-9 compare | | ● | ●● | ●● | ● | M |
| E-10 my landscape | ● | ●●● | ● | | | M |
| E-11 review campaigns | | ●●● | | ●●● | ● | M–L |
| E-12 gaps to-do | | ●● | ● | ●●● | | S–M |
| E-13 reports | | ● | ● | ●●● | ●●● | M |
| E-14 activity | ● | ●● | ● | ●● | | S–M |
| E-15 edit in place, bulk | ● | ●●● | ●● | | | M |
| E-16 new system flow | | ●● | ●● | | | M |
| E-17 spreadsheet import | | ●● | ●●● | ● | | M–L |
| E-18 plain-words search | ●● | ● | ● | | ●● | M |
| E-19 weekly digest | | ●● | | ● | ● | S–M |
| E-20 sites, site connections | ●●● | | ●● | ● | ●● | M |
| E-21 network segments, network view | ●● | | ●● | ●●● | | M–L |
| E-22 required openings | ● | | ●●● | ●●● | | M |
| E-23 exposure | ● | | ● | ●●● | ● | S |
| E-21a point-to-site VPN, client networks | ● | | ● | ●●● | | M |
| E-24 identity providers, sign-in | ●●● | ●● | ●● | ●●● | ● | M |
| E-25 data held | | ●● | ● | ●●● | ● | M |
| E-26 continuity (RTO/RPO, backup, DR) | ●●● | ●● | ● | ●●● | ●● | M |
| E-27 operations (monitoring, patching, support) | ●●● | ●● | | ● | | S–M |
| E-28 environments (built as a label, D-34) | ●● | ● | ●●● | ● | | S |
| E-29 licences and cost | | ● | ● | | ●●● | M |
| E-30 capabilities, processes, users | | ● | ●● | ●● | ●●● | M |
| E-31 network devices, HA, switches and uplinks | ●●● | | ●● | ●● | | M–L |
| E-32 wireless networks | ● | | ● | ●●● | | S–M |
| E-33 devices: OT, printers, IoT | ●●● | ●● | ●● | ●●● | ● | M–L |
| E-34 subsystems | ●● | ●● | ●●● | ● | | M |

## 4. Proposed order

Three themes, each a usable whole before the next starts:

1. **"Answer in a minute" (operations):** E-1 impact page, E-2 contact cards, E-3 runbook links, E-5 notes. This is the
   quickest visible value, and it reuses the dependency logic of the map (M5).
2. **"Mine, and what is due" (owners):** E-10 my landscape, E-4 due inbox, E-15 edit in place and bulk, E-12 gaps
   to-do. This turns owners from people who are asked into people who keep their part right.
3. **"Plan and confirm" (architects and security):** E-7 roadmap with E-8, E-11 review campaigns, E-14 activity, E-13
   reports. Then E-6 plans and E-9 compare, the largest pieces.

**Network (E-20 … E-23)** fits after theme 1: sites and site connections first (they make the impact page answer
"the VPN is down"), then segments with the network view, exposure and required openings for security.

E-16, E-17, E-18 and E-19 fit in between wherever a theme needs them: E-17 before a real landscape is loaded, E-19 with
E-4.

Each feature is built like the hosts feature: one or two PRs, merged when green, deployed, with screenshots.

## 5. Questions for the owner

| # | Question | Options | Recommendation |
|---|---|---|---|
| P-1 | Who is the main user in the next months? | **decided (owner, 2026-12-13: "implement your recommendations")**: owners and operations | owners and operations: they make the data right and use it daily |
| P-2 | Start with which theme? | **decided (owner, 2026-12-13: "implement your recommendations")**: theme 1 (operations), then theme 2 (owners); theme 3 starts with the roadmap and reviews | 1, then 2 |
| P-3 | Due inbox and gaps under D-22 ("no findings") | **decided (owner, 2026-12-13: "implement your recommendations")**: due dates and gaps, as to-do lists without severity, badges or codes | due dates and gaps, framed as to-do lists |
| P-4 | Owners as people or teams | **decided (owner, 2026-12-13: "implement your recommendations")**: teams, with people as members | teams, with people as members |
| P-5 | Plans (what-if, E-6) | **decided (owner, 2026-12-13: "implement your recommendations")**: a roadmap with lifecycle dates first; plans (E-6) later | a roadmap first; plans when theme 3 is reached |
| P-6 | Review campaigns (E-11) | **decided (owner, 2026-12-13: "implement your recommendations")**: review campaigns per system first | per system first |
| P-7 | Spreadsheet import (E-17) | **decided (owner, 2026-12-13: "implement your recommendations")**: spreadsheet import early | early, if a real landscape is to be loaded soon |
| P-9 | How much network | **decided (owner, 2026-12-12): build it**: sites and site connections (E-20), segments and the network view (E-21), point-to-site VPN with client networks (E-21a), exposure (E-23), required openings (E-22); no firewall rule base, routing or IPAM | |
| P-10 | Identity (E-24) | **decided (owner, 2026-12-12): all three**: identity providers, how users sign in to each system, accounts and client networks tied to their provider | |
| P-11 | Which other application needs first (E-25 … E-30) | **partly decided (owner, 2026-12-12): continuity first** ("Also a session for surviving a failure, but start with RTO/RPO. Patch windows, I guess."): RTO/RPO (catalogue D-30), then patch windows; backups, the DR site and redundancy later. **Decided further the same day: data next, after continuity** ("Next would be data sensitivity, special compliance data with data retention, and a label if the system is prod, qa/test, dev."): E-25 data (classification, special categories, compliance regimes, retention) and E-28 reduced to a label per system (catalogue D-34). **Decided 2026-12-13 by the recommendation:** the rest of continuity (backups, the DR site, redundancy) and E-27 operations next; E-29 and E-30 stay open | continuity and operations first (they serve the operator), then data; environments last (largest, it multiplies the model) |
| P-12 | Network devices and wireless (E-31, E-32) | **decided (owner, 2026-12-13): build both**: firewalls also as HA groups, core and access switches and how they are connected, wireless networks as proposed; no access points or RF planning | |
| P-13 | OT devices, printers and IoT (E-33) | **decided (owner, 2026-12-13): devices, a hybrid of component and host**: "I actually like devices. They are a hybrid of components and hosts. We are in prototyping, so breaking changes are fine: better to work towards an ideal product and an ideal user experience." OT devices are grouped, not listed one by one ("Temperature loggers, hall 3, 120 units"); printers may be listed one by one; links start or end at a device (catalogue D-62, D-63) | |
| P-14 | Subsystems (E-34) and their name | **decided (owner, 2026-12-13)**: build them ("At some point we need subsystems that lay a system out into sub-parts … in the application context, a bit like a bounded context, basically a layer down. And the system is the overarching one, where we also put processes in."); the name: "ok, we go with Subsystem". Breaking changes are fine while prototyping ("better to work towards an ideal product and an ideal user experience"). Processes (E-30) attach to the system | |
| P-20 | Capabilities (E-30): a flat list or a map with levels? | a flat list; two levels (domain → capability, e.g. "Sales" → "Sell online"); any depth | **two levels**: a capability names an optional parent of the top level. Capability maps are drawn as L1 and L2 almost everywhere; deeper levels are rarely kept up to date. Depth can grow later without breaking the two levels |
| P-21 | Do a process's protection needs flow down to its systems? | yes, as the prototype does (the system's own needs are raised, a lower own need keeps a reason); shown only (a "Processes ask" column beside the system's own needs); no needs on processes | **shown first, flowing later**: a column "Processes ask" (the highest C/I/A, RTO and RPO of the system's processes) beside its own classification, with a filter for "asks more than recorded". Today every system is classified by hand (D-8); letting processes raise them silently would change many needs at once. Flowing down, as the prototype does, can follow once the processes are recorded and the differences reviewed |
| P-22 | Where does a process attach? | systems only; systems, optionally narrowed to subsystems; subsystems only | **systems, optionally narrowed to subsystems**, as the owner said: the system is the overarching level. "Order to cash" runs on the Webshop (Checkout), the ERP (Finance) and the Integration Platform; a process on a whole system names no subsystem |
| P-23 | When is a process stopped by an outage? | when any of its systems (or named subsystems) is affected; only when one marked "needed" is; never computed, only listed | **when any of them is affected**, with each system marked needed (default) or helpful: a process stops when a needed one goes down, and is "impaired" when only a helpful one does. The impact page lists the processes under the systems, most critical first |
| P-24 | User groups: their own items, or a count on each system? | own items (kind, rough count, team, the systems they use); a users count and kind per system; per sign-in (D-31) | **own items**: "Call centre agents, about 120" uses the CRM and the ERP; the same group on two systems is one fact, and a group's page answers "what do they need". Counts stay rough (a number, no ranges) |
| P-25 | Order of the steps | processes first; capabilities first; user groups first | **processes, then capabilities, then user groups**: processes answer the operator's "what stops" (theme 1); capabilities build on them; user groups are the smallest step |
| P-8 | Anything missing from this list that the tool must do? | | |
