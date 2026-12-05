# Atlas language reference

An Atlas landscape is a folder of `*.atlas` files (and, for migration, the prototype's `*.yaml` / `*.yml` files) in a git
repository. All files are read together; which declaration lives in which file does not matter. Files and folders whose name
starts with a dot are skipped. The decision for this syntax is [ADR-001](../adr/001-syntax.md); the diagnostics are listed in
[diagnostics.md](diagnostics.md); the YAML format in [yaml.md](yaml.md).

## Syntax

```atlas
// a comment                                   (kept by `atlas format`)
/// a doc comment: becomes the description of the declaration below
zone dmz "DMZ" { vlan 110; trust low }         // statement: name, values, optional { block }
rule c-120 {
  from order-worker, tms-app                   // commas separate list values
  to sftp-gw
  ports 22,                                    // a line break after a comma continues the list
        8443-8444
}
```

* A **statement** is a keyword, then values, then an optional `{ … }` block. It ends at a line break, a `;` or the closing `}`.
  `{` must be on the statement's line. Indentation and other whitespace have no meaning.
* A **value** is a word (anything up to a space or one of `{ } ; , "`: ids, CIDRs, port ranges, URLs, dates, `element:interface`)
  or text in double quotes (`"two words"`, escapes `\" \\ \n \t`).
* **Header values** come right after the keyword, in a fixed order: `zone <id> <name>`, `element <id> <name>`. The name may be
  left out (it defaults to the id). Everything else is `property value`.
* **Lists** take several values separated by commas, or the statement repeated: `cidrs 10.0.0.0/16` twice gives two CIDRs.
* **Flags** are booleans: `microsegmented` alone is true, `microsegmented no` (or `false`) is false. An absent flag is
  *unknown*, which matters for `encrypted` (the `encryption-unknown` check).
* **Free blocks** (`meta`, `links`, `integrations`, a profile's `inventory`) take any keys: `meta { rack C10; power { feed A } }`.
* **Ids** match `^[A-Za-z0-9][A-Za-z0-9_.-]*$` and are unique per kind. A reference to an interface is `element:interface`.

## Top level

| Statement | Meaning |
|---|---|
| `title <text>` | Title of the landscape (one per landscape). |
| `diagram { direction right\|down; spacing compact\|normal\|wide; detail simple\|detailed }` | Viewer defaults. |
| `integrations { … }` | Where live data will come from (free block, no secrets). See [extensions](../extensions.md). |
| `zone`, `element`, `system`, `process`, `rule`, `policy`, `aspect`, `risk`, `role`, `profile`, `vpn`, `vendor` | Declarations below. |
| `site`, `building`, `floor`, `room`, `rack` | Physical locations (see Physical locations). |
| `<from> -> <to> { … }` | A connection between two elements (see Connections). |
| `baseline <level> <control>, …` | Device controls required at protection level `normal`, `high` or `very-high`. |

## zone

```atlas
zone dc "Datacenter FRA-1" {
  trust medium
  cidrs 10.0.0.0/16
  zone db Database { vlan 130; trust high; cidrs 10.0.130.0/24; microsegmented }
}
```

| Property | Value |
|---|---|
| `trust` | `untrusted`, `partner`, `low`, `medium`, `high`, `restricted` (in this order). |
| `cidrs` | Network ranges of the zone (list). Used to place IP addresses and CIDRs in firewall rules. |
| `vlan` | VLAN id. |
| `microsegmented` | Flag: traffic *inside* the zone must also be allowed by a firewall rule. |
| `parent` | Parent zone id (instead of nesting the declaration). |
| `zone` | A nested zone. |
| `icon` | A Lucide icon name or an image file relative to this file (inlined). |
| `description`, `layout { … }`, `meta { … }` | See Common properties. |

## element

Everything that runs, stores or connects: hosts, VMs, clusters, services, databases, firewalls, people, external parties.

```atlas
element k8s-prod "Kubernetes prod" {
  kind cluster
  zone app
  ip 10.0.120.11, 10.0.120.12
  interface api { port 6443; app https; exposure internal }
  element storefront Storefront {
    kind webapp
    systems webshop
    interface http { port 8080; app http }
    -> checkout-api:https { type sync; encrypted; auth jwt }
  }
}
```

| Property | Value |
|---|---|
| `kind` | `person`, `external`, `system`, `service`, `webapp`, `database`, `queue`, `cache`, `storage`, `loadbalancer`, `gateway`, `firewall`, `host`, `vm`, `cluster`, `namespace`, `container`, `function`, `saas`, `fileshare`, `directory`, `security`, `monitoring`, `backup`, `mail`, `proxy`, `router`, `switch`, `vpn`, `printer`, `scanner`, `device`, `laptop`, `desktop`, `smartphone`, `tablet`, `camera`, `plc`, `sensor`, `access-point`. |
| `zone` | Network zone. Inherited from the parent element when left out. |
| `location` | Where the hardware stands: a site, building, floor, room or rack id (see Physical locations). Only for hardware kinds; what is nested in or runs on an element is placed by it. |
| `runs-on` | The element this one runs on (host, cluster …), when it is not nested. |
| `element` | A nested element: it runs on this one. |
| `interface <id> [name] { … }` | What the element offers: `protocol tcp\|udp\|icmp\|any`, `port 443` (list or range `8000-8100`), `app https`, `exposure public\|partner\|internal\|private`, `endpoint`, `description`, `meta`. |
| `-> <to> { … }` | An outgoing connection (see Connections). |
| `ip` | IP addresses (list). |
| `systems` | Business systems the element belongs to (list; inherited by nested elements). |
| `aspects` | Opt in to an aspect (`soc-logging`) or out of it (`"!soc-logging"`). |
| `tags`, `tech`, `owner`, `hostname` | Descriptive; `tags` are used by selectors. |
| `vendor`, `support-by` | Who makes or sells it (one vendor id); who supports or operates it under contract (list of vendor ids). |
| `redundancy` | `none`, `active-passive`, `active-active`, `cluster`. |
| `cia { c …; i …; a … }`, `cia-reason` | Protection needs `normal`, `high`, `very-high`; lowering inherited needs requires `cia-reason`. |
| `inventory`, `monitor` | Asset names / monitoring instances for live status; `false` when the element is not inventoried / monitored. |
| `icon`, `description`, `layout`, `links`, `meta` | See Common properties. |

## Physical locations

Where hardware stands: a **site** (a campus, a data centre, a warehouse) › **building** › **floor** › **room** › **rack**.
Each level has its own statement; a location nests the levels below it. Levels may be skipped (a rack directly in a
site, a room without a floor), but a location never contains its own or a higher level (`location-level`).

```atlas
site fra1 "Datacenter FRA-1" {
  address "Frankfurt am Main"
  building fra1-a "Building A" {
    floor fra1-a-0 "Ground floor" {
      room fra1-sr1 "Server room 0.12" {
        rack fra1-r01 "Rack R01"
      }
    }
  }
}

rack fra1-r02 "Rack R02" { parent fra1-sr1 }   // declared on its own, e.g. in another file

element esx-01 "ESXi host 1" { kind host; zone mgmt; location fra1-r01 }
element cam-dock "Dock camera" { kind camera; zone mgmt; location fra1-sr1 }
```

| Property | Value |
|---|---|
| `building`, `floor`, `room`, `rack` | A nested location, one level or more below this one. |
| `parent` | The location this one is in, instead of nesting the declaration (another file may declare it). |
| `address` | Postal address or other text, mostly for sites. |
| `icon`, `description`, `links`, `meta` | See Common properties. |

Location ids are separate from element ids (a site `fra1` and an element `fra1` may coexist) and unique across all levels.
An element names its place with `location <id>` – any level, as precise as known. Only hardware takes a location: kinds
`host`, `storage`, `firewall`, `router`, `switch`, `loadbalancer`, `gateway`, `proxy`, `vpn`, `access-point`, `printer`,
`scanner`, `device`, `laptop`, `desktop`, `smartphone`, `tablet`, `camera`, `plc`, `sensor`. Everything else (a service, a
database, a VM, a cluster, a SaaS, a person …) is placed by the hardware it runs on; a `location` on it is the warning
`location-on-logical`. Elements nested in or running on (`runs-on`) another element inherit its place: the viewer follows
the chain, so the model writes the location once, on the hardware. In the analysis JSON, `landscape.locations` lists the
locations in declaration order, every parent before its children, each with its `level`; an element's `location` is what
it declares.

## Connections

`from -> to` at the top level, or `-> to` inside an element (the element is the source). `to` is `element` or
`element:interface`; `from` may be an element or a zone.

| Property | Value |
|---|---|
| `type` | `sync`, `async`, `data`, `replication`, `management`, `monitoring`, `auth`, `dns`, `backup`. |
| `protocol`, `port`, `app` | Override the target interface's values (or give them when the target has no interface). |
| `encrypted` | Flag; absent = unknown. |
| `auth` | How the client authenticates (`mtls`, `jwt`, `password`, `none` …). |
| `access` | `read`, `write`, `read-write` (file shares, databases). |
| `data` | Data classes travelling over the connection (list). |
| `id`, `description`, `meta` | |

## rule (firewall)

```atlas
rule c-120 { device fw-core; from order-worker, tms-app; to sftp-gw; ports 22; ticket SEC-412 }
```

`from` and `to` are lists of zone ids, element ids, CIDRs or `any`. `protocol` (`tcp` default), `ports` (list, ranges),
`action allow|deny` (default `allow`), `device`, `ticket`, `comment`, `meta`. Rules are evaluated first-match in file order.

## policy

```atlas
policy no-dmz-to-db { description "DMZ systems go through the application tier"; deny { from dmz; to db } }
policy tls-from-outside { require-encryption { from internet, partner-net; to any } }
```

`deny { from; to; ports }` forbids matching connections *and* firewall rules; `require-encryption { from; to }` requires
matching connections to be encrypted. `severity error|warning|info` (default error).

## aspect

A cross-cutting concern: every member gets a generated connection to (`direction push`) or from (`direction pull`) the
`target`, checked against the firewall like any other.

```atlas
aspect node-monitoring "Node monitoring" {
  target prometheus:http
  direction pull
  type monitoring
  interface node-exporter { port 9100; app https; exposure internal }
  members { zones dc; kinds host, vm; exclude esx-01 }
  expect { kinds host, vm }
}
```

`members` and `expect` are selectors: `ids`, `kinds`, `zones`, `tags`, `systems`, `runs-on`, `exclude`. All given criteria
must match; `ids` always match; `exclude` always wins. Elements matched by `expect` but not members are gaps. Also `type`,
`encrypted`, `auth`, `severity`, `icon`, `color`, `description`.

## system and process

```atlas
system webshop Webshop { owner team-shop; criticality high }
process order-to-cash "Order to cash" { owner "Head of Sales"; hours 24x7; cia { c high; i high; a high }; rto 4h; rpo 15m; systems webshop, erp }
```

Protection needs flow down: process → its systems → their elements → what they run on. A system's `cia` raises (or, with
`cia-reason`, lowers) them; `layout { hidden }` starts a system's parts hidden. `criticality low|medium|high|critical`.

A system is an application or service as the business sees it. `hosting on-prem|hosted|saas` says where it runs,
`vendor` who makes or provides it and `support-by` who supports or operates it (vendor ids, see `vendor`).

**SaaS.** A system with `hosting saas` that no element belongs to is drawn and checked as one element of kind `saas`, with
the system's id: write its `zone` (usually the internet), `tech` and `interface`s on the system, and connect to it like to
any element. Give a SaaS made of several parts its own elements instead (`systems` on each); then `zone`, `tech` and
`interface` on the system are reported (`invalid-value`). A SaaS system or element names a vendor (`saas-without-vendor`).

```atlas
system office "Office suite" {
  owner team-workplace
  criticality high
  hosting saas
  vendor officecloud
  zone internet
  tech "Mail, calendar, documents"
  interface https { port 443; app https; exposure public }
}
```

## vendor

Vendors, suppliers, SaaS providers, hosters, support partners and contractors: everyone the landscape depends on outside
the company. One construct; `roles` says what they are.

```atlas
vendor officecloud "OfficeCloud" {
  roles saas-provider
  owner team-workplace
  contact "Account team, accounts@officecloud.example"
  support "24x7 portal, P1 response 1h"
  url https://officecloud.example
  contract { id OC-2025-041; ends 2028-06-30; notice 3m; sla "99.9 %" }
  dpa
  certifications iso27001, soc2
}
```

| Property | Value |
|---|---|
| `roles` | `vendor` (makes it), `saas-provider`, `hosting`, `support`, `supplier` (delivers goods), `contractor` (works for us). |
| `owner`, `contact`, `support`, `url`, `description` | Who manages the relationship, whom to call, how support is reached. |
| `contract { id; ends; notice; sla }` | `ends` a date (`2028-06-30`), `notice` a period (`30d`, `6w`, `3m`, `1y`): `contract-notice` warns 90 days before `ends` minus `notice`, `contract-expired` after `ends`. |
| `dpa` | Flag: a data processing agreement exists. A vendor that sees the data (no roles, or `saas-provider`, `hosting`, `support`, `contractor`) of something that needs confidentiality high or more needs one (`vendor-without-dpa`). |
| `certifications` | List, e.g. `iso27001`. |
| `links`, `meta` | See Common properties. |

Systems and elements name vendors with `vendor` and `support-by`; the viewer lists what each vendor makes, provides or
supports. Vendor ids are separate from element ids, like system ids.

## risk

```atlas
risk R-2026-014 "Handheld scanners use telnet to WMS (legacy)" {
  covers { code unencrypted-crossing, cia-no-auth; from hand-scanners; to wms-legacy }
  owner "Head of Logistics"
  status accepted
  accepted-by "Head of Logistics"
  accepted-on 2026-09-01
  until 2027-03-31
  reason "Scanner VLAN is isolated."
}
```

`covers` (repeatable) selects findings: `code` (list), `refs` (all must appear), `from`, `to`, `message` (substring). An
accepted risk turns covered findings into *accepted* until `until`. `status open|mitigating|accepted|closed`,
`level low|medium|high|critical` (manual rating), `systems`, `elements` (for risks without findings), `treatment`, `change`.

## Access: role, profile, baseline, vpn

```atlas
baseline high mfa, no-local-admin
profile office-laptop "Office laptops" { kind laptop; zone office; count 120; managed-by intune; controls edr, mfa }
role sales "Sales" { group GG-Sales; profiles office-laptop; access erp:https; access crm { app https; auth sso } }
vpn vpn-office "Office VPN" { type point-to-site; gateway fw-perimeter; auth mfa; pool office-laptop { cidr 10.30.0.0/24 } }
```

* `role`: `group` (AD / Entra), `privileged` flag, `profiles`, `software`, `access <element[:interface]> { connection
  properties }` (repeatable).
* `profile` (a group of client devices): `kind laptop|desktop|smartphone|tablet|scanner|device`, `zone`, `ip`, `count`,
  `shared` flag (the device carries its roles: `roles`), `managed-by`, `controls`, `owner`, `inventory { type; group; name }`.
* `baseline <level>`: controls a device must have when it can reach that protection level.
* `vpn`: `type site-to-site|point-to-site`, `gateway`, `ike`, `proposal`, `auth`, `trust`, `pool <profile> { cidr; zone }`,
  `site <gateway> { zones; networks }`.

## Common properties

| Property | Value |
|---|---|
| `description` | Text; `///` comments before a declaration fill it. |
| `layout { after a, b; before c; column first\|last; collapsed; hidden }` | Hints for the automatic layout. No coordinates. |
| `links { name url }` | Links shown in the details panel. |
| `meta { key value }` | Anything else; shown, not interpreted. |
| `icon` | Lucide icon name or an image file (`.svg .png .jpg .jpeg .gif .webp`) relative to the file; inlined as a data URI. |

## Tools

```bash
atlas check <folder>        # diagnostics and findings, exit code 1 on errors
atlas format <folder|file>  # rewrites files in the canonical layout; --check only reports
atlas convert <yaml…> -o <folder>   # prototype YAML → .atlas, comments kept
atlas split <folder>        # one file per app, server, vendor and site (layout.md); --check only lists the moves
```

Files can be arranged freely: Atlas reads all `.atlas` files of the folder and its subfolders, and ids are global. The
recommended arrangement, one file per app, server and vendor, is [layout.md](layout.md).

Editor highlighting: [`editors/`](../../editors/README.md).
