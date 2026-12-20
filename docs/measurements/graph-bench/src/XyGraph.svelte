<script lang="ts">
  import { SvelteFlow, MiniMap, Controls } from '@xyflow/svelte';
  import '@xyflow/svelte/dist/style.css';
  import XyNode from './XyNode.svelte';
  import type { Graph } from './data';
  import type { Pos } from './ownlayout';
  let { graph, pos, minimap = false }: { graph: Graph; pos: Map<string, Pos>; minimap?: boolean } = $props();
  let nodes = $state.raw(graph.nodes.map((n) => { const p = pos.get(n.id)!; return { id: n.id, type: 'pins', position: { x: p.x, y: p.y }, data: { ...n, h: p.h }, width: p.w, height: p.h }; }));
  let edges = $state.raw(graph.edges.map((e) => ({ id: e.id, source: e.source, sourceHandle: e.sourcePin, target: e.target, targetHandle: e.targetPin })));
  const nodeTypes = { pins: XyNode };
</script>
<div style="width:100%;height:100%"><SvelteFlow bind:nodes bind:edges {nodeTypes} minZoom={0.05} onlyRenderVisibleElements={false}>{#if minimap}<MiniMap />{/if}<Controls /></SvelteFlow></div>
