<!--
  @component
  The map page: the landscape map (systems and components) or its network view (segments and hosts, D-25), chosen by a
  switch above them and kept in the URL (`?view=network`), so a link or a reload shows the same view.
-->
<script lang="ts">
    import type { Translate } from '@clorat/tarol-design';
    import type { Snapshot } from '../landscape';
    import type { Lists } from '../lists';
    import { mapViewOf, withMapView } from '../url-state';
    import LandscapeMap from './LandscapeMap.svelte';
    import NetworkMap from './NetworkMap.svelte';

    interface Props {
        snapshot: Snapshot;
        t: Translate;
        lists: Lists;
    }
    const { snapshot, t, lists }: Props = $props();

    type View = 'systems' | 'network';
    let view = $state<View>(mapViewOf(location.search));
    function choose(v: View): void {
        view = v;
        history.replaceState(
            history.state,
            '',
            `${location.pathname}${withMapView(location.search, v)}${location.hash}`,
        );
    }
</script>

<div class="switch" role="group" aria-label={t('map.view')}>
    {#each ['systems', 'network'] as const as v (v)}
        <button
            type="button"
            aria-pressed={view === v}
            onclick={() => {
                choose(v);
            }}
        >
            {t(`map.view.${v}`)}
        </button>
    {/each}
</div>
{#if view === 'network'}
    <NetworkMap {snapshot} {t} />
{:else}
    <LandscapeMap {snapshot} {t} {lists} />
{/if}

<style>
    .switch {
        display: inline-flex;
        margin-block-end: var(--t-space-3);
        border: 1px solid var(--t-color-border-strong);
        border-radius: var(--t-radius-md, 6px);
        overflow: hidden;
    }
    button {
        padding: var(--t-space-1) var(--t-space-3);
        border: 0;
        background: var(--t-color-bg);
        color: var(--t-color-fg);
        font: inherit;
        cursor: pointer;
    }
    button + button {
        border-inline-start: 1px solid var(--t-color-border-strong);
    }
    button[aria-pressed='true'] {
        background: var(--t-color-accent);
        color: #ffffff;
    }
    button:focus-visible {
        outline: 2px solid var(--t-color-focus);
        outline-offset: -2px;
    }
</style>
