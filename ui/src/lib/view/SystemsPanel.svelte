<!-- @component Systems (focus, show only, hide) and business processes, with their protection needs. -->
<script lang="ts">
    import { readable } from './contrast';
    import type { Analysis } from '../model/types';
    import CiaChips from './CiaChips.svelte';
    import { CIA_COLOR } from './governance';
    import type { SystemFilter } from './graph';
    import Icon from './Icon.svelte';

    interface Props {
        base: Analysis;
        focus: string | null;
        filter: SystemFilter;
        onfocus: (key: string | null) => void;
        ontoggle: (kind: 'hidden' | 'only', id: string) => void;
        onclose: () => void;
    }
    let { base, focus, filter, onfocus, ontoggle, onclose }: Props = $props();
    const l = $derived(base.landscape);
    const sysName = (id: string) => l.systems.find((y) => y.id === id)?.name ?? id;
    const processTitle = (p: Analysis['landscape']['processes'][number]) =>
        `${p.description ?? ''}\nowner: ${p.owner ?? '–'} · ${p.hours ?? ''}${p.rto ? ` · RTO ${p.rto}` : ''}${p.rpo ? ` · RPO ${p.rpo}` : ''}`;
</script>

<section class="panel aspects" aria-label="Systems">
    <div class="panel-head">
        <h4>Systems</h4>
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
        <button class="close" onclick={onclose} aria-label="Close the systems panel">✕</button>
    </div>
    {#each l.systems as s (s.id)}
        {@const shared = l.elements.filter((e) => e.systems.includes(s.id) && e.systems.length > 1).length}
        <div class="aspect-row" class:focused={focus === s.id}>
            <button
                class="aspect-name"
                aria-pressed={focus === s.id}
                onclick={() => {
                    onfocus(focus === s.id ? null : s.id);
                }}
                title={s.description ?? 'Highlight members'}
            >
                <span class="html-tile" style:background={s.color}>
                    <Icon name={s.icon} fallback="layout-grid" size={13} color="#fff" />
                </span>
                <span>
                    {s.name}
                    <span class="muted small"> · {s.members.length} parts{shared ? ` · ${shared} shared` : ''}</span>
                </span>
            </button>
            {#if l.processes.length > 0}<CiaChips cia={s.cia} a={base} small />{/if}
            <span class="sys-ctl">
                <button
                    class:active={filter.only.has(s.id)}
                    aria-pressed={filter.only.has(s.id)}
                    onclick={() => {
                        ontoggle('only', s.id);
                    }}
                    title={filter.only.has(s.id)
                        ? 'Stop showing only this system'
                        : 'Show only this system (click more to add)'}
                >
                    only
                </button>
                <button
                    class:active={filter.hidden.has(s.id)}
                    aria-pressed={filter.hidden.has(s.id)}
                    aria-label="{filter.hidden.has(s.id) ? 'Show' : 'Hide'} {s.name}"
                    onclick={() => {
                        ontoggle('hidden', s.id);
                    }}
                    title={filter.hidden.has(s.id)
                        ? 'Show this system again'
                        : 'Hide this system (parts shared with other systems stay)'}
                >
                    <Icon name={filter.hidden.has(s.id) ? 'eye-off' : 'eye'} size={12} />
                </button>
            </span>
        </div>
    {/each}
    {#if l.processes.length > 0}
        <p class="small muted cia-legend">
            Protection needs: <span style:color={readable(CIA_COLOR.normal)}>■ normal</span>
            <span style:color={readable(CIA_COLOR.high)}>■ high</span>
            <span style:color={readable(CIA_COLOR['very-high'])}>■ very high</span>
        </p>
        <h4>Business processes</h4>
        {#each l.processes as p (p.id)}
            {@const key = 'process:' + p.id}
            <div class="aspect-row" class:focused={focus === key}>
                <button
                    class="aspect-name"
                    aria-pressed={focus === key}
                    onclick={() => {
                        onfocus(focus === key ? null : key);
                    }}
                    title={processTitle(p)}
                >
                    <span class="html-tile" style:background="#475569">
                        <Icon name="workflow" size={13} color="#fff" />
                    </span>
                    <span>
                        {p.name}
                        <span class="muted small"> · {p.systems.map(sysName).join(', ')}</span>
                    </span>
                </button>
                <CiaChips cia={p.cia} small />
            </div>
        {/each}
    {/if}
</section>
