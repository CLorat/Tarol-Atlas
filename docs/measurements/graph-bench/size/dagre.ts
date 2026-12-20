import { mount } from 'svelte'; import Empty from '../src/Empty.svelte'; import { makeGraph } from '../src/data'; import { dagreLayout } from '../src/dagrelayout';
const g = makeGraph(10); mount(Empty, { target: document.body, props: { graph: g, pos: dagreLayout(g) } });
