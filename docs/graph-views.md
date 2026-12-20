# Graph views: a design (proposal, in review)

The owner, 2026-12-20: "I think a graph view is correct as next. But I want it to be useful, scrollable, zoomable and so
on … Design it first locally. I think we need multiple views and use all visible things that are useful. Also I think it
should be really well structured, like UE engine blueprints. For example process outputs are linked to process inputs, and
firewall is linked to port and so on. Also edges have information."

This page is the design asked for before any code: the views, the node, pin and edge model of each mapped to what Atlas
already holds, the interactions, the library comparison with numbers, and the questions G-1 … G-6 for the owner. It is
built in Atlas first ("locally"); whether it becomes a Tarol-Svelte component is decided after the owner has used it
(upstream suggestion 86 gets what a generic component would need, §7).

## 1. One shape for every view: nodes, pins, edges, groups

Like a blueprint editor, every view draws the same four things; only the builder that maps Atlas's lists onto them differs.

```
            ┌──────────────────────────────┐                ┌──────────────────────────────┐
 Retail ───►● Transport orders    Tour plans●──────────────►● Tour plans  Proof of delivery●───► Retail
 customers  │ Vehicle positions   Freight   ●───► Transporeon│ (from Dispatch)              │     customers
 Webfleet ─►●                     offers    │               │                              │
            │ DISPATCH        Core · Transport              │ REGIONAL DISTRIBUTION        │
            └──────────────────────────────┘                └──────────────────────────────┘
               inputs on the left ●            outputs on the right ●     edge: "Tour plans"
                                                                          · Orders and tours · through TMS core, Driver app backend
```

| Part | What it is | Shown as |
|---|---|---|
| **Node** | one item of a list (a process, an application, a switch, a zone), with its kind, its name, a few badges (state, protection level, owner team) and a link to its page | a card: header with kind icon and name, pins below |
| **Pin** | a typed connection point of a node: an **input** (left), an **output** (right), or a **port** (a named physical port, either side); its type sets its colour and which pins may be wired | a dot with its label; a pin no edge uses is drawn hollow |
| **Edge** | one relation between two pins (a flow, an interface, a cable, a dependency), with a **label** and **details** | a curve from pin to pin, coloured by type; label at its middle; hover shows a tooltip, click opens the details panel |
| **Group** | what nodes belong to (a business domain, a technical system, a site, a rack, a zone), nested | a framed region with a title; **collapsed**, it becomes one node whose pins are the edges that leave it |

The data shape (TypeScript, in the app; §7 for the generic version):

```ts
interface GraphNode { id: string; kind: string; label: string; href: string | null; group: string | null;
                      badges: Badge[]; inputs: Pin[]; outputs: Pin[] }
interface Pin       { id: string; label: string; type: string }          // type: 'flow', 'power', 'network', 'port' …
interface GraphEdge { id: string; from: { node: string; pin: string }; to: { node: string; pin: string };
                      type: string; label: string; details: [label: string, value: string][]; href: string | null }
interface GraphGroup { id: string; label: string; parent: string | null; href: string | null }
```

Each builder is a pure function from the generated list rows to `{ nodes, edges, groups }`, unit-tested like
`netplan.ts` and `topology.ts` are, and each of its rules (which pins exist, which edges pair) gets a test that fails once
on purpose.

## 2. The views

Five views, each from lists the model already has; nothing new in the model is needed for any of them **[verified by
reading]** `model/flow.tarol`, `business.tarol`, `component.tarol`, `host.tarol`, `equipment.tarol`, `topology.tarol`,
`network.tarol`, `firewall.tarol`, `wan.tarol`, `vpn.tarol` and the lists in `ui/src/lib/api.ts`.

### 2.1 Process landscape: handovers and flows

* **Nodes:** business processes (`BusinessProcesses`), grouped by business domain and subdomain like the landscape page
  (collapse a domain to one node); interested parties and vendors that flows name, as **source and sink nodes** on the left
  and right borders.
* **Pins:** each `ProcessFlow` of a process is a pin: *Receives* on the left, *Delivers* on the right, labelled by its
  subject (`Transport orders`, `Tour plans`). One more pin on each side, *hands over* / *takes over*, for the deliveries
  (D-89, `deliversTo`) that no flow details.
* **Edges:** a *Delivers* flow of P naming process Q is wired to Q's *Receives* flow naming P with the same subject (case
  ignored); without one it ends at Q's *takes over* pin, drawn dashed ("recorded on Dispatch's side only"). A flow with a
  party or a vendor is wired to that node. A delivery without a flow connects *hands over* to *takes over*.
  **Label:** the subject. **Details:** direction, data categories carried, applications it goes through, description, both
  processes' pages, state.
* **Seed:** 15 processes, 6 flows, 10 deliveries, 10 parties, 13 vendors **[verified]** `seed/organisation.json`.

### 2.2 Application and data flow

* **Nodes:** applications, data stores, devices and external systems (an interface's `fromExternal` / `toExternal`
  names), grouped by their technical system and its parts.
* **Pins:** each interface is an output pin on its source and an input pin on its target, labelled by its protocol and
  ports (`MQTT over TLS · 8883/tcp`); manual interfaces (file transfer, e-mail, paper) as pins of their own type.
* **Edges:** the interfaces. **Label:** the interface's name. **Details:** kind, protocol, ports, purpose, data categories,
  how often, performed by, owner team.
* **Overlays:** pick a **data category** (`Proof of delivery`) and only the edges carrying it stay bright, with the
  applications and stores it passes; pick a **process flow** and the applications it goes "through" light up.
* **Seed:** 5 applications, 5 data stores, 6 devices, 12 interfaces, 2 external systems.

### 2.3 Infrastructure dependency

* **Nodes**, from left to right: processes → applications and data stores → virtual machines and container platforms →
  clusters and physical servers → network, SAN and power equipment (PDU → UPS); cloud hosts end at their provider.
  Grouped by site and rack (space), or by technical system.
* **Pins** typed by what flows: *runs on* (compute), *power*, *network*, *storage* (the equipment's derived `supplies`,
  D-74), *member of* (cluster).
* **Edges:** a process's need of an application (`Needs`), an application's or store's hosts, a host's `runsOn` and
  `memberOf`, a host's or equipment's `dependsOn`. Partners (`redundantWith`, D-75) are drawn as a double line between two
  nodes, so a dependency without one stands out. **Details:** the relation, both items, the protection a host earns
  (`HostProtection`).
* **Seed:** 13 hosts, 7 pieces of equipment with 7 dependency sets, 5 applications on 6 host sets.

### 2.4 Network topology

* **Nodes:** network equipment (switch, router, firewall, load balancer), hosts and devices with a link; grouped by site
  and rack (space), as the page *Topology* (D-96) computes it.
* **Pins are the ports** (`fromPort`, `toPort`: `Te1/0/48`, `port1`, `vmnic0`), sorted naturally; a port with no name gets
  one pin per link. A firewall shows its ports, and each port the VLANs its link carries.
* **Edges:** network links. **Label:** speed (`10 Gbit/s`). **Details:** mode (access or trunk), the VLANs carried with
  their ids (`HAM-SRV (20)`), purpose (uplink, peer, edge), the link it is redundant with, description. Colour by purpose;
  a redundant pair drawn as two parallel lines. WAN links end at a provider node; VPNs as dashed tunnels between gateways.
* **Seed:** 7 links at HAM between two core switches, the firewall, the UPS's management port and two ESX hosts.

### 2.5 Network plan: zone to zone

* **Nodes:** the network zones and *Outside*, sorted by trust (D-99), each a group that opens to its segments.
* **Pins:** per zone, one input and one output pin per zone it talks to (collapsed), or per segment (expanded).
* **Edges:** the required flows crossing zones, aggregated per pair (`3 flows`), from `netplan.ts`; colour by coverage
  against the firewall rules (D-100): **allowed by a rule**, **no rule** (red, the label says "no rule"), **into higher
  trust** (heavier line). **Details:** the interfaces behind it with protocol and ports, and the rule names with their
  firewall.
* **Seed:** 6 zones, 7 segments, 6 rules.

Not proposed now (could follow): the organigram as a graph (teams in teams, D-52), requirements → assets, the access of
roles to applications and spaces. They are trees or matrices, which lists already show well.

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
measure it in each PR.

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

**Build it ourselves: Svelte, HTML nodes and SVG edges under one CSS transform, and our own layered layout. No new
runtime dependency.**

* xyflow would give minimap, controls, node dragging and selection for free, but costs +69 KB gzip (Atlas's whole app shell
  is far smaller than its own bundle), draws 4.8 × slower, brings its own CSS and seven packages; Tarol-Svelte rejected
  `bits-ui` for +25 KB per dialog for less (its `docs/migration/dependencies.md`). Pan and zoom, the part that is hard to get
  smooth, measured equal once nodes are HTML.
* elkjs lays out best but costs +437 KB gzip and almost a second at 600 nodes, and its licence (EPL-2.0 or GPL-3.0) touches
  Atlas's open licensing decision. dagre is light but ignores pins, which a blueprint is about.
* If our own layout turns out not good enough on real data, elkjs loaded **on demand** (only when *Tidy layout* is pressed,
  in a web worker) is the fallback; that would be a decision of its own, with its numbers.

## 5. Where it lives, and the plan

* One page per view under a new menu group **Diagrams** (or a single page *Diagram* with the view as a tab, G-4), each marked
  **Prototype** in the menu while the owner tries it.
* The generic part (`ui/src/lib/graph/`: data shape, layout, the canvas with pan, zoom, minimap, groups, keyboard, details
  panel, list alternative) is written as if it were a Tarol-Svelte component: it knows nothing of Atlas, takes
  `{ nodes, edges, groups }` and snippets for a node's body and an edge's details, uses only `--t-*` tokens and the message
  catalogue (no literal text), so moving it upstream later is a copy, not a rewrite.
* PRs, one usable step each, on the seed data, each with screenshots at 1440 px, e2e tests (pan, zoom, fit, search, collapse,
  keyboard, click-through, *As list*), axe on the view, and its size and timings measured as in §4:
  1. **The canvas and the process landscape** (§2.1), the first view.
  2. **Network topology** (§2.4), ports as pins.
  3. **Application and data flow** (§2.2) with the data-category overlay.
  4. **Infrastructure dependency** (§2.3).
  5. **Network plan** (§2.5).
  6. Upstream suggestion 86 extended with what a generic component needs (§7).

## 6. Questions for the owner

Each has a recommendation; "as recommended" answers all.

* **G-1 The views.** The five of §2, in the order of §5? *Recommended: yes; process landscape first, since the owner's first
  example is outputs wired to inputs, then the network topology (ports as pins).*
* **G-2 Libraries.** Our own renderer and layout, no new runtime dependency (§4.4)? *Recommended: yes; elkjs on demand only
  if the layout disappoints on real data, decided then with its numbers.*
* **G-3 Nudged positions.** Where does a node dragged by hand stay? *Recommended: in the browser, per person and view
  (`localStorage`), with Reset layout, for the prototype. Shared positions in the model (a layout aggregate per view) only
  once a view is used as a document.*
* **G-4 Menu.** A group **Diagrams** with one entry per view, each marked *Prototype*? Or one page with tabs? *Recommended:
  one group, one entry per view, marked Prototype.*
* **G-5 Flows recorded on one side.** A process delivering to another without the receiving process's matching flow: draw it
  dashed only (recommended), or also list it as a to-do on the overview?
* **G-6 Size of the target.** Smooth with 600 nodes, first drawing under 150 ms (§3)? *Recommended: yes; that is several
  times what one view of a medium logistics company holds, and above 1 000 the view should be filtered (by site, domain,
  zone) rather than drawn whole.*

## 7. For upstream suggestion 86: what a Tarol-Svelte component would need

Recorded now, to be filled in from what the prototype teaches: a component `<Graph nodes edges groups>` with the shapes of §1,
snippets `node`, `edgeDetails`, `groupHeader` and `empty`, events `onselect` and `onopen`, a `layout` option (`layered`,
direction, or fixed positions from the caller), the canvas state (`viewport`, `collapsed`, `focus`) bindable so an app can
keep it in the URL, and a list alternative that renders the edges with the same snippets. On the model side, `shows … as
graph` (suggestion 86) would generate the builders of §2 from references and lists of references.
