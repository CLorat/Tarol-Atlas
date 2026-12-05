# Tarol Atlas catalogue

The application landscape as an event-sourced domain model: systems, components, frameworks and what components need from
each other. The model (`model/*.tarol`, Tarol language v2) is the truth; `tarol generate` writes the Tarol-Net backend
(`net/`) and the Tarol-Svelte client files (`ui/`). There is no git storage: a text format comes later as export and import.

The prototype beside it (`../src`, `../ui`, network-first, git-backed) is the functional reference only.

* [docs/model.md](docs/model.md): the aggregates and why they are cut this way, invariants and findings.
* [seed/example-landscape.json](seed/example-landscape.json): the example landscape (8 systems, 29 components, 28 links; a component's `needs` become `AddLink` commands).

```bash
# from a Tarol-Language checkout (branch claude/inspiring-newton-c8cinr until request 01 is merged)
npm run tarol -- generate <this folder>
eng/verify-net.sh <this folder> [feed]          # build with warnings as errors, run the model's tests
eng/client.sh <this folder> <Tarol-Svelte>      # OpenAPI → ui/src/lib/api.ts
```

`net/` holds the generated context (`Landscape`, owned files listed in `tarol.generated.json`), its tests and a minimal host;
the project files and the host are hand-written. Tarol is pinned to 0.1.0-preview.10 (`net/Directory.Build.props`).
