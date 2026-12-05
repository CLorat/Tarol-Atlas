# Tarol Atlas catalogue

The application landscape as an event-sourced domain model: systems, components, frameworks and what components need from
each other. The model (`model/*.tarol`, Tarol language v2) is the truth; `tarol generate` writes the Tarol-Net backend
(`net/`) and the Tarol-Svelte client files (`ui/`). There is no git storage: a text format comes later as export and import.

The prototype beside it (`../src`, `../ui`, network-first, git-backed) is the functional reference only.

* [docs/model.md](docs/model.md): the aggregates and why they are cut this way, invariants and findings.
* [seed/example-landscape.json](seed/example-landscape.json): the example landscape (8 systems, 29 components, 28 links; a component's `needs` become `AddLink` commands).

```bash
# from a Tarol-Language checkout
npm run tarol -- check <this folder>
```
