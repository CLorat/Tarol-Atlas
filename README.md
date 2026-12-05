# Tarol Atlas

Describe your on-premise IT and application landscape **as code** in git, **check** it (firewall coverage, exposure,
protection needs, risks) and **explore** it as navigable diagrams in the browser.

![The example landscape in the network view](docs/screenshots/network.png)

```atlas
zone app "Application" { parent dc; vlan 120; trust high; cidrs 10.0.120.0/24 }

element checkout-api "Checkout API" {
  kind service
  zone app
  systems webshop
  interface https { port 8443; app https; exposure internal }
  -> orders-db:postgres { type sync; encrypted; auth password }
}

rule c-200 { device fw-core; from app; to orders-db; ports 5432 }
```

One server (`atlas-server`, .NET 11 on [Tarol-Net](https://github.com/CLorat/Tarol-Net)) reads a folder or a git repository
of `.atlas` files, checks them and serves the web app (Svelte 5 on [Tarol-Svelte](https://github.com/CLorat/Tarol-Svelte))
and an API; it re-checks on every change. A command line (`atlas`) runs the same checks in CI.

## What it checks and shows

* **Network view**: sites, zones (VLANs) and what runs where, every connection; **systems view** (C4-like, one box per
  system, opened in place); **servers view** with the firewall rules the connections need, as CSV.
* **Checks**: connections no firewall rule allows, rules nobody needs or that open too much, interfaces exposed without
  authentication, protection needs (confidentiality, integrity, availability) that a zone, a host or a connection does not
  meet, gaps in cross-cutting aspects (backup, monitoring, SIEM …), access paths, and more – each finding with
  `file:line`. All codes: [docs/language/findings.md](docs/language/findings.md).
* **Risk register**: findings accepted as risks with owner, reason and expiry; an expired acceptance is a finding again.
* **Attack surface**: what the internet reaches, in how many hops.
* Search (names, tags, IPs), details for everything, collapse, focus, isolate, CIA colouring, SVG export, links that
  reproduce the view, keyboard use, live reload. Guide: [docs/viewer.md](docs/viewer.md).
* **Editing** (with a login: Zitadel, Microsoft Entra ID): edit sessions on a git branch, changed in the diagram's sidebar
  or in a code editor with completion and checks from the server, by several editors at once; every edit is committed;
  **Save / PR** opens a pull request on GitHub or Azure DevOps with the reason, the impact (change risk) and the rollback.

## Try it

With Docker (the image holds the server, the web app, git and the example):

```bash
docker build --secret id=npm_token,env=NODE_AUTH_TOKEN -t tarol-atlas .
```

```bash
docker run -p 8080:8080 tarol-atlas
```

Open <http://localhost:8080> and choose **Open the example landscape**. For your own landscape mount a folder
(`-v /srv/landscape:/landscape:ro -e Atlas__Source__Path=/landscape`) or point it at a repository
(`-e Atlas__Source__Repository=…`). Everything else – settings, git credentials, webhooks, systemd and Windows services,
reverse proxies, the API – is in the operating guide: [docs/operating.md](docs/operating.md).

In CI:

```bash
atlas check landscape/ --strict --format gnu
```

## Documentation

| | |
|---|---|
| [docs/language/reference.md](docs/language/reference.md) | the Atlas language |
| [docs/language/findings.md](docs/language/findings.md), [diagnostics.md](docs/language/diagnostics.md) | every finding and diagnostic |
| [docs/language/yaml.md](docs/language/yaml.md) | reading the prototype's YAML, `atlas convert` |
| [docs/viewer.md](docs/viewer.md) | using the web app |
| [docs/operating.md](docs/operating.md) | running the server, configuration, API, CLI |
| [docs/extensions.md](docs/extensions.md) | extension points (live status, more findings, access, the viewer) |
| [docs/adr/](docs/adr/) | decisions: the syntax (001), the architecture (002) |
| [docs/analysis.md](docs/analysis.md) | the analysis of the prototype this product starts from |
| [docs/port-notes.md](docs/port-notes.md) | every deliberate difference from the prototype |
| [docs/upstream-suggestions.md](docs/upstream-suggestions.md) | what Atlas needed from Tarol-Net and Tarol-Svelte |
| [skills/tarol-atlas-language/SKILL.md](skills/tarol-atlas-language/SKILL.md) | the language, for coding agents |
| [PROGRESS.md](PROGRESS.md) | where the work stands |

The example landscape is in [examples/webshop-fra1/](examples/webshop-fra1/).

## Development

Needs the .NET SDK 11.0.100 (`global.json`), Node 22 with corepack, git, and a GitHub token with `read:packages` in
`NODE_AUTH_TOKEN` (Tarol-Svelte is on GitHub Packages).

```bash
eng/tarol-feed.sh                        # packs the Tarol-Net packages Atlas uses into artifacts/tarol-feed
dotnet build Tarol.Atlas.slnx
dotnet test --solution Tarol.Atlas.slnx
cd ui && corepack enable && pnpm install && pnpm verify
```

```bash
cd ui && pnpm e2e                        # Playwright on the real server and a copy of the example
```

Run it locally with one command (Aspire; the server, the web app with hot reload at <http://localhost:5173> and the
dashboard at <http://localhost:18888>):

```bash
dotnet run --project eng/AppHost --launch-profile no-login     # read-only, no Docker
```

```bash
dotnet run --project eng/AppHost --launch-profile login        # login and editing with a local Zitadel (Docker)
```

`-- --landscape <folder>` shows your own landscape; details in [docs/development.md](docs/development.md). Conventions for
contributors and agents: [AGENTS.md](AGENTS.md).

## Status

Version 1 of the product (the language, the checks, the server, the CLI and the viewer) and milestone 2 (login, roles,
editing, pull requests) are done; live status is an extension point, not built. Real GitHub, Azure DevOps and Entra ID are
not tested yet (see [PROGRESS.md](PROGRESS.md)). The licence is not decided yet.
