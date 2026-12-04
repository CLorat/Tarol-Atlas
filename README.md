# Tarol Atlas

Describe your on-premise IT and application landscape **as code** in git, **check** it (firewall coverage, exposure,
protection needs, risks) and **explore** it as navigable diagrams in the browser.

Built on [Tarol-Net](https://github.com/CLorat/Tarol-Net) (server) and [Tarol-Svelte](https://github.com/CLorat/Tarol-Svelte)
(web app). Status: under construction, see [PROGRESS.md](PROGRESS.md).

## Quick start (development)

Needs the .NET SDK 11.0.100 (`global.json`), Node 22 with corepack, git, and a GitHub token with `read:packages` in
`NODE_AUTH_TOKEN` (Tarol-Svelte is on GitHub Packages).

```bash
eng/tarol-feed.sh                        # packs the Tarol-Net packages Atlas uses into artifacts/tarol-feed
dotnet build Tarol.Atlas.slnx
dotnet test --solution Tarol.Atlas.slnx
cd ui && corepack enable && pnpm install && pnpm verify
```
