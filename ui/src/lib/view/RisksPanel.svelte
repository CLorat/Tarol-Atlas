<!-- @component The risk register: open risks first, then by level; findings not in the register yet, by rating. -->
<script lang="ts">
    import type { Analysis, Risk } from '../model/types';
    import { RISK_LEVELS, riskState, sortRisks } from './governance';
    import RiskPill from './RiskPill.svelte';

    interface Props {
        analysis: Analysis;
        onpick: (r: Risk) => void;
        onclose: () => void;
    }
    let { analysis, onpick, onclose }: Props = $props();

    const risks = $derived(sortRisks(analysis.landscape.risks));
    const byLevel = $derived.by(() => {
        const unrisked = analysis.findings.filter((f) => !f.risk && f.rating && f.severity !== 'info');
        return RISK_LEVELS.map((l) => [l, unrisked.filter((f) => f.rating?.level === l).length] as const).filter(
            ([, n]) => n > 0,
        );
    });
    const open = $derived(risks.filter((r) => !r.accepted && r.status !== 'closed').length);
</script>

<section class="panel bottom-panel" aria-label="Risk register">
    <div class="panel-head">
        <h4>Risk register</h4>
        <span class="small muted">
            {risks.length} risks · <span class={open ? 'danger-text' : 'ok-text'}>{open} not accepted</span> · as of
            {analysis.asOf}
        </span>
        <button class="close" onclick={onclose} aria-label="Close the risk register">✕</button>
    </div>
    <table class="tbl small flows">
        <thead>
            <tr><th>Risk</th><th>Level</th><th>Status</th><th>Owner</th><th>Covers</th></tr>
        </thead>
        <tbody>
            {#each risks as r (r.id)}
                {@const st = riskState(r)}
                <tr
                    class="clickable"
                    class:accepted={r.accepted || r.status === 'closed'}
                    tabindex="0"
                    onclick={() => {
                        onpick(r);
                    }}
                    onkeydown={(e) => {
                        if (e.key === 'Enter') onpick(r);
                    }}
                >
                    <td>
                        <b>{r.id}</b>
                        {r.title}
                        {#if r.reason ?? r.treatment}
                            <div class="muted">{r.accepted ? r.reason : (r.treatment ?? r.reason)}</div>
                        {/if}
                    </td>
                    <td><RiskPill level={r.level} /></td>
                    <td class={st.cls}>
                        {st.text}
                        {#if r.change}<div class="muted">change {r.change}</div>{/if}
                    </td>
                    <td>
                        {#if r.owner}{r.owner}{:else}<span class="danger-text">none</span>{/if}
                    </td>
                    <td class="muted">
                        {r.covers.length
                            ? `${r.findings.length} finding(s)`
                            : [...r.systems, ...r.elements].join(', ') || 'manual'}
                    </td>
                </tr>
            {/each}
        </tbody>
    </table>
    {#if byLevel.length > 0}
        <p class="small muted">
            Findings not in the register yet:
            {#each byLevel as [l, n] (l)}
                <span class="level-count"><RiskPill level={l} /> {n}</span>
            {/each}
            – see Checks, add them as a <code>risk</code> to accept or track them.
        </p>
    {/if}
</section>
