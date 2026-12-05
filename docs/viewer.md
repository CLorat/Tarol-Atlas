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
* **Attack surface** (`a`): what is reachable from the internet, with the number of hops on each box.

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
| `view=network\|systems\|servers` | the view |
| `focus=<system>` | the system opened in the systems view, or highlighted |
| `select=<id>` | the selected element (zoomed to) |
| `aspect=<id>` | the cross-cutting aspect shown |
| `q=<text>` | the search |
| `exposure=1` | attack surface on |

Example: `/?view=systems&focus=webshop&select=storefront`.

## Keyboard

| Keys | Action |
|---|---|
| `/` | Search |
| `Esc` | Clear the selection, search and focus |
| `f` | Fit the diagram to the window |
| `+` `-` | Zoom in / out |
| arrows | Move the view |
| `1` `2` `3` | Network, systems, servers view |
| `a` | Attack surface on / off |
| `c` `r` | Checks, risk register |
| `Tab`, `Enter` | Move between boxes, select one |
| `?` | All of this, in the app |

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

A current Chrome, Edge, Firefox or Safari (ES2022, web workers, `EventSource`). The app is about 70 kB (gzip) to start; the
layout engine (470 kB gzip) loads with the first diagram, the full icon set (104 kB gzip) only when a model uses an icon
that is not built in.
