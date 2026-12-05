<!-- @component Legend: element kinds, connection types (also a filter), interface exposure, zone trust, edge markers. -->
<script lang="ts">
    import type { ConnectionType, ElementKind } from '../model/types';
    import Icon from './Icon.svelte';
    import { KIND_ICON } from './icons.svelte';
    import {
        CONNECTION_COLORS,
        CONNECTION_DASH,
        CONNECTION_LABEL,
        EXPOSURE_STYLE,
        KIND_COLOR,
        TRUST_STYLE,
    } from './theme';

    interface Props {
        kinds: ElementKind[];
        types: Set<ConnectionType>;
        ontype: (t: ConnectionType) => void;
        onclose: () => void;
    }
    let { kinds, types, ontype, onclose }: Props = $props();
    const ALL = Object.keys(CONNECTION_LABEL) as ConnectionType[];
</script>

<section class="panel legend" aria-label="Legend">
    <div class="panel-head">
        <h4>Element kinds</h4>
        <button class="close" onclick={onclose} aria-label="Close the legend">✕</button>
    </div>
    <div class="kind-grid">
        {#each kinds as k (k)}
            <div class="legend-row">
                <span class="html-tile small-tile" style:background={KIND_COLOR[k] ?? '#475569'}>
                    <Icon fallback={KIND_ICON[k]} size={12} color="#fff" />
                </span>
                {k}
            </div>
        {/each}
    </div>
    <h4>Connection types</h4>
    {#each ALL as t (t)}
        <label class="legend-row">
            <input
                type="checkbox"
                checked={types.has(t)}
                onchange={() => {
                    ontype(t);
                }}
            />
            <svg width="34" height="10" aria-hidden="true">
                <line
                    x1="0"
                    y1="5"
                    x2="34"
                    y2="5"
                    stroke={CONNECTION_COLORS[t]}
                    stroke-width="2"
                    stroke-dasharray={CONNECTION_DASH[t]}
                />
            </svg>
            {CONNECTION_LABEL[t]}
        </label>
    {/each}
    <h4>Interface exposure</h4>
    {#each Object.entries(EXPOSURE_STYLE) as [k, v] (k)}
        <div class="legend-row"><span class="swatch" style:background={v.color}></span> {v.icon} {v.label}</div>
    {/each}
    <h4>Connectors</h4>
    <div class="legend-row small">
        ● outbound (header) · ■ interface (its row, left or right) · □ inbound without an interface
    </div>
    <h4>Zone trust</h4>
    {#each Object.entries(TRUST_STYLE) as [k, v] (k)}
        <div class="legend-row">
            <span class="swatch zone" style:background={v.fill} style:border-color={v.stroke}></span>
            {v.label}
        </div>
    {/each}
    <h4>Edge labels</h4>
    <div class="legend-row small">🧱 crosses a firewall · 🔓 plaintext · ❔ encryption not declared</div>
    <div class="legend-row small">🌐 reachable from the internet · +n hops from the internet</div>
    <p class="muted small">
        Double-click a container to collapse / expand. Drag to pan, wheel to zoom. Press <kbd>?</kbd> for all shortcuts.
    </p>
</section>
