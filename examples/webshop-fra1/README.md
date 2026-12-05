# Example: webshop-fra1

A mid-sized online shop with a data centre in Frankfurt (fra1), a warehouse in Hamburg, cloud services and the vendors it
depends on. It is the prototype's example, grown since the port (vendors, a SaaS application), and written in the
recommended layout: one file per app, server and vendor ([docs/language/layout.md](../../docs/language/layout.md)).

| Where | What |
|---|---|
| `landscape.atlas` | title, diagram defaults, integrations |
| `apps/` | one file per application: the system and the elements only it uses (`apps/webshop.atlas`, `apps/erp.atlas` …) |
| `saas/` | SaaS applications and services: `office-suite` (a system without elements), `psp`, `edr-cloud` |
| `servers/` | hosts, VMs and the Kubernetes cluster; what runs on them is in the apps' files (`runs-on esx-01`) |
| `services/` | services several apps share: directory, mail relay, monitoring, backup, message broker … |
| `network/` | zones, firewall rules, policies, VPNs, and the firewalls and proxy themselves |
| `external/`, `devices/` | customers, partners and the internet; printers, hand scanners, the dock cameras and their recorder |
| `locations/` | where the hardware stands: the data centre FRA-1, the Hamburg warehouse and the head office, down to rooms and racks |
| `vendors/` | the vendors, suppliers, hosters and contractors, with their contracts |
| `access.atlas`, `aspects.atlas`, `processes.atlas`, `risks.atlas` | roles and device profiles, cross-cutting checks, business processes, accepted risks |

```bash
atlas check examples/webshop-fra1           # the findings
atlas split examples/webshop-fra1 --check   # nothing out of place
atlas export examples/webshop-fra1 -o webshop.html   # the diagrams as one HTML page
```
