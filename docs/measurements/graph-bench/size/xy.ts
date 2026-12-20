import { mount } from 'svelte'; import XyGraph from '../src/XyGraph.svelte'; import { makeGraph } from '../src/data'; import { ownLayout } from '../src/ownlayout';
const g = makeGraph(10); mount(XyGraph, { target: document.body, props: { graph: g, pos: ownLayout(g), minimap: true } });
