<!-- @component Findings with severity, rating, code, file and the risk that covers them; clickable when `onpick` is given. -->
<script lang="ts">
    import { readable } from './contrast';
    import type { Finding, Risk } from '../model/types';
    import { riskState } from './governance';
    import RiskPill from './RiskPill.svelte';
    import { SEVERITY_COLOR, SEVERITY_ICON } from './theme';

    interface Props {
        findings: Finding[];
        risks?: Map<string, Risk> | undefined;
        onpick?: ((f: Finding) => void) | undefined;
    }
    let { findings, risks, onpick }: Props = $props();
    const where = (f: Finding) => (f.file ? ` · ${f.file}${f.line ? `:${f.line}` : ''}` : '');
</script>

<ul class="findings">
    {#each findings as f, i (i)}
        {@const r = f.risk ? risks?.get(f.risk) : undefined}
        <li class:accepted={f.accepted}>
            <svelte:element
                this={onpick ? 'button' : 'div'}
                class="finding"
                class:clickable={!!onpick}
                role={onpick ? undefined : 'group'}
                onclick={onpick
                    ? () => {
                          onpick(f);
                      }
                    : undefined}
            >
                <span
                    class="sev"
                    style:color={f.accepted ? '#15803d' : readable(SEVERITY_COLOR[f.severity])}
                    aria-label={f.accepted ? 'accepted' : f.severity}
                >
                    {f.accepted ? '✓' : SEVERITY_ICON[f.severity]}
                </span>
                <span class="finding-body">
                    <span class="finding-msg">
                        {#if f.rating}<RiskPill level={f.rating.level} />{/if}
                        {f.message}
                    </span>
                    <span class="muted small finding-meta">
                        {f.code}{where(f)}{#if r}<span class="small {riskState(r).cls}">
                                · {r.id}
                                {riskState(r).text}
                            </span>{/if}
                    </span>
                </span>
            </svelte:element>
        </li>
    {/each}
</ul>
