<!-- @component C / I / A with level and where it comes from. -->
<script lang="ts">
    import { readable } from './contrast';
    import type { Analysis, Cia } from '../model/types';
    import { CIA_COLOR, CIA_DIM_LABEL, CIA_DIMS, ciaLabel, originText } from './governance';

    let { cia, a }: { cia: Cia; a: Analysis } = $props();
</script>

<table class="tbl small cia-table">
    <tbody>
        {#each CIA_DIMS as d (d)}
            <tr>
                <td style:width="110px">{CIA_DIM_LABEL[d]}</td>
                <td style:width="80px">
                    <span class="pill" style:color={readable(CIA_COLOR[cia[d]])} style:border-color={CIA_COLOR[cia[d]]}>
                        {ciaLabel(cia[d])}
                    </span>
                </td>
                <td class="muted">{originText(cia.why[d], a)}</td>
            </tr>
        {/each}
    </tbody>
</table>
