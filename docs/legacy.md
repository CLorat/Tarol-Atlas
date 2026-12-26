# The first cycle (`legacy/v1`)

On 2026-12-13 the owner started a new product cycle. `main` at 8d7308a, the IT landscape catalogue with network, identity,
continuity, data, devices, subsystems, teams, owners' to-dos, roadmap, reviews, activity, reports and spreadsheet import, was
moved to the branch `legacy/v1`, and `main` was started again with fresh history.

* Since 2026-12-26 it lives in a repository of its own, the private
  [Tarol-Atlas-Legacy](https://github.com/CLorat/Tarol-Atlas-Legacy), whose `main` is the branch's last commit (D-143).
  "`legacy/v1`" in these documents and in the code's comments means that.
* The test site shows both (D-16): `main` at atlas.<domain>, and the first cycle's catalogue at legacy.<domain>, from the
  image `tarol-atlas:v1-main` on GHCR, which the branch's CI published last on 2026-12-13.
* It is an archive: nothing builds there and it takes no changes. New work goes to this repository's `main`.
* What this cycle takes over from `legacy/v1`, and why, is listed here as it happens.

## Taken over

| What | Step | Why |
|---|---|---|
| Agent rules, the tarol-model skill, the build setup, the deploy stack | reset | the conventions and tooling still hold |
| `catalogue/` layout, `tarol.json` and the model generator (`npm run model:generate`, which writes the tarol-model skill again) | 1 | the model is the truth and the code is generated; now at the repository's root (D-1) |
| `catalogue/net/Landscape.Host`: the in-memory host, `CatalogueSignIn` and `DevelopmentSignIn` (Development by header, Staging as a fixed test user, nobody elsewhere), the OpenAPI writer | 1 | renamed to `Atlas.Host`, `AtlasSignIn`, configuration `Atlas:Dev`, `Atlas:TestUser`, `Atlas:Seed`; `SignInTests` taken with them. In memory no longer by default: PostgreSQL when configured (D-15), and since D-129 the host refuses to start without a database outside Development unless `Atlas:InMemory` is set |
| `LandscapeSeed`: a JSON file loaded through the generated commands by name | 1 | `AtlasSeed` over `seed/organisation.json`, a fictional logistics company instead of the retailer |
| `team.tarol` (Team, Person; legacy/v1 D-42) | 1 | a team gets a lead, a person a job title; the login stays, the identity provider goes until identity comes back. Person taken out again (D-24): a team is led by a management role |
| `site.tarol` (Site; legacy/v1 D-24) | 1 | owner required (D-4), kinds of a logistics company, no provider or site connections |
| the UI shell: `Root.svelte`, ScreenApp with search and Reload, `NavIcon`, `atlas-theme.css`, the ESLint, Prettier, TypeScript and Vite settings, the 500 kB chunk budget, Playwright on the seeded host, the axe checks, the screenshot spec | 1 | without the computed lists, the map and the snapshot; the overview replaces My landscape (D-7) |
| the CI jobs `catalogue` and `catalogue end-to-end` | 1 | as `model and backend` and `web app`; no images, no publish, no deploy (D-8) |
| the test site's stack: `deploy/staging` (Caddy, the compose project `atlas-staging`, `deploy.sh`, the tofu files), `deploy.yml`, the `publish` job | 5c | Atlas with PostgreSQL instead of the catalogue and the Atlas server, a backup and an event count around each deploy, `check.sh` instead of the inline health check; the first cycle runs beside it from its own stack (D-16). Moved out again with D-105: CLorat/tarol-deploy deploys the test site, this repository publishes the image |
| `host.tarol` (Host; legacy/v1 D-23): the host name's pattern, the kinds physical, virtual and cloud, the operating system with its version and end of support as data | 7⁹ | D-28 adds container platforms, where a host stands or runs, applications and data stores on several hosts, and the protection rollup; segments, patch windows, switches, planned decommissioning and the operating system as a framework category are not taken over |
| `segment.tarol` (Segment; legacy/v1 D-25): a segment with its name, VLAN id (1 … 4094), address range in CIDR, site and an ordered trust level | N1 | D-95 puts the trust on a configurable network zone instead of the segment, one subnet and a gateway instead of a list of ranges, an owner team required; hosts, devices and equipment name several segments; links between segments wait for network 2 |
| `device-connection.tarol` (DeviceConnection; legacy/v1 D-40): a connection between two network devices with its kind (uplink, port channel, stack, HA sync), speed, redundancy and ports | N2 | D-96 links a port of network equipment to equipment, a host or a device, one port on each end instead of a note, the VLANs carried and access/trunk/routed, the purpose edge/uplink/partner instead of the five kinds, and a redundant partner link instead of a flag; the per-site topology page is new |
| `link.tarol` (Link; legacy/v1 D-18): the flow a firewall rule opens, recorded per interface with its source and target | N3, N4 | not taken over: D-99 derives the flows from the interfaces, hosts and segments, and D-100 records the rules themselves and compares them with those flows |
| `site.tarol` (SiteConnection; legacy/v1 D-24): a site-to-site VPN as one kind of connection between two sites | N5 | not taken over as such: D-101 makes a VPN an asset of its own through a gateway, to another gateway or an external party, with remote access beside it; the lines between sites are network 6 |
| `site.tarol` (SiteConnection; legacy/v1 D-24): a line between two sites (MPLS, leased line, cloud interconnect) with its provider and bandwidth | N6 | taken over as an idea: D-102 ties a WAN link to one site and the outside (provider as a vendor, kind, bandwidth, the device it ends at, a redundant partner); the sites reach each other through the provider and the VPNs (D-101) |
| the change history (legacy/v1 D-58: `ChangeHistory` on a system's page, the page *Activity* over the whole landscape with filters and a CSV download) | 13⁴ | not taken over as code: D-132 shows Tarol-Svelte's `ChangeHistory` on every generated detail page through ScreenApp's `asides`, with `history.ts` written anew; a page of everyone's changes, its filters and the download are not taken over |
