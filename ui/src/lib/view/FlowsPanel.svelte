<!-- @component The servers view's needed firewall rules: one row per server-to-server flow that crosses a firewall. -->
<script lang="ts">
    import { formatPorts } from '../model/net';
    import type { Analysis } from '../model/types';
    import { download, filterFlows, flowsCsv, type FlowFilter } from './flows';

    interface Props {
        analysis: Analysis;
        base: Analysis;
        filter: FlowFilter;
        onfilter: (f: FlowFilter) => void;
        onclose: () => void;
        onpick: (flowId: string) => void;
    }
    let { analysis, base, filter, onfilter, onclose, onpick }: Props = $props();

    const all = $derived((analysis.view?.flows ?? []).filter((f) => f.filtered));
    const flows = $derived(filterFlows(all, filter));
    const missing = $derived(all.filter((f) => f.status !== 'allowed').length);
    const names = $derived(new Map(base.landscape.elements.map((e) => [e.id, e.name])));
    const name = (id: string) => names.get(id) ?? id;
</script>

<section class="panel bottom-panel" aria-label="Needed firewall rules">
    <div class="panel-head">
        <h4>Needed firewall rules</h4>
        <span class="small muted">
            {all.length} server flows cross a firewall ·
            <span class={missing ? 'danger-text' : 'ok-text'}>{missing} not allowed</span>
        </span>
        <select
            value={filter}
            onchange={(e) => {
                onfilter(e.currentTarget.value as FlowFilter);
            }}
            class="small"
            aria-label="Which flows"
        >
            <option value="all">all</option>
            <option value="missing">missing / denied</option>
            <option value="allowed">allowed</option>
        </select>
        <button
            class="small"
            onclick={() => {
                download(flowsCsv(base, flows), 'text/csv', 'firewall-flows.csv');
            }}
            title="Export as CSV, e.g. for a firewall change request"
        >
            ⤓ CSV
        </button>
        <button class="close" onclick={onclose} aria-label="Close the firewall rules">✕</button>
    </div>
    <table class="tbl small flows">
        <thead>
            <tr>
                <th><span class="sr-only">Status</span></th>
                <th>Source</th>
                <th>Destination</th>
                <th>Port</th>
                <th>Rule</th>
                <th>Needed by</th>
            </tr>
        </thead>
        <tbody>
            {#each flows as f (f.id)}
                <tr
                    class="clickable"
                    tabindex="0"
                    onclick={() => {
                        onpick(f.id);
                    }}
                    onkeydown={(e) => {
                        if (e.key === 'Enter') onpick(f.id);
                    }}
                >
                    <td title={f.status}>
                        {#if f.status === 'allowed'}<span class="ok-text" aria-label="allowed">✔</span>{:else}<span
                                class="danger-text"
                                aria-label={f.status}
                            >
                                ✖
                            </span>{/if}
                    </td>
                    <td>
                        <b>{name(f.from)}</b>
                        <div class="muted">{f.sources.join(' ')}</div>
                    </td>
                    <td>
                        <b>{name(f.to)}</b>
                        <div class="muted">{f.destinations.join(' ')}</div>
                    </td>
                    <td>
                        <code>{f.protocol}/{formatPorts(f.ports)}</code>
                        <div class="muted">{f.apps.join('/')}</div>
                    </td>
                    <td>
                        {#if f.rules.length}{#each f.rules as r (r)}<code>{r}</code>
                            {/each}{:else}<span class="danger-text"> missing </span>{/if}
                    </td>
                    <td class="muted" title={f.via.join('\n')}>{f.via.length} conn.</td>
                </tr>
            {/each}
        </tbody>
    </table>
</section>
