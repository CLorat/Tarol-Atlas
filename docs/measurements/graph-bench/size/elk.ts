import { mount } from 'svelte'; import Empty from '../src/Empty.svelte'; import { makeGraph } from '../src/data'; import { elkLayout } from '../src/elklayout';
const g = makeGraph(10); elkLayout(g).then((pos) => mount(Empty, { target: document.body, props: { graph: g, pos } }));
