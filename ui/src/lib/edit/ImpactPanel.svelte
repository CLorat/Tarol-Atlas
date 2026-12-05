<!-- @component What the session's change does compared with main (ADR-003 §3): risk, reasons and the report. -->
<script lang="ts">
    import { impact, type Draft, type ImpactResponse } from '../drafts';
    import RiskPill from '../view/RiskPill.svelte';
    import Markdown from './Markdown.svelte';
    import { track } from './track';

    /** `left`: where the panel starts, right of the open left panels. */
    let { draft, left = 64, onclose }: { draft: Draft; left?: number; onclose: () => void } = $props();

    let report = $state.raw<ImpactResponse | null>(null);
    let failure = $state<string | null>(null);

    $effect(() => {
        const id = draft.id;
        track(draft.revision); // computed again after every change
        void impact(id).then((a) => {
            if (a.ok) {
                report = a.value;
                failure = null;
            } else failure = a.problem.detail ?? 'The impact cannot be computed.';
        });
    });
</script>

<section
    class="panel bottom-panel impact-panel"
    aria-label="Impact of the change"
    style:left="{left}px"
    style:width="min(900px, calc(100% - {left + 460}px))"
>
    <div class="panel-head">
        <h4>Impact</h4>
        {#if report}
            <RiskPill level={report.report.risk} />
            <span class="small muted">main {report.base} → session {report.revision}</span>
        {/if}
        <button class="close" onclick={onclose} aria-label="Close the impact">✕</button>
    </div>
    {#if failure}
        <p class="danger-text small" role="alert">{failure}</p>
    {:else if !report}
        <p class="muted small" aria-busy="true">Comparing with main…</p>
    {:else}
        <Markdown text={report.markdown} />
    {/if}
</section>
