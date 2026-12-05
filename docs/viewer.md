# Using the viewer

The web app at the server's address shows the landscape the server has loaded. It reloads by itself when the files change
(a folder is watched, a repository polled or told by webhook): zoom, selection and filters stay. Pictures in
[screenshots/](screenshots/) (written by `SCREENSHOTS=1 pnpm e2e screenshots` in `ui/`).

![Network view](screenshots/network.png)

## Views

| View | Shows | Level of detail |
|---|---|---|
| **Network** (`1`) | zones (VLANs, sites) with the elements in them, hosts with what runs on them, every connection | **Zones** (only zones), **Hosts** (elements, but nothing that runs on them), **All** |
| **Systems** (`2`) | one box per system (C4 style); click a box to open it: its parts and, as boxes, the systems they talk to; the breadcrumb goes back | **Overview**, **All** |
| **Servers** (`3`) | the machines that run things, and the firewall rules the connections between them need (**Needed rules**, with a CSV export) | **Zones**, **All** |
| **Locations** (`4`) | the hardware by where it stands: sites, buildings, floors, rooms and racks (`site`, `building` … in the model, `location` on an element), what runs on a machine folded into it, every connection between them; physical hardware without a location in its own box. **Down to** picks the deepest level drawn as a box (only sites, … down to racks); the hardware moves up into it | **Zones** (only locations), **Hosts**, **All** |
| **Apps** (`5`) | not a diagram: one app (system) as a page – what it is (owner, vendor, protection needs, processes), its parts with what they run on, zone, address and interfaces, every incoming, outgoing and internal connection with port, security and the firewall rule that allows it, its findings and risks. A part opens in the network diagram; **Open in the diagram** opens the system | – |

![Locations view: down to rooms](screenshots/locations.png)

![An app as a page](screenshots/apps.png)

Every line on an element starts and ends at a connector. It leaves at the **outbound** dot in the box's header and enters
at the **interface** it uses (the square at that interface's row, on the left, or on the right when the line comes from the
right); a connection without an interface, or with interfaces hidden, enters at the **inbound** square in the header. Zones
have no connectors.

A container's `−` / `+` button (or a double-click) collapses and opens it; a collapsed box shows how many parts it hides
(`+9`) and its connections are merged.

## Finding things

* **Search** (`/`): part of an element's id, name, technology, owner, tag or IP address (`10.0.130.10`), of a system's
  name (marks its parts), or of a zone's name, network as written (`10.0.130.0/24`) or VLAN (`vlan 120`). Matches are
  marked, the rest is dimmed. (A text match: `10.0.130` finds the addresses that contain it, not every address in a
  network.)
* **Select** a box or a line: the sidebar shows everything about it – protection needs and where they come from, facts,
  findings, interfaces with the rules that open them, connections, who has access, links. Links in the sidebar select
  the element they name.
* **Checks** (the ✖ ▲ ℹ ✓ counters, `c`): the findings, filterable by severity, with accepted ones on request; a click
  shows what a finding is about. `file:line` says where to fix it.
* **Risks** (`r`): the risk register with ratings, owners, acceptance and expiry; a click shows what a risk covers.
* **Vendors** (`v`, shown when the landscape has vendors): every vendor, supplier, SaaS provider, hoster and contractor
  with its roles, what it provides or supports, the contract (end, last day for notice, SLA), the data processing
  agreement and the contact; a contract that ends soon or a missing agreement is marked, and the button counts these
  findings. A click shows what the vendor provides or supports.
* **Attack surface** (`a`): what is reachable from the internet, with the number of hops on each box.

![The vendors](screenshots/vendors.png)

The sidebar of a system or element names its **vendor** and **support**; a click shows everything that vendor provides
or supports. A SaaS application without elements of its own (`system … { hosting saas }`) is drawn as one box in its zone
and selected like any element:

![A SaaS application](screenshots/saas.png)

## Panels on the left

* **Systems**: per system and business process its protection needs (C, I, A); **only** shows one system, the eye hides
  it; a click highlights it (or shows only its parts – *Display → Selecting a system shows only its parts*).
* **Access**: roles, profiles and VPN pools, and what they reach.
* **Cross**: cross-cutting aspects (backup, monitoring, SIEM, EDR …): what is covered, and the gaps.
* **Legend**: colours, line styles, zone trust levels, icons.

## Display

*Display* sets what the diagram draws; this browser remembers it. **simple** and **detailed** are the presets (the model's
`diagram { detail … }` is the default); the checkboxes change single parts: interfaces on boxes, port labels on lines,
cross-cutting badges, finding counters, isolate. **Colour by** kind, or by the protection need for confidentiality (C),
integrity (I) or availability (A). **Direction** right or down. **Export SVG** saves the current picture; **reset** goes back
to the model's default.

## Links

The address bar always describes what you see, so a link shows the same picture to someone else:

| Parameter | Meaning |
|---|---|
| `view=network\|systems\|servers\|locations` | the view |
| `page=apps&app=<system>` | the app page of a system |
| `view=locations&depth=site\|building\|floor\|rack` | the locations view, down to that level (default: room) |
| `focus=<system>` | the system opened in the systems view, or highlighted |
| `select=<id>` | the selected element (zoomed to) |
| `aspect=<id>` | the cross-cutting aspect shown |
| `q=<text>` | the search |
| `exposure=1` | attack surface on |
| `draft=<id>` | an edit session instead of `main` |

Example: `/?view=systems&focus=webshop&select=storefront`.

## Editing

With a login (the server has an identity provider) and a git repository as the source, the **Edit** panel on the left
lists the open edit sessions. Anyone may open one to look at it; people with the editor role change it. Setting it up:
[operating.md](operating.md#editing-and-pull-requests); the design: [ADR-003](adr/003-editing.md).

![Editing a session](screenshots/editing-session.png)

* **New edit session…** asks for a title and the reason of the change. Atlas creates a branch for it; everything you see is
  now the session's landscape, with its findings. The bar at the top shows the title, the number of changes, who is in the
  session (initials), and the pull request's status with a link once there is one. *Leave* goes back to `main`; the session
  stays open for later or for others.
* **Select** a box or a line: the sidebar starts with a form of what is *written* for it (not what it inherits: an element
  nested in a host shows no zone). Change a field and leave it (`Tab`, a click elsewhere): it is saved and committed at
  once. *More properties* has the ones not set yet; lists are comma-separated; a field with fixed values is a choice.
  Clearing a field removes the property.
* **＋ element / interface / connection / zone** adds one inside the selected item (an element in a zone gets `zone` set);
  **Delete** removes the item with everything in it. A line that bundles several connections has no form: change them in
  the code (each connection says where it is defined).
* **Several editors** can work in one session. Their changes appear for the others as soon as they are saved. If someone changed the field you are
  editing, your value is not saved and the field says what it is now.
* **Code** opens the session's files in an editor: completion (`Ctrl+Space`, or while typing), checks underlined as you
  type, hover for what a name is, `F12` or `Ctrl`/`Cmd`+click to go to a declaration. It saves 2 s after you stop typing
  (or `Ctrl`/`Cmd`+`S`). If someone changed the same file meanwhile, both changes are merged; only when you both changed
  the same lines does it show both versions to choose from. The `file:line` link above the form opens the item there. The editor loads only when it is opened (about 113 kB gzip).
* **Impact** compares the session with `main`: the change risk and why, what changed, new and resolved findings, newly
  exposed elements, firewall flows, protection needs and the affected systems with their owners.
* **Save / PR…** asks how to roll the change back and lets you raise the change risk (never lower it), shows the pull
  request as it will look, and opens it on GitHub or Azure DevOps. Later changes update it. When it is merged the session
  closes; **Discard** deletes the branch.

![The code editor](screenshots/editing-code.png)

![The impact of a session](screenshots/editing-impact.png)

## Keyboard

| Keys | Action |
|---|---|
| `/` | Search |
| `Esc` | Clear the selection, search and focus |
| `f` | Fit the diagram to the window |
| `+` `-` | Zoom in / out |
| arrows | Move the view |
| `1` `2` `3` `4` `5` | Network, systems, servers, locations view, apps |
| `a` | Attack surface on / off |
| `c` `r` `v` | Checks, risk register, vendors |
| `Tab`, `Enter` | Move between boxes, select one |
| `?` | All of this, in the app |

In the code editor the keys are text: the shortcuts above work outside it.

Every box and button is reachable with the keyboard and named for screen readers; the app passes axe-core's WCAG 2.1 AA
rules in its main states (`ui/e2e/a11y.spec.ts`).

## Large landscapes

The layout is automatic (ELK, in a web worker, so the page stays usable while it runs). Measured on a synthetic landscape of
500 elements and 2000 connections: about 2.3–3.3 s per layout in Chromium (`ui/e2e/perf.spec.ts`). Above 600 connections on
screen the viewer uses a quicker layout and draws port labels only on selected or highlighted lines; it says so at the
bottom right. What helps with big landscapes:

* start at **Zones** or **Hosts** and open what you need;
* **only** one system (Systems panel), or open it in the systems view;
* the Servers view for firewall questions.

## Browser

A current Chrome, Edge, Firefox or Safari (ES2022, web workers, `EventSource`). The app is about 83 kB (gzip) to start; the
layout engine (470 kB gzip) loads with the first diagram, the full icon set (104 kB gzip) only when a model uses an icon
that is not built in, the code editor (113 kB gzip) when it is opened.
