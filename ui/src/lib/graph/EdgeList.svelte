<!--
  @component
  The accessible alternative to a graph (D-103): the same edges as a table, each end with its pin, what the edge is and a
  line about it; every end links to its page.
-->
<script lang="ts">
    import { getMessages } from '@clorat/tarol-design';
    import type { Scene } from './scene';

    const { scene, caption }: { scene: Scene; caption: string } = $props();
    const t = getMessages();
    const byId = $derived(new Map(scene.nodes.map((n) => [n.id, n])));
    const kindOf = $derived(new Map(scene.legend.map((l) => [l.type, l.label])));
    const rows = $derived(
        scene.edges.map((e) => {
            const a = byId.get(e.from[0]),
                b = byId.get(e.to[0]);
            return {
                id: e.id,
                from: a,
                fromPin: a?.pins.find((p) => p.id === e.from[1])?.label ?? '',
                to: b,
                toPin: b?.pins.find((p) => p.id === e.to[1])?.label ?? '',
                kind: kindOf.get(e.type) ?? e.type,
                summary: e.summary,
                dashed: e.dashed === true,
            };
        }),
    );
</script>

<table class="edges">
    <caption>{caption}</caption>
    <thead>
        <tr>
            <th scope="col">{t('graph.list.from')}</th>
            <th scope="col">{t('graph.list.pin')}</th>
            <th scope="col">{t('graph.list.to')}</th>
            <th scope="col">{t('graph.list.pin')}</th>
            <th scope="col">{t('graph.list.kind')}</th>
            <th scope="col">{t('graph.list.what')}</th>
        </tr>
    </thead>
    <tbody>
        {#each rows as r (r.id)}
            <tr>
                <td>
                    {#if r.from?.href}<a href={r.from.href}>{r.from.title}</a>{:else}{r.from?.title}{/if}
                </td>
                <td>{r.fromPin}</td>
                <td>
                    {#if r.to?.href}<a href={r.to.href}>{r.to.title}</a>{:else}{r.to?.title}{/if}
                </td>
                <td>{r.toPin}</td>
                <td>{r.kind}{r.dashed ? ` (${t('graph.list.oneSide')})` : ''}</td>
                <td>{r.summary}</td>
            </tr>
        {/each}
    </tbody>
</table>

<style>
    .edges {
        border-collapse: collapse;
        width: 100%;
        font-size: var(--t-text-sm);
    }
    caption {
        text-align: left;
        font-weight: 650;
        padding: 6px 0;
    }
    th,
    td {
        text-align: left;
        padding: 4px 8px;
        border-bottom: 1px solid var(--t-color-border);
    }
</style>
