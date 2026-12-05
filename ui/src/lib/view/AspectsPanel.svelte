<!-- @component Cross-cutting aspects (SOC, AD, monitoring, backup …): coverage, gaps, and whether their flows are drawn. -->
<script lang="ts">
    import type { LandscapeIndex } from '../model/landscape-index';
    import type { Aspect } from '../model/types';
    import Icon from './Icon.svelte';

    interface Props {
        aspects: Aspect[];
        ix: LandscapeIndex;
        focus: string | null;
        drawn: Set<string>;
        onfocus: (id: string | null) => void;
        ondraw: (id: string) => void;
        onclose: () => void;
    }
    let { aspects, ix, focus, drawn, onfocus, ondraw, onclose }: Props = $props();
</script>

<section class="panel aspects" aria-label="Cross-cutting aspects">
    <div class="panel-head">
        <h4>Cross-cutting</h4>
        {#if focus}
            <button
                class="link small"
                onclick={() => {
                    onfocus(null);
                }}
            >
                clear focus
            </button>
        {/if}
        <button class="close" onclick={onclose} aria-label="Close the cross-cutting panel">✕</button>
    </div>
    {#each aspects as a (a.id)}
        <div class="aspect-row" class:focused={focus === a.id}>
            <button
                class="aspect-name"
                aria-pressed={focus === a.id}
                onclick={() => {
                    onfocus(focus === a.id ? null : a.id);
                }}
                title={a.description ?? 'Highlight coverage'}
            >
                <span class="html-tile" style:background={a.color}>
                    <Icon name={a.icon} fallback="layers" size={13} color="#fff" />
                </span>
                <span>
                    {a.name}
                    <span class="muted small">
                        · {a.members.length} covered{a.target ? ` → ${ix.name(a.target)}` : ''}
                    </span>
                    {#if a.gaps.length > 0}<span class="gap-count">
                            {a.gaps.length} gap{a.gaps.length > 1 ? 's' : ''}
                        </span>{/if}
                </span>
            </button>
            {#if a.target}
                <label class="small" title="Draw the generated connections">
                    <input
                        type="checkbox"
                        checked={drawn.has(a.id)}
                        onchange={() => {
                            ondraw(a.id);
                        }}
                    />
                    flows
                </label>
            {/if}
        </div>
    {/each}
</section>
