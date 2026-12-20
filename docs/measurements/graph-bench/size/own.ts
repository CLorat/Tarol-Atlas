import { mount } from 'svelte'; import OwnGraph from '../src/OwnGraph.svelte'; import { makeGraph } from '../src/data'; import { ownLayout } from '../src/ownlayout';
const g = makeGraph(10); mount(OwnGraph, { target: document.body, props: { graph: g, pos: ownLayout(g) } });
