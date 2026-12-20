<script lang="ts">
  import { Handle, Position } from '@xyflow/svelte';
  import { PIN_H, HEAD_H } from './data';
  let { data }: { data: any } = $props();
</script>
<div class="n" style="height:{data.h}px">
  <div class="h">{data.label}</div>
  {#each data.inputs as q, i (q.id)}<Handle type="target" position={Position.Left} id={q.id} style="top:{HEAD_H + i * PIN_H + 9}px" /><span class="l" style="top:{HEAD_H + i * PIN_H + 2}px">{q.label}</span>{/each}
  {#each data.outputs as q, i (q.id)}<Handle type="source" position={Position.Right} id={q.id} style="top:{HEAD_H + i * PIN_H + 9}px" /><span class="r" style="top:{HEAD_H + i * PIN_H + 2}px">{q.label}</span>{/each}
</div>
<style>.n{width:180px;background:#fff;border:1px solid #345;border-radius:6px;position:relative;font-size:11px}.h{font-size:13px;padding:4px 8px}.l{position:absolute;left:8px}.r{position:absolute;right:8px}</style>
