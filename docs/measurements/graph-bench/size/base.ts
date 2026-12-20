import { mount } from 'svelte'; import Empty from '../src/Empty.svelte'; import { makeGraph } from '../src/data';
const g = makeGraph(10); mount(Empty, { target: document.body, props: { graph: g, pos: new Map() } });
