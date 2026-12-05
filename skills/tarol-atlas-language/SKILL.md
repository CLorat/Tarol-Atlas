---
name: tarol-atlas-language
description: >-
  Use when writing or changing a Tarol Atlas landscape (*.atlas files): zones, elements, connections, firewall rules,
  policies, aspects, systems (also SaaS), processes, risks, roles, device profiles, VPNs, vendors, locations. Covers the statement syntax, every construct,
  and the diagnostics `atlas check` reports. Do not guess property names from YAML or other tools; use the names below and
  run `atlas check`.
---

# Tarol Atlas language

## Rules

1. A statement is `keyword values { block }`, ended by a line break or `;`. `{` stays on the statement's line.
2. Header values are positional: `zone <id> [name]`, `element <id> [name]`, `rule <id>`, `risk <id> <title>`,
   `interface <id> [name]`, `pool <profile>`, `site <gateway>`, `access <element[:interface]>`.
3. Text with spaces goes in double quotes; ids, CIDRs, URLs, ports (`8443-8444`), dates are bare words.
4. Lists: `a, b, c`, or repeat the statement. A line break after a comma continues the list.
5. Flags: `encrypted` = true, `encrypted no` = false, absent = unknown (the checks report unknown encryption).
6. Connections: `-> target[:interface] { … }` inside the source element, or `from -> to { … }` at the top level. Spaces
   around `->` are required.
7. Nest `element` for "runs on" and `zone` for sub-zones; or use `runs-on <id>` / `parent <zone>`.
8. `///` before a declaration is its description; `//` is a comment. `atlas format` keeps both.
9. Ids are unique per kind and match `^[A-Za-z0-9][A-Za-z0-9_.-]*$`.
10. Run `atlas check <folder>` after every change; fix all errors (exit code 1) before committing.
11. Atlas's editor (edit sessions in the viewer) writes every file it changes in the `atlas format` layout and keeps
    comments. Format files you change by hand too, so a later edit in Atlas does not reformat them. While a session's
    pull request is open, change its files on its branch (`atlas/edit/<user>/<title>`), not on `main`.
12. One file per thing: `apps/<system>.atlas` (the system and the elements only it uses), `saas/<system>.atlas`,
    `servers/<id>.atlas` (host, vm, cluster – always), `services/<id>.atlas` (shared), `network/`, `external/`, `devices/`,
    `vendors/<id>.atlas`. Write what runs on a server in its app's file with `runs-on <server>`. `atlas split --check`
    reports anything out of place (docs/language/layout.md).
13. Places: `site` › `building` › `floor` › `room` › `rack`, nested or with `parent`, in `locations/<site>.atlas`. Only
    hardware (host, storage, network devices, printers, cameras …) gets `location <id>`; what runs on it inherits it.

## Example

```atlas
zone dmz DMZ { vlan 110; trust low; cidrs 10.0.110.0/24 }
zone app Application { vlan 120; trust medium; cidrs 10.0.120.0/24 }

/// TLS termination for the shop.
element reverse-proxy "Reverse proxy" {
  kind loadbalancer
  zone dmz
  ip 10.0.110.10
  interface https { port 443; app https; exposure public }
  -> storefront:http { type sync; encrypted }
}

element storefront Storefront {
  kind webapp
  zone app
  systems webshop
  interface http { port 8080; app http; exposure internal }
}

system webshop Webshop { owner team-shop; criticality high }
rule c-100 { device fw-core; from reverse-proxy; to storefront; ports 8080 }
```

## Constructs (properties)

| Construct | Properties |
|---|---|
| `zone` | `trust untrusted\|partner\|low\|medium\|high\|restricted`, `cidrs`, `vlan`, `microsegmented`, `parent`, `zone`, `icon`, `description`, `layout`, `meta` |
| `element` | `kind`, `zone`, `runs-on`, `ip`, `systems`, `aspects`, `tags`, `tech`, `owner`, `hostname`, `redundancy`, `cia { c; i; a }`, `cia-reason`, `inventory`, `monitor`, `vendor`, `support-by`, `interface`, `->`, `element`, `icon`, `description`, `layout`, `links`, `meta` |
| `interface` | `protocol tcp\|udp\|icmp\|any`, `port`, `app`, `exposure public\|partner\|internal\|private`, `endpoint`, `description`, `meta` |
| connection | `type`, `protocol`, `port`, `app`, `encrypted`, `auth`, `access read\|write\|read-write`, `data`, `id`, `description`, `meta` |
| `rule` | `from`, `to` (zones, elements, CIDRs, `any`), `ports`, `protocol`, `action allow\|deny`, `device`, `ticket`, `comment` |
| `policy` | `deny { from; to; ports }`, `require-encryption { from; to }`, `severity`, `description` |
| `aspect` | `target`, `direction push\|pull`, `interface`, `members { … }`, `expect { … }` (selectors: `ids kinds zones tags systems runs-on exclude`), `type`, `encrypted`, `auth`, `severity` |
| `system` | `owner`, `criticality`, `hosting on-prem\|hosted\|saas`, `vendor`, `support-by`, `cia`, `cia-reason`, `icon`, `color`, `layout { hidden }`, `links`, `meta`; for a SaaS without elements also `zone`, `tech`, `interface` |
| `vendor` | `roles vendor\|saas-provider\|hosting\|support\|supplier\|contractor`, `owner`, `contact`, `support`, `url`, `contract { id; ends; notice; sla }`, `dpa`, `certifications`, `description`, `links`, `meta` |
| `site` … `rack` | `address`, `parent`, nested lower levels, `icon`, `description`, `links`, `meta`; elements: `location <id>` |
| `process` | `owner`, `hours`, `cia`, `rto`, `rpo`, `systems`, `links`, `meta` |
| `risk` | `covers { code; refs; from; to; message }`, `owner`, `status open\|mitigating\|accepted\|closed`, `accepted-by`, `accepted-on`, `until`, `reason`, `level`, `systems`, `elements`, `treatment`, `change` |
| `role` | `group`, `privileged`, `profiles`, `software`, `access <to> { … }` |
| `profile` | `kind`, `zone`, `ip`, `count`, `shared`, `roles`, `managed-by`, `controls`, `owner`, `inventory { type; group; name }` |
| `vpn` | `type site-to-site\|point-to-site`, `gateway`, `ike`, `proposal`, `auth`, `trust`, `pool <profile> { cidr; zone }`, `site <gateway> { zones; networks }` |
| top level | `title`, `diagram { direction; spacing; detail }`, `baseline <normal\|high\|very-high> <controls>`, `integrations { … }` |

## Common mistakes

| Mistake | Diagnostic |
|---|---|
| `description two words` | `syntax-error`: `description` takes one value – put text with spaces in quotes |
| `a->b` | `syntax-error`: write spaces around `->` |
| `zone a` then `{` on the next line | `syntax-error`: put `{` on the line of the statement it belongs to |
| `turst low`, `parent k8s` in an element | `unknown-property` … did you mean `trust`? (an element's parent is `runs-on`) |
| `trust low` twice in one block | `duplicate-property`: `trust` is already set on line N |
| `encrypted maybe` | `invalid-value`: `encrypted` is yes or no |
| `links https://x` | `syntax-error`: write `links { key value }` |
| `zone a b c` | `syntax-error`: too many values: write `zone <id> <name> { … }` |
| A connection between zones without a `rule` | finding `missing-firewall-rule` from `atlas check` |
| `-> db` when `db` has several interfaces | finding `ambiguous-interface`: write `-> db:postgres` |
| A SaaS as `element … { kind saas }` with no system | it is not an app: write `system <id> { hosting saas; vendor …; zone internet }` |
| `system m365 { hosting saas }` and also `element m365` | `duplicate-id`: SaaS system m365 has no elements and its id is already used – add `systems m365` to the element |
| `zone`/`tech` on a system that has elements | `invalid-value`: … only apply to a SaaS system without elements |
| `supplier acme`, `contractor acme` on an element | `unknown-property`: it is `vendor acme` or `support-by acme`; the role goes on the `vendor` |
| `location fra1-r01` on a VM, database or service | `location-on-logical`: give the location to the host it runs on |
| `room r1 { building b1 }` | `location-level`: room r1 cannot contain building b1 |
| `contract { ends 31.12.2027 }` | `invalid-value`: contract ends must be a date (yyyy-MM-dd) |

See `docs/language/reference.md` for the full reference and `docs/language/diagnostics.md` for every code.
