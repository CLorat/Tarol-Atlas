import { mount, tick } from 'svelte';
import { makeGraph } from './data';
import { ownLayout } from './ownlayout';
import { elkLayout } from './elklayout';
import { dagreLayout } from './dagrelayout';
import OwnGraph from './OwnGraph.svelte';
import OwnHtml from './OwnHtml.svelte';
import XyGraph from './XyGraph.svelte';
const raf = () => new Promise<void>((r) => requestAnimationFrame(() => setTimeout(r, 0)));
(window as any).run = async (lib: string, layout: string, n: number) => {
  const g = makeGraph(n);
  let t = performance.now();
  const pos = layout === 'elk' ? await elkLayout(g) : layout === 'dagre' ? dagreLayout(g) : ownLayout(g);
  const tLayout = performance.now() - t;
  const host = document.getElementById('app')!; host.innerHTML = '';
  t = performance.now();
  const c: any = mount(lib === 'xy' ? XyGraph : lib === 'html' ? OwnHtml : OwnGraph, { target: host, props: { graph: g, pos } });
  await tick(); await raf(); await raf();
  const tRender = performance.now() - t; if ((window as any).doFit) { c.fit(); await raf(); }
  return { tLayout, tRender, dom: host.querySelectorAll('*').length };
};
