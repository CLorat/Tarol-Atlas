<!-- @component Vendors, suppliers, SaaS providers, hosters and contractors: what they provide or support, the contract and
     the data processing agreement, with the findings about them. -->
<script lang="ts">
    import type { Analysis, Vendor } from '../model/types';
    import { vendorFindings } from './vendors';

    interface Props {
        analysis: Analysis;
        focus: string | null;
        onpick: (v: Vendor) => void;
        onclose: () => void;
    }
    let { analysis, focus, onpick, onclose }: Props = $props();

    const l = $derived(analysis.landscape);
    const vendors = $derived([...(l.vendors ?? [])].sort((a, b) => a.name.localeCompare(b.name)));
    const issues = $derived(vendorFindings(analysis));
    const sysName = (id: string) => l.systems.find((s) => s.id === id)?.name ?? id;
    const elName = (id: string) => l.elements.find((e) => e.id === id)?.name ?? id;
    const saasWithout = $derived(analysis.findings.filter((f) => f.code === 'saas-without-vendor'));
</script>

<section class="panel bottom-panel" aria-label="Vendors">
    <div class="panel-head">
        <h4>Vendors</h4>
        <span class="small muted">{vendors.length} vendors · as of {analysis.asOf}</span>
        <button class="close" onclick={onclose} aria-label="Close the vendors panel">✕</button>
    </div>
    <table class="tbl small flows">
        <thead>
            <tr>
                <th>Vendor</th><th>Roles</th><th>Provides / supports</th><th>Contract</th><th>DPA</th><th>Contact</th>
            </tr>
        </thead>
        <tbody>
            {#each vendors as v (v.id)}
                {@const found = issues.get(v.id) ?? []}
                {@const contract = found.find((f) => f.code === 'contract-expired' || f.code === 'contract-notice')}
                {@const dpa = found.find((f) => f.code === 'vendor-without-dpa')}
                <tr
                    class="clickable"
                    class:selected={focus === 'vendor:' + v.id}
                    tabindex="0"
                    aria-selected={focus === 'vendor:' + v.id}
                    onclick={() => {
                        onpick(v);
                    }}
                    onkeydown={(e) => {
                        if (e.key === 'Enter') onpick(v);
                    }}
                >
                    <td>
                        <b>{v.name}</b>
                        {#if v.description}<div class="muted">{v.description}</div>{/if}
                    </td>
                    <td>{v.roles.join(', ') || 'vendor'}</td>
                    <td>
                        {[...v.systems.map(sysName), ...v.elements.map(elName)].join(', ') || '–'}
                    </td>
                    <td class={contract ? (contract.code === 'contract-expired' ? 'danger-text' : 'warn-text') : ''}>
                        {#if v.contract}
                            {#if v.contract.id}<div>{v.contract.id}</div>{/if}
                            {#if v.contract.ends}<div class="nowrap">ends {v.contract.ends}</div>{/if}
                            {#if v.contract.noticeBy}<div class="muted nowrap">
                                    notice by {v.contract.noticeBy}
                                </div>{/if}
                            {#if v.contract.sla}<div class="muted">SLA {v.contract.sla}</div>{/if}
                            {#if contract}<div title={contract.message}>{contract.code}</div>{/if}
                        {:else}
                            <span class="muted">–</span>
                        {/if}
                    </td>
                    <td class={dpa ? 'danger-text' : v.dpa ? 'ok-text' : 'muted'} title={dpa?.message}>
                        {v.dpa === true ? 'yes' : v.dpa === false ? 'no' : '–'}
                    </td>
                    <td class="muted">
                        {[v.contact, v.support].filter(Boolean).join(' · ') || '–'}
                        {#if v.url}<div><a href={v.url} target="_blank" rel="noreferrer">{v.url}</a></div>{/if}
                    </td>
                </tr>
            {/each}
        </tbody>
    </table>
    {#if saasWithout.length > 0}
        <p class="small muted">
            <span class="warn-text">No vendor named for</span>
            {saasWithout.flatMap((f) => f.refs).join(', ')} – add <code>vendor &lt;id&gt;</code>.
        </p>
    {/if}
</section>
