<!--
  @component
  A system's context drawn (ADR-005 §3 V2, D-18): its components with the interfaces they offer as ports, and the other
  systems' components that reach it or that it reaches, in their systems; each active link an arrow to the interface it
  attaches to. Laid out by ELK like the landscape map, drawn by the same canvas; a selected box offers its page.
-->
<script lang="ts">
    import { Button, type Translate } from '@clorat/tarol-design';
    import type { CanvasApi } from './elk-layout';
    import type { LandscapeGraph } from './landscape-graph';
    import { LayoutRunner } from './layout-runner.svelte';
    import MapCanvas from './MapCanvas.svelte';
    import { systemLook } from './canvas';

    interface Props {
        /** The system whose context it is. */
        system: string;
        graph: LandscapeGraph;
        /** The figure's accessible name. */
        label: string;
        t: Translate;
    }
    const { system, graph, label, t }: Props = $props();

    const layout = new LayoutRunner();
    $effect(() => {
        void layout.run(graph);
    });
    $effect(() => () => {
        layout.stop();
    });

    let selected = $state<string | undefined>(undefined);
    let canvas: CanvasApi | undefined = $state();
    const uid = $props.id();
    const chosen = $derived.by(() => {
        if (!selected) return undefined;
        for (const x of graph.systems) {
            if (x.id === selected) return { name: x.name, href: `#/systems/${x.id}` };
            const c = x.components.find((m) => m.id === selected);
            // this system's components have pages; another system's component opens its system
            if (c) return { name: c.name, href: x.id === system ? `#/components/${c.id}` : `#/systems/${x.id}` };
        }
        return undefined;
    });
    // as tall as the picture needs at its width, within limits
    const height = $derived(
        layout.placed ? `${String(Math.round(Math.min(Math.max(layout.placed.height + 40, 260), 640)))}px` : '260px',
    );
</script>

<figure class="context" aria-label={label}>
    <div class="toolbar">
        <Button
            variant="secondary"
            onclick={() => {
                canvas?.zoom(0.8);
            }}
        >
            {t('map.zoomOut')}
        </Button>
        <Button
            variant="secondary"
            onclick={() => {
                canvas?.zoom(1.25);
            }}
        >
            {t('map.zoomIn')}
        </Button>
        <Button
            variant="secondary"
            onclick={() => {
                canvas?.fit();
            }}
        >
            {t('map.fit')}
        </Button>
        {#if chosen}
            <span class="chosen" role="status">
                <strong>{chosen.name}</strong>
                <a href={chosen.href}>{t('map.open')}</a>
            </span>
        {/if}
    </div>
    {#if layout.failed}
        <p role="alert">{t('map.failed')}</p>
    {:else if layout.placed}
        <div style:block-size={height} class="frame">
            <MapCanvas
                bind:this={canvas}
                {graph}
                placed={layout.placed}
                look={systemLook(graph, 'lifecycle', t)}
                {selected}
                dimmed={() => false}
                caption={label}
                keys="{uid}-keys"
                onselect={(id: string | undefined) => {
                    selected = id;
                }}
            />
        </div>
    {:else}
        <div class="placeholder" style:block-size={height} aria-busy={layout.laying}></div>
    {/if}
    <p id="{uid}-keys" class="keys">{t('detail.contextKeys')}</p>
</figure>

<style>
    figure {
        margin: 0;
        display: grid;
        gap: var(--t-space-2);
    }
    .toolbar {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--t-space-3);
    }
    .chosen {
        display: inline-flex;
        gap: var(--t-space-2);
    }
    .frame {
        display: grid;
    }
    .frame :global(.canvas) {
        block-size: 100%;
    }
    .placeholder {
        background: var(--atlas-canvas);
        border: 1px solid var(--t-color-border);
    }
    .keys {
        margin: 0;
        font-size: var(--t-text-sm);
        color: var(--t-color-fg-muted);
    }
</style>
