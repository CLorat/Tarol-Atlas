<!-- @component C / I / A chips coloured by protection level; the tooltip says where the level comes from. -->
<script lang="ts">
    import type { Analysis, Cia, CiaDim } from '../model/types';
    import { CIA_COLOR, CIA_DIM_LABEL, CIA_DIMS, ciaLabel, originText } from './governance';

    interface Props {
        cia: Pick<Cia, CiaDim> & { why?: Cia['why'] };
        a?: Analysis | undefined;
        small?: boolean;
    }
    let { cia, a, small = false }: Props = $props();
</script>

<span class="cia-chips" class:small>
    {#each CIA_DIMS as d (d)}
        <span
            class="cia-chip"
            style:background={CIA_COLOR[cia[d]]}
            title="{CIA_DIM_LABEL[d]}: {ciaLabel(cia[d])}{cia.why && a ? `\nfrom ${originText(cia.why[d], a)}` : ''}"
        >
            {d.toUpperCase()}{#if !small}<span class="cia-lvl">
                    {cia[d] === 'very-high' ? '++' : cia[d] === 'high' ? '+' : ''}
                </span>{/if}
        </span>
    {/each}
</span>
