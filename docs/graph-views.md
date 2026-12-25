# Graph views: a design (decided, D-103)

The owner, 2026-12-20: "I think a graph view is correct as next. But I want it to be useful, scrollable, zoomable and so
on … Design it first locally. I think we need multiple views and use all visible things that are useful. Also I think it
should be really well structured, like UE engine blueprints. For example process outputs are linked to process inputs, and
firewall is linked to port and so on. Also edges have information." And: "Also not one solution for every graph but
optimized for every graph. … I need screenshots, best case multiple options."

This page is the design asked for before any code: five views, each **laid out and drawn for its own graph**, with two or
three options each rendered on the seed data at 1440 px; the interactions; the library comparison with numbers; and the
questions for the owner (§6), first of all **which option per view**. It is built in Atlas first ("locally"); whether a
part becomes a Tarol-Svelte component is decided after the owner has used it (§7, upstream suggestion 86).

**The screenshots** are in [`docs/screenshots/graph/`](screenshots/graph) (on GitHub: the pull request's *Files* tab shows
them). They come from a working prototype on the real seed (`seed/organisation.json`), not from drawings: pan, zoom, Fit and
the minimap work in it; search, chips and *As list* are shown but not wired. Each has one edge picked to show its details
card. The prototype is in [`docs/design/graph-prototype`](design/graph-prototype) (`pnpm install`, `npx vite --port 4790`,
then `node shoot.cjs ../../screenshots/graph`).

## 1. What every view shares, and what each decides itself

Shared, because it is the same everywhere: the **canvas** (pan, zoom, Fit, minimap, keyboard, the details card next to a
picked edge, *As list*), and the parts it draws: a **node** (kind, name, a few facts, a link to its page), a **pin** (a
typed connection point: an input on the left, an output on the right, or a named port on the side it faces), an **edge**
(from pin to pin, with a label and details), a **group** (a framed region or a band that can collapse).

Decided **per view**, because the graphs differ (the owner: "optimized for every graph"):

| | Layout | Node | Pins | Edges | Groups |
|---|---|---|---|---|---|
| Process landscape | columns along the handovers, lanes by business area | card with its flows as pins | flows (receives, delivers) + *takes over / hands over* | curves, coloured by counterpart | lanes (area), outside left and right |
| Network topology | tiers from the uplinks (outside → firewall → core → servers) | faceplate, dark like the device | the ports, on the edge they face | straight runs, trunk thick, access thin | site, rack |
| Application and data flow | left to right along the interfaces | card per component | interfaces: protocol in, data out | coloured by data category, dashed if manual | technical system frames |
| Infrastructure dependency | layers down to the power supply | compact chip | typed by need: compute, network, storage, power | coloured by need | layer bands, redundant pairs boxed |
| Network plan | zones by trust | segment with what is in it | one per flow, named by its end | covered green, no rule red and dashed | zones; empty ones collapsed |

Each builder is a pure function from the generated list rows to its scene, unit-tested like `netplan.ts` and `topology.ts`;
each rule (which pins exist, which edges pair, where a node goes) gets a test that fails once on purpose.

## 2. The views and their options

Nothing new in the model is needed for any of them **[verified by reading]** `model/flow.tarol`, `business.tarol`,
`component.tarol`, `host.tarol`, `equipment.tarol`, `topology.tarol`, `network.tarol`, `firewall.tarol`, `wan.tarol`,
`vpn.tarol` and the lists in `ui/src/lib/api.ts`. Every screenshot below is 1440 × 900 at device scale 2 **[verified]**
(`shoot.cjs`, no console errors).

### 2.1 Process landscape: handovers and flows

What the graph is like: 15 processes, 10 deliveries with one cycle (returns from Regional distribution back to Inbound goods),
6 flows, most of them with an outside party; supporting processes deliver to many.

| Option | What it optimises for | Screenshot |
|---|---|---|
| **A · Swimlanes by business area** | who hands what to whom, blueprint style: each process a card whose **flows are pins** (*Receives* left, *Delivers* right) plus *takes over* / *hands over*; columns follow the handovers (the cycle is broken where it runs against the domains' order), lanes by area (management, core, supporting); parties left (*From outside*) and right (*To outside*). A supporting process's many handovers show as "hands over to 5 ▸" until it is picked. Picked: *Tour plans*, recorded by Dispatch only (dashed). | [processes-lanes.png](screenshots/graph/processes-lanes.png) |
| **B · Process map (value chain)** | the classic ISO picture for an auditor: management on top, one row per business domain with its value-creating processes, supporting at the bottom, customers' requirements left and deliveries right; arrows only between core processes, what the others deliver written on them. No pins. | [processes-chain.png](screenshots/graph/processes-chain.png) |
| **C · One process in focus** | everything about one process: the process as a large node with all its pins, what it receives from whom on the left, what it delivers to whom on the right (search picks the process, *2 steps* widens it). Picked: *Vehicle positions and driving times* from Webfleet. | [processes-focus.png](screenshots/graph/processes-focus.png) |

### 2.2 Network topology: ports and links

What the graph is like: few devices, many ports; a strict hierarchy (uplinks) with pairs for redundancy; the physical place
(rack) matters as much as the logical one.

| Option | What it optimises for | Screenshot |
|---|---|---|
| **A · Tiers top-down, faceplates** | the hierarchy: WAN providers and VPNs on top, then the firewall, the core pair, servers and equipment; each device a dark faceplate with **its ports as pins** on the edge they face (uplinks on top, downlinks below, the peer link on the side); trunks thick with "trunk · 5 VLANs", access thin with its VLAN. Picked: C-HAM-011, core switch 1 Te1/0/48 → firewall port1, its VLANs and its redundant partner. | [network-tiers.png](screenshots/graph/network-tiers.png) |
| **B · Racks, cables and power** | the physical view: each rack as it stands (firewall and switches on top, PDUs and UPS below), ports on the side facing the other rack, **network cables and power feeds** (dashed red, PSU A / B) between them. | [network-racks.png](screenshots/graph/network-racks.png) |
| **C · Left to right, one VLAN traced** | VLANs: the same devices as a blueprint left to right, ports on both sides; a VLAN picked (HAM-SRV, 20) lights up the links and devices that carry it, the rest fades. | [network-vlan.png](screenshots/graph/network-vlan.png) |

### 2.3 Application and data flow

What the graph is like: chains (sensor → gateway → server → store) inside technical systems, a few links between systems,
two manual handovers to customers; the data categories are what an auditor asks about.

| Option | What it optimises for | Screenshot |
|---|---|---|
| **A · Left to right, systems as frames** | the technical picture: components in their technical system's frame, columns along the interfaces, **pins per interface** labelled with protocol and port (in) and the data (out); edges coloured by data category, manual ones dashed, the outside parties in their own frame. Picked: *Driver app to TMS* with protocol, data (personal), purpose, owner and the firewall rule that allows it. | [data-systems.png](screenshots/graph/data-systems.png) |
| **B · One lane per data category** | GDPR and the record of processing: one lane per data category with whether it is personal and whose; in each lane the path that data takes, component to component (a component shows in every lane it handles). | [data-lanes.png](screenshots/graph/data-lanes.png) |
| **C · One data category traced** | option A with one category picked (*Proof of delivery*): the components and interfaces it passes stay, the rest fades. | [data-trace.png](screenshots/graph/data-trace.png) |

### 2.4 Infrastructure dependency

What the graph is like: deep (system → application → VM → cluster → server → network and storage → PDU → UPS), wide in the
middle (eight VMs), with pairs meant to cover each other.

| Option | What it optimises for | Screenshot |
|---|---|---|
| **A · Layers down to the power supply** | the whole stack at once: one band per layer, **pins typed by need** (runs on, network, storage, power) on each node's bottom edge, edges coloured by need, redundant pairs boxed; a technical system says how many processes need it. | [infra-layers.png](screenshots/graph/infra-layers.png) |
| **B · What stops if one item fails** | the question the stack is for: pick an item (here the UPS) and the tree to the right shows what stops (red) and what runs on its partner (amber), down to the technical systems and processes; the card counts them and says "no partner: a single point of failure". | [infra-impact.png](screenshots/graph/infra-impact.png) |

### 2.5 Network plan: zone to zone

What the graph is like: eight zones, few crossings, and the question is per pair of zones: is the flow allowed by a rule?

| Option | What it optimises for | Screenshot |
|---|---|---|
| **A · Zone matrix** | completeness: from-zone × to-zone by trust, each cell the flows with the rule that covers them, red where one has none, ▲ into higher trust. Picked: OT → Management, the monitoring gateway's MQTT without a rule. Not a node graph: here a matrix is the better picture. | [plan-matrix.png](screenshots/graph/plan-matrix.png) |
| **B · Zones by trust, segments inside** | the flows themselves: zones as columns from *Outside* to *very high*, zones without a crossing collapsed (▸); each segment lists its hosts and devices and has **a pin per crossing flow** named by its end; edges green with the rule's name, or red and dashed with "no rule". | [plan-zones.png](screenshots/graph/plan-zones.png) |

Not proposed now (could follow): the organigram as a graph (teams in teams, D-52), requirements → assets, roles' access to
applications and spaces. They are trees or matrices that lists already show well.

## 3. Interactions

| Need | How |
|---|---|
| Pan | drag the background; arrow keys when the canvas has focus; scroll bars' substitute: the minimap |
| Zoom | wheel or trackpad pinch (to the cursor), two-finger pinch on touch, `+` / `−` buttons and keys, **Fit** (`0`), zoom bounds 5 % … 400 % |
| Minimap | bottom right, the whole graph with the visible frame; drag the frame or click to jump |
| Search and focus | a search field over the nodes (name, kind); picking one centres it, selects it and dims what isn't connected |
| Filter by type | chips per node kind and edge type; a hidden kind drops its edges too |
| Group and collapse | per group (domain, system, site, rack, zone): a chevron collapses it to one node; *Collapse all* / *Expand all* |
| Layout | automatic on open (layered, left to right, pin order kept); **nudge**: drag a node, its edges follow; *Reset layout* |
| Click through | a node's name and a group's title link to the item's page; an edge's details panel links to its item (the flow, the interface, the link) |
| Details | hover an edge or a node: tooltip with label and two or three facts; click: the details panel (right side), which stays until closed or another item is picked |
| Keyboard | `Tab` into the canvas, then arrow keys move the focus to the nearest node in that direction, `Enter` opens its page, `Space` shows its details, `Escape` clears; every button has a key and a label |
| Accessible alternative | every view has **As list**: the same edges as a table (from, pin, to, pin, label, details), plus a link to the existing pages (Processes, Interfaces, Topology, Network plan) |
| Share a view | the view, its filters, collapsed groups and the focused node are in the URL hash (`#/graph/network?site=HAM&focus=…`) |

**Target:** pan and zoom at 60 frames a second with 600 nodes, first drawing under 150 ms at 600 nodes; measured in
Chromium on the CI machine (§4), not assumed.

## 4. Which libraries: measured

Compared on one synthetic blueprint graph (n nodes with 1 … 3 input and 1 … 3 output pins each, 1.5 n pin-to-pin edges):
building on Svelte with SVG or HTML ourselves, `@xyflow/svelte`, and the layout engines `elkjs` and `@dagrejs/dagre`. The
bench is in [`docs/measurements/graph-bench`](measurements/graph-bench) (`pnpm install`, `vite build`, `vite preview
--port 4789`, then `node frames.cjs`, `node layout.cjs`). Chromium 1440 × 900, headless; every timing is the **minimum of
5 runs**, each in a fresh page **[verified]**.

### 4.1 Bundle size (added to an app that already has Svelte)

Production build with Vite 8.4.0 and Svelte 5.59.2 (Atlas's versions), JS and CSS, minus a baseline that mounts an empty
Svelte component (13.4 KB gzip, 12.2 KB brotli) **[verified]**:

| Option | gzip | brotli | Licence | Runtime dependencies | Install scripts | Last release |
|---|---|---|---|---|---|---|
| Own renderer + own layered layout (bench, HTML nodes) | **+5.9 KB** | **+5.3 KB** | ours | none | none | — |
| `@xyflow/svelte` 2.1.0 (with minimap and controls) | +68.7 KB | +59.4 KB | MIT | `@xyflow/system`, d3-zoom, d3-drag, d3-selection, d3-transition, d3-interpolate, `@svelte-put/shortcut` | none **[verified]** | 2026-12-10 |
| `@dagrejs/dagre` 3.1.5 (layout only) | +15.5 KB | +14.1 KB | MIT | `@dagrejs/graphlib` | none | 2026-12-11 |
| `elkjs` 0.12.2 (layout only) | +436.9 KB | +333.4 KB | EPL-2.0 OR GPL-3.0-or-later | none | none | 2026-11-25 |

The own renderer will grow with the minimap, groups, search and keyboard support; I expect 15 … 20 KB gzip in all and will
measure it in each PR. The design prototype of §2 (all thirteen options, the canvas, minimap, details card and the seed
reader, unminified Svelte included) builds to 66.2 KB gzip **[verified]** `vite build` in `docs/design/graph-prototype`.

### 4.2 Drawing and interaction

| Nodes (DOM elements) | Own, SVG | Own, HTML nodes + SVG edges | `@xyflow/svelte` |
|---|---|---|---|
| **First drawing**, mount to painted: 100 | 27.0 ms | 25.8 ms | 93.9 ms |
| 300 | 50.4 ms | 53.7 ms | 203.1 ms |
| 600 | 87.5 ms | **83.2 ms** (6 839) | 400.4 ms (10 166) |
| 1 000 | 142.6 ms | **124.2 ms** | 587.9 ms |
| **Zoom**, 95th percentile frame while wheeling, 600 / 1 000 | 16.7 / **49.9 ms** | 16.8 / 16.8 ms | 16.7 / 16.7 ms |
| **Pan**, 95th percentile frame while dragging, 600 / 1 000 | 16.7 / 16.7 ms | 16.7 / 16.7 ms | 16.7 / 16.8 ms |

16.7 ms is one frame at 60 Hz: every option pans and zooms smoothly up to 600 nodes. At 1 000 a pure SVG drawing drops to
20 frames a second while zooming (the browser re-rasterises every text); HTML nodes under one CSS transform, as xyflow does
it, stay at 60. xyflow draws its first frame **4.8 times slower** than our own code at 600 nodes.

### 4.3 Layout

| Nodes | Own layered (bench, naive) | `@dagrejs/dagre` | `elkjs` (layered, ports fixed) |
|---|---|---|---|
| 100 | 0.9 ms | 55.3 ms | 257.2 ms |
| 300 | 2.5 ms | 185.7 ms | 558.7 ms |
| 600 | 4.0 ms | 734.8 ms | 924.6 ms |

Quality, 40 nodes: [own, naive](screenshots/graph/layout-own-naive.png), [dagre](screenshots/graph/layout-dagre.png),
[elkjs](screenshots/graph/layout-elk.png). elkjs is the tidiest: it knows ports, keeps their order and balances the
layers. dagre doesn't know pins at all (it lays out nodes, so edges cross at the pins). The bench's own layout is naive (all
sources in the first column, no centring); a proper one is the known Sugiyama steps (layers by longest path pulled toward
their targets, crossing reduction by barycentre **on pin positions**, then priority placement that straightens edges) in
roughly 300 lines, tested.

### 4.4 Recommendation

**Build it ourselves: Svelte, HTML nodes and SVG edges under one CSS transform, and a layout of its own for each view
(§2). No new runtime dependency.** The owner's "optimised for every graph" settles most of the layout question: every view
in §2 places its nodes by rules of its own (lanes and handover columns, tiers from the uplinks, racks, trust order, a
failure's reach), each a few dozen lines, which no general engine knows. A general layered layout is needed at most inside a
lane or a frame.

* xyflow would give minimap, controls, node dragging and selection for free, but costs +69 KB gzip (Atlas's whole app shell
  is far smaller than its own bundle), draws 4.8 × slower, brings its own CSS and seven packages; Tarol-Svelte rejected
  `bits-ui` for +25 KB per dialog for less (its `docs/migration/dependencies.md`). Pan and zoom, the part that is hard to get
  smooth, measured equal once nodes are HTML.
* elkjs lays out best but costs +437 KB gzip and almost a second at 600 nodes, and its licence (EPL-2.0 or GPL-3.0) touches
  Atlas's open licensing decision. dagre is light but ignores pins, which a blueprint is about.
* If our own layout turns out not good enough on real data, elkjs loaded **on demand** (only when *Tidy layout* is pressed,
  in a web worker) is the fallback; that would be a decision of its own, with its numbers.

## 5. Where it lives, and the plan

* One page per view under a new menu group **Diagrams**, each marked **Prototype** while the owner tries it (G-7).
  Since D-136 each is a tab of the page it draws (*Diagram* beside *Processes*); the pages keep the mark.
* `ui/src/lib/graph/`: the shared canvas (pan, zoom, minimap, groups, keyboard, details card, *As list*) and its parts,
  written as if it were a Tarol-Svelte component (knows nothing of Atlas, `--t-*` tokens, messages from the catalogue). Each
  view in its own file with its own layout and its builder from the lists.
* PRs, one usable step each, on the seed data, each with screenshots at 1440 px, e2e tests (pan, zoom, Fit, search,
  collapse, keyboard, click-through, *As list*), axe on the view, and its size and timings measured as in §4:
  1. **The canvas and the process landscape** in the chosen option.
  2. **Network topology**. 3. **Application and data flow**. 4. **Infrastructure dependency**. 5. **Network plan**.
  6. Upstream suggestion 86 extended with what a generic component needs (§7).
* An option not chosen now can come later as a second tab of the same view (the views share their data).

## 6. Questions for the owner

Answered 2026-12-20 ([D-103](decisions.md)): process landscape A with C as its detail view; network topology A;
application and data flow A and B; infrastructure dependency A, readable with far more items; network plan B. For every view:
edges in colours, and picking an item highlights what it depends on and what depends on it, the rest greyed. G-6 … G-10 as
recommended. The questions as they were asked:

* **G-1 Process landscape: which option?** A (swimlanes, flows as pins), B (process map) or C (one process in focus)?
  *Recommended: A as the view, C as what opens when a process is picked in A.*
* **G-2 Network topology: which option?** A (tiers, faceplates), B (racks, cables, power) or C (one VLAN traced)?
  *Recommended: A, with C's VLAN picker as a filter on it.*
* **G-3 Application and data flow: which option?** A (systems as frames), B (lanes per data category) or C (one category
  traced)? *Recommended: A, with C as its data-category filter; B later for the record of processing.*
* **G-4 Infrastructure dependency: which option?** A (layers) or B (what stops if one item fails)? *Recommended: B; A
  becomes too wide past a few dozen hosts.*
* **G-5 Network plan: which option?** A (matrix) or B (zones with segments)? *Recommended: A for the overview, a cell opening
  B for that pair of zones.* **Answered** (D-103, then D-112): A for the overview, each cell opening B for its pair of zones,
  as recommended.
* **G-6 Libraries.** Our own canvas and a layout per view, no new runtime dependency (§4.4)? *Recommended: yes.*
* **G-7 Menu and order.** A group **Diagrams**, one entry per view, marked *Prototype*; built in the order of §5?
  *Recommended: yes.*
* **G-8 Nudged positions.** A node dragged by hand stays in the browser, per person and view, with *Reset layout*?
  *Recommended: yes for the prototype; shared positions in the model only once a view is used as a document.*
* **G-9 Flows recorded on one side** (Tour plans, A in §2.1): drawn dashed only, or also a to-do on the overview?
  *Recommended: dashed only.*
* **G-10 Size of the target.** Smooth with 600 nodes, first drawing under 150 ms (§3)? *Recommended: yes; above 1 000 a view
  is filtered (site, domain, zone) rather than drawn whole.*

## 7. For upstream suggestion 86: what a Tarol-Svelte component would need

Written after the five views were built (GV1 … GV5, D-104 … D-109). Not one graph for everything (the owner): every view kept
its own builder and layout, and what they share is the **canvas**, `ui/src/lib/graph/` (`Canvas.svelte`, `EdgeList.svelte`,
`scene.ts`), which knows nothing of Atlas. A generic Tarol-Svelte component would be that canvas:

* **Data API:** `scene = { nodes, edges, groups, legend }` with positions given by the caller. A node: id, x, y, w, h, kind,
  title, sub, lines, href, shape (`card`, `chip`, `focus`, `faceplate`), tone, `padTop`, pins (id, label, side, at, type,
  hollow) and details (kind, title, rows, links). An edge: from and to as [node, pin], type, label, `labelAt`, dashed,
  route (`curve`, `loop`), quiet (drawn only while lit), summary and details. A group: frame or band, tone, collapsible and
  collapsed. A legend entry per edge type. Colours by type through `--graph-<type>` tokens, or a colour given as such.
* **Behaviour:** pan (drag, arrow keys), zoom (wheel, pinch, buttons, + and −), Fit (0) and a readable start, a minimap, a
  search over the nodes, legend chips that hide a type, the details card, nodes nudged by hand and kept per view in the
  browser with Reset layout, keyboard navigation between nodes (arrows, Space picks, Enter opens, Escape lets go), and a pick
  that lights up everything along the edges both ways (or one step) and greys the rest (`reach` in `scene.ts`).
* **Props and events:** `scene`, `label`, `storageKey`, `picked` (bindable), `ontoggle(group)`. What the views also wanted:
  `onopen(node)` instead of following `href`, snippets for a node's body and the details card, and the viewport and the
  collapsed groups bindable so an app can keep them in the URL.
* **The list alternative** (`EdgeList`): the same edges as a table, each end with its pin.
* **Measured:** the canvas with the five views and their texts adds about 26 KB gzip to Atlas (13.6 + 4.1 + 3.0 + 2.6 + 2.7,
  the canvas in the first); pan and zoom keep 60 frames a second at 600 nodes; the first drawing of 600 processes took 328 ms
  (D-104), 121 ms once the canvas draws only what is on screen (D-110), which a generic component should do too.

On the model side, `shows … as graph` (suggestion 86) could generate a builder's input (the lists it reads), but not its
layout: each of the five layouts uses rules of its own graph (lanes along handovers, tiers from uplinks, frames per system,
layers with folds, zones by trust).
