<script lang="ts">
  import Chrome from './Chrome.svelte';
  import Canvas from './Canvas.svelte';
  import { options } from './options';
  let key = $state(location.hash.slice(1) || options[0]!.key);
  addEventListener('hashchange', () => (key = location.hash.slice(1)));
  (window as any).__keys = options.map((o) => o.key);
  const opt = $derived(options.find((o) => o.key === key) ?? options[0]!);
  const scene = $derived(opt.build());
  let canvas: Canvas | undefined = $state();
</script>
{#key opt.key}
  <Chrome view={opt.view} option={opt.label} {scene} onzoom={(z) => canvas?.zoom(z)}>
    {#if opt.custom}<opt.custom />{:else}<Canvas bind:this={canvas} {scene} fit={opt.fit ?? 'fit'} />{/if}
  </Chrome>
{/key}
