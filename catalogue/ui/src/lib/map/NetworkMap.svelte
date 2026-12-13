<!--
  @component
  The network view of the landscape map (D-25, ADR-006 E-21): the segments as areas, lowest trust first, the hosts in them,
  and an arrow for the active links between the components on two hosts, laid out by ELK like the system map. An arrow
  from a segment of lower trust into one of higher trust is drawn dashed in amber with a badge; the list below names every
  arrow and the segments it crosses. Shown, never reported (D-22). A search fades the hosts it doesn't find (by the host's,
  its segment's or its components' names); a selected host opens its page.
-->
<script lang="ts">
    import { Button, Checkbox, Select, TextField, type Translate } from '@clorat/tarol-design';
    import { environmentOrder, type Snapshot } from '../landscape';
    import { trustLevels } from '../network';
    import type { CanvasApi } from './elk-layout';
    import { LayoutRunner } from './layout-runner.svelte';
    import MapCanvas from './MapCanvas.svelte';
    import { networkGraph, networkLook, NO_SEGMENT, trustColour, type NetHost } from './network-graph';
    import { downloadSvg } from './svg-export';

    interface Props {
        snapshot: Snapshot;
        t: Translate;
    }
    const { snapshot, t }: Props = $props();

    // only one environment's hosts (D-34): "show me only production"
    let environment = $state<string>('all');
    // the network devices, their connections, the segments a firewall separates and the switch a host hangs on (D-38 … D-40)
    let devices = $state(true);
    const graph = $derived(
        networkGraph(
            snapshot,
            environmentOrder.find((e) => e === environment),
            { devices },
        ),
    );
    const look = $derived(networkLook(graph, t));
    let search = $state<string | null>('');
    let selected = $state<string | undefined>(undefined);

    const layout = new LayoutRunner();
    $effect(() => {
        void layout.run(graph);
    });
    $effect(() => () => {
        layout.stop();
    });

    const segmentOf = $derived(
        new Map(graph.systems.flatMap((x) => [[x.id, x] as const, ...x.components.map((h) => [h.id, x] as const)])),
    );
    const hosts = $derived(new Map(graph.systems.flatMap((x) => x.components.map((h) => [h.id, h] as const))));
    const boxName = (id: string): string => hosts.get(id)?.name ?? segmentOf.get(id)?.name ?? id;
    const segmentName = (id: string): string => {
        const x = segmentOf.get(id);
        return !x ? '' : x.id === NO_SEGMENT ? t('network.noSegment') : x.remote ? t('network.remote') : x.name;
    };
    const needle = $derived((search ?? '').trim().toLocaleLowerCase());
    const found = (id: string): boolean => {
        if (needle === '') return true;
        const h = hosts.get(id);
        const texts = [segmentName(id), ...(h ? [h.name, ...h.components] : [])];
        if (!h) texts.push(...(segmentOf.get(id)?.components.map((m) => m.name) ?? []));
        return texts.some((s) => s.toLocaleLowerCase().includes(needle));
    };
    const ups = $derived(graph.arrows.filter((a) => a.crossing === 'up').length);
    let canvas: CanvasApi | undefined = $state();
    const chosen = $derived(selected ? hosts.get(selected) : undefined);
    // a box's own page: a host's, a network device's (D-38), a wireless network's (D-41) or a client network's
    const openHref = (h: NetHost): string =>
        h.kind !== null
            ? `#/hosts/${h.id}`
            : h.endDevice
              ? `#/devices/${h.id}`
              : h.device
                ? `#/network-devices/${h.id}`
                : h.wireless
                  ? `#/wireless/${h.id}`
                  : `#/client-networks/${h.id}`;
</script>

<section aria-labelledby="network-title" class="map">
    <h1 id="network-title">{t('network.title')}</h1>
    <p class="hint">{t('network.hint')}</p>

    <div class="toolbar">
        <Select
            label={t('col.environment')}
            options={[
                { value: 'all', label: t('environment.all') },
                ...environmentOrder.map((e) => ({ value: e, label: t(`enum.EnvironmentKind.${e}`) })),
            ]}
            bind:value={environment}
        />
        <Checkbox label={t('network.showDevices')} bind:checked={devices} />
        <TextField label={t('map.search')} type="search" bind:value={search} />
        <div class="buttons">
            <Button variant="secondary" onclick={() => canvas?.zoom(0.8)}>{t('map.zoomOut')}</Button>
            <Button variant="secondary" onclick={() => canvas?.zoom(1.25)}>{t('map.zoomIn')}</Button>
            <Button variant="secondary" onclick={() => canvas?.fit()}>{t('map.fit')}</Button>
            <Button
                variant="secondary"
                disabled={!layout.placed}
                onclick={() => {
                    const svg = canvas?.svg();
                    if (svg && layout.placed) downloadSvg(svg, layout.placed, 'network-view');
                }}
            >
                {t('map.download')}
            </Button>
        </div>
    </div>

    <p class="status" aria-live="polite">
        {#if layout.failed}
            <span role="alert">{t('map.failed')}</span>
        {:else if layout.laying && !layout.placed}
            {t('map.laying')}
        {:else}
            {t('network.counts', {
                segments: graph.systems.filter((x) => !x.remote && !x.devices && x.id !== NO_SEGMENT).length,
                hosts: [...hosts.values()].filter((h) => h.kind !== null).length,
                devices: [...hosts.values()].filter((h) => h.endDevice).length,
                remote: graph.systems.filter((x) => x.remote).length,
                wireless: [...hosts.values()].filter((h) => h.wireless).length,
                arrows: graph.arrows.length,
                up: ups,
            })}
        {/if}
    </p>

    {#if chosen}
        <div class="selection" role="group" aria-label={t('map.selection')}>
            <strong>{chosen.name}</strong>
            <span>{chosen.components.join(', ')}</span>
            <a href={openHref(chosen)}>
                {t('map.open')}
            </a>
        </div>
    {/if}

    <figure aria-label={t('network.title')}>
        {#if layout.placed}
            <MapCanvas
                bind:this={canvas}
                {graph}
                placed={layout.placed}
                {look}
                upLabel={t('crossing.up')}
                selected={selected && hosts.has(selected) ? selected : undefined}
                dimmed={(id: string) => !found(id)}
                caption={t('network.title')}
                keys="network-keys"
                onselect={(id: string | undefined) => {
                    selected = id;
                }}
            />
        {:else}
            <div class="placeholder" aria-busy={layout.laying}></div>
        {/if}
        <p id="network-keys" class="keys">{t('map.keys')}</p>
    </figure>

    <ul class="legend" aria-label={t('map.legend')}>
        {#each trustLevels as level (level)}
            <li>
                <span class="swatch" style:background={trustColour(level)} aria-hidden="true"></span>{t(
                    `enum.TrustLevel.${level}`,
                )}
            </li>
        {/each}
        <li><span class="line" aria-hidden="true"></span>{t('crossing.up')}</li>
    </ul>

    <details open>
        <summary>{t('map.arrows')}</summary>
        <ul class="arrows">
            {#each graph.arrows as a (a.id)}
                <li data-crossing={a.crossing}>
                    {`${boxName(a.source)} (${segmentName(a.source)}) → ${boxName(a.target)}${hosts.has(a.target) ? ` (${segmentName(a.target)})` : ''}`}{#if a.crossing === 'up'}<strong
                            class="up"
                        >
                            · {t('crossing.upNote')}
                        </strong>{/if}: {a.links.length === 0
                        ? t('network.mayReachShort')
                        : a.links.map((l) => `${l.source} → ${l.target}`).join(', ')}
                </li>
            {/each}
        </ul>
    </details>
</section>

<style>
    .map {
        display: grid;
        gap: var(--t-space-3);
    }
    h1 {
        margin: 0;
        font-size: var(--t-text-xl);
    }
    .hint,
    .status,
    .keys {
        margin: 0;
        color: var(--t-color-fg-muted);
    }
    .keys {
        font-size: var(--t-text-sm);
    }
    .selection,
    .toolbar,
    .buttons {
        display: flex;
        flex-wrap: wrap;
        align-items: end;
        gap: var(--t-space-3);
        margin: 0;
    }
    .selection {
        align-items: center;
        padding: var(--t-space-2) var(--t-space-3);
        border: 1px solid var(--t-color-border);
        border-radius: var(--t-radius-md, 6px);
        background: var(--t-color-bg-subtle);
    }
    figure {
        margin: 0;
        display: grid;
        gap: var(--t-space-2);
    }
    .placeholder {
        block-size: max(28rem, calc(100vh - 17rem));
        background: var(--atlas-canvas);
        border: 1px solid var(--t-color-border);
    }
    .legend {
        display: flex;
        flex-wrap: wrap;
        gap: var(--t-space-4);
        margin: 0;
        padding: 0;
        list-style: none;
        font-size: var(--t-text-sm);
    }
    .swatch {
        display: inline-block;
        inline-size: 0.75rem;
        block-size: 0.75rem;
        margin-inline-end: var(--t-space-2);
        border-radius: 2px;
        vertical-align: middle;
    }
    .line {
        display: inline-block;
        inline-size: 1.5rem;
        margin-inline-end: var(--t-space-2);
        border-block-start: 2px dashed var(--atlas-crossing-up);
        vertical-align: middle;
    }
    .up {
        color: var(--t-color-warning);
    }
</style>
