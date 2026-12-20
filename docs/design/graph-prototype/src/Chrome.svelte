<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { Scene } from './scene';
  import { tones } from './scene';
  let { view, option, scene, children, onzoom }: { view: string; option: string; scene: Scene; children: Snippet; onzoom?: (k: string) => void } = $props();
</script>
<div class="page">
  <header>
    <div class="crumb"><span class="menu">Diagrams</span><span class="sep">›</span><h1>{view}</h1><span class="proto">Prototype</span></div>
    <div class="opt">{option}</div>
    <div class="tools">
      <label class="search"><span aria-hidden="true">⌕</span><input value={scene.search ?? ''} placeholder="Find a node" aria-label="Find a node" /></label>
      {#each scene.chips ?? [] as [c, on] (c)}<button class="chip" class:on aria-pressed={on}>{c}</button>{/each}
      <span class="gap"></span>
      <button aria-label="Zoom out" onclick={() => onzoom?.('-')}>−</button><button aria-label="Zoom in" onclick={() => onzoom?.('+')}>+</button><button onclick={() => onzoom?.('fit')}>Fit</button>
      <button>As list</button>
    </div>
  </header>
  <main>
    <div class="canvas">{@render children()}
      {#if scene.legend.length}<div class="legend">{#each scene.legend as [tone, label, mark] (label)}<span><i class={mark ?? 'line'} style="--c:{tones[tone] ?? tone}"></i>{label}</span>{/each}</div>{/if}
    </div>
  </main>
</div>
<style>
  :global(body) { margin: 0; font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; color: #0f172a; background: #fff; }
  .page { width: 1440px; height: 900px; display: flex; flex-direction: column; }
  header { display: flex; align-items: center; gap: 16px; padding: 8px 16px; border-bottom: 1px solid #e2e8f0; background: #fff; height: 44px; }
  .crumb { display: flex; align-items: baseline; gap: 8px; white-space: nowrap; }
  .menu { color: #5b6577; font-size: 13px; } .sep { color: #94a3b8; }
  h1 { font-size: 17px; margin: 0; }
  .proto { font-size: 11px; background: #fef3c7; color: #92400e; border-radius: 9px; padding: 1px 7px; }
  .opt { font-size: 12px; color: #1d4ed8; background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 4px; padding: 2px 8px; white-space: nowrap; }
  .tools { display: flex; align-items: center; gap: 6px; flex: 1; }
  .gap { flex: 1; }
  .search { display: flex; align-items: center; gap: 4px; border: 1px solid #7b8291; border-radius: 4px; padding: 3px 6px; font-size: 13px; color: #5b6577; }
  .search input { border: 0; outline: 0; font: inherit; width: 130px; color: #0f172a; }
  button { font: inherit; font-size: 13px; border: 1px solid #cbd5e1; background: #fff; border-radius: 4px; padding: 3px 9px; color: #0f172a; cursor: pointer; }
  .chip { border-radius: 12px; font-size: 12px; color: #5b6577; } .chip.on { background: #eff6ff; border-color: #93c5fd; color: #1e3a8a; }
  main { flex: 1; display: flex; min-height: 0; }
  .canvas { flex: 1; position: relative; overflow: hidden; background: #f8fafc; background-image: radial-gradient(#e2e8f0 1px, transparent 1px); background-size: 20px 20px; }
  aside { width: 300px; border-left: 1px solid #e2e8f0; padding: 14px 16px; background: #fff; overflow: auto; font-size: 13px; }
  aside .k { color: #5b6577; font-size: 11px; text-transform: uppercase; letter-spacing: .04em; }
  aside h2 { font-size: 16px; margin: 2px 0 10px; }
  dl { display: grid; grid-template-columns: 96px 1fr; gap: 5px 10px; margin: 0; } dt { color: #5b6577; } dd { margin: 0; }
  .links { margin-top: 14px; display: flex; flex-direction: column; gap: 4px; } .links a { color: #1d4ed8; text-decoration: none; }
  .legend { position: absolute; left: 12px; bottom: 12px; background: #fff; border: 1px solid #e2e8f0; border-radius: 6px; padding: 6px 10px; display: flex; flex-wrap: wrap; gap: 4px 14px; font-size: 12px; color: #334155; max-width: 760px; }
  .legend span { display: flex; align-items: center; gap: 6px; }
  .legend i { display: inline-block; width: 18px; height: 0; border-top: 2px solid var(--c); }
  .legend i.dash { border-top-style: dashed; } .legend i.dot { width: 9px; height: 9px; border: 0; border-radius: 50%; background: var(--c); }
  .legend i.box { width: 12px; height: 10px; border: 1px solid var(--c); background: color-mix(in srgb, var(--c) 15%, white); }
</style>
