<!--
  @component
  Protection needs as Atlas's C/I/A chips: one letter per dimension on the colour of its level (normal, high, very high),
  "+" for high and "++" for very high, so the level reads without colour too. The title names each dimension and level.
-->
<script lang="ts">
    import type { Translate } from '@clorat/tarol-design';
    import type { ProtectionNeed } from './api';

    interface Props {
        confidentiality: ProtectionNeed;
        integrity: ProtectionNeed;
        availability: ProtectionNeed;
        t: Translate;
    }
    const { confidentiality, integrity, availability, t }: Props = $props();
    const dims = $derived([
        { letter: 'C', key: 'col.confidentiality', need: confidentiality },
        { letter: 'I', key: 'col.integrity', need: integrity },
        { letter: 'A', key: 'col.availability', need: availability },
    ]);
    const mark: Record<ProtectionNeed, string> = { Normal: '', High: '+', VeryHigh: '++' };
    const title = $derived(dims.map((d) => `${t(d.key)}: ${t(`enum.ProtectionNeed.${d.need}`)}`).join(', '));
</script>

<span class="cia" {title} role="img" aria-label={title}>
    {#each dims as d (d.letter)}
        <span class="chip need-{d.need}" aria-hidden="true">{d.letter}{mark[d.need]}</span>
    {/each}
</span>

<style>
    .cia {
        display: inline-flex;
        gap: 3px;
    }
    .chip {
        min-width: 1.5em;
        padding: 0 4px;
        border-radius: 4px;
        color: #ffffff;
        font-size: var(--t-text-xs);
        font-weight: var(--t-weight-bold);
        line-height: 1.5;
        text-align: center;
    }
    .need-Normal {
        background: var(--atlas-cia-normal);
    }
    .need-High {
        background: var(--atlas-cia-high);
    }
    .need-VeryHigh {
        background: var(--atlas-cia-very-high);
    }
</style>
