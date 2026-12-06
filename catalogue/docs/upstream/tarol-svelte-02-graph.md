# Tarol-Svelte 02: a graph component

Prompt for an agent working in **CLorat/Tarol-Svelte**. Follow its `AGENTS.md` and `docs/architecture/philosophy.md`:
TypeScript strict, no runtime dependency beyond Svelte unless measured and decided (`docs/migration/dependencies.md`),
bundle size measured (gzip and brotli), API reports regenerated, a skill for the package, accessibility checked.

## The need

Tarol Atlas's catalogue draws a system map: systems as boxes, an arrow from a system to each system it needs, a box links to
the system's page. It is hand-written for now (`catalogue/ui/src/lib/graph.ts` for the layout,
`catalogue/ui/src/lib/SystemMap.svelte` for the SVG). Every application of a landscape, a process or a dependency tree
needs the same picture, and the hard parts are generic:

* **Layout.** Layers by longest path (who needs left of what it needs), cycles cut deterministically, rows ordered to cut
  crossings (one barycentre pass today). An arrow that skips a layer runs under the boxes between (visible on the
  catalogue's map: Webshop → Integration Platform crosses CRM); routing it through the gaps, or dummy nodes, is the fix.
* **Rendering.** Boxes with a snippet for their content, arrows with an end marker and a width from a weight, a back arrow
  bent below, the design tokens for colours, focus and hover.
* **Accessibility.** Every box a link or button with a name; the arrows also as a list (the catalogue puts them in a
  `<details>`); keyboard order by layer and row.
* **Size.** Pan and zoom once the picture is wider than the screen (the catalogue scrolls a fixed-size SVG).

## Proposed (choose names that fit the repository)

```svelte
<Graph nodes={map.nodes} edges={map.edges} nodeKey={(n) => n.id} href={(n) => `#/systems/${n.id}`}
       edgeLabel={(e) => …} weight={(e) => e.links.length}>
    {#snippet node(n)}<strong>{n.name}</strong> …{/snippet}
</Graph>
```

* A pure, tested `layout(nodes, edges, options)` beside the component, deterministic (the same input gives the same output).
* No layout library unless measured and decided; the catalogue's 100 lines are a starting point.

## Tests

* Layout: layers, a cycle, ordering by barycentre, the same output twice.
* The component: names and links, the list of arrows, keyboard focus order (Playwright or the repository's component tests).

## Status

Done: `Graph` and `graphLayout` are in Tarol-Svelte 0.1.0-preview.13 (layout 2.3 KB gzip, no library). The catalogue's
`SystemMap.svelte` draws with it; `graph.ts` only joins component links into one edge per pair of systems, and its tests
run `graphLayout` over that.
