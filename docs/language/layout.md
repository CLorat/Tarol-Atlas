# File layout: one file per app, server and vendor

Atlas reads every `.atlas` file of the landscape folder and its subfolders. Where a declaration is written does not change
what it means; ids are global. So the files can be arranged for the people who read the repository. The layout below gives
every application, server and vendor its own file, so that someone looking only at the repository finds them by name.
`atlas split` moves a landscape into it, and Atlas's editor (edit sessions in the viewer) follows it for new items once a
landscape uses it. The example, [`examples/webshop-fra1`](../../examples/webshop-fra1/README.md), is written this way.

```text
landscape.atlas            title, diagram defaults, integrations
apps/<system>.atlas        an application: the system and the elements that belong only to it
saas/<system>.atlas        a SaaS application (system with hosting saas); saas/<element>.atlas a SaaS element of no app
servers/<id>.atlas         a host, VM or cluster – always here, whatever runs on it
services/<id>.atlas        a shared service: an element of several apps, or of none
network/<id>.atlas         a firewall, router, switch, VPN gateway, proxy, load balancer or access point of no single app
network/zones.atlas        zones; network/firewall.atlas rules; network/policies.atlas; network/vpns.atlas
external/<id>.atlas        a person or external party
devices/<id>.atlas         printers, scanners, cameras, PLCs, sensors and other devices
vendors/<id>.atlas         a vendor, supplier, SaaS provider, hoster or contractor
locations/<site>.atlas     a site with its buildings, floors, rooms and racks
access.atlas               roles, device profiles, baselines
aspects.atlas, processes.atlas, risks.atlas
```

## Where an element goes

In this order:

1. Kind `host`, `vm` or `cluster`: `servers/<id>.atlas`.
2. It belongs to exactly one system (its own `systems`, or those of the element it is nested in): that system's file,
   `apps/<system>.atlas`, or `saas/<system>.atlas` for a SaaS system.
3. Kind `firewall`, `router`, `switch`, `vpn`, `gateway`, `proxy`, `loadbalancer` or `access-point`: `network/<id>.atlas`.
4. Kind `saas`: `saas/<id>.atlas`; kind `person` or `external`: `external/<id>.atlas`; kind `printer`, `scanner`, `device`,
   `laptop`, `desktop`, `smartphone`, `tablet`, `camera`, `plc` or `sensor`: `devices/<id>.atlas`.
5. Otherwise: nested, it stays in the element that encloses it (a namespace in its cluster, Prometheus in the monitoring
   stack); at the top level it is a shared service, `services/<id>.atlas`.

A site goes to `locations/<site>.atlas` with everything nested in it. A building, floor, room or rack declared on its own
(`rack r2 { parent sr1 }`) goes to the file of the location at the top of its `parent` chain, so one file holds a whole
site; without a known parent it gets `locations/<id>.atlas`.

What runs on a server is written in its app's file with `runs-on <server>`, not nested in the server's file, so the
server's file lists the server and the app's file lists the app. A top-level connection (`a -> b`) goes to the file of its
source element; connections written inside an element move with it.

## atlas split

```bash
atlas split <folder> --check   # lists the moves; exit code 1 when there are any
atlas split <folder>           # moves them; files left empty are deleted
```

`atlas split` only moves declarations: a nested element that belongs elsewhere is taken out of what encloses it and gets
`runs-on <the enclosing element>`, which means the same. The findings stay the same; equally ranked findings may be listed in
a different order, and unnamed connections get other numbers (`web->db#12`), because both follow the order the files are
read in. Comments move with the declaration after them; check section headers afterwards (a header written for a whole topic
file now sits at the top of whatever file its first declaration went to). YAML files are left alone; a file with a syntax
error stops the split before anything changes. A second `atlas split` changes nothing.

## The editor

A landscape uses the layout once it has a file in `apps/`, `saas/`, `servers/`, `vendors/` or `locations/`. The editor then
writes a new system to `apps/<id>.atlas` (`saas/<id>.atlas` with `hosting saas`), a vendor to `vendors/<id>.atlas`, a site to
`locations/<id>.atlas` and another location to its parent's file, an element to its file by the rules above, a top-level connection to its source element's file, and a rule, zone, risk … to where most of its kind
are (else the topic file). Without the layout it keeps the topic files: an element goes where most elements of its zone are.
