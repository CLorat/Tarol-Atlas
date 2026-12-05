<!-- @component The server's Markdown as text (markdown.ts): no HTML is injected. -->
<script lang="ts">
    import { blocks, type Inline } from './markdown';

    let { text }: { text: string } = $props();
    const parts = $derived(blocks(text));
</script>

{#snippet line(items: Inline[])}
    {#each items as i, n (n)}
        {#if i.kind === 'bold'}<strong>{i.text}</strong>
        {:else if i.kind === 'code'}<code>{i.text}</code>
        {:else if i.kind === 'italic'}<em>{i.text}</em>
        {:else if i.kind === 'link'}<a href={i.href} target="_blank" rel="noopener noreferrer">{i.text}</a>
        {:else}{i.text}{/if}
    {/each}
{/snippet}

<div class="md">
    {#each parts as b, n (n)}
        {#if b.kind === 'heading'}
            <div class="md-h md-h{b.level}" role="heading" aria-level={b.level + 1}>{@render line(b.inline)}</div>
        {:else if b.kind === 'item'}
            <div class="md-li" style:margin-left="{b.depth * 14}px">• {@render line(b.inline)}</div>
        {:else if b.kind === 'table'}
            <table class="tbl small">
                <thead>
                    <tr>
                        {#each b.head as c, k (k)}<th>{@render line(c)}</th>{/each}
                    </tr>
                </thead>
                <tbody>
                    {#each b.rows as r, k (k)}<tr>
                            {#each r as c, j (j)}<td>{@render line(c)}</td>{/each}
                        </tr>{/each}
                </tbody>
            </table>
        {:else if b.kind === 'rule'}
            <hr />
        {:else}
            <p>{@render line(b.inline)}</p>
        {/if}
    {/each}
</div>

<style>
    .md {
        font-size: 12.5px;
        line-height: 1.45;
    }
    .md p {
        margin: 4px 0 8px;
    }
    .md-h {
        font-weight: 600;
        margin: 10px 0 4px;
    }
    .md-h1,
    .md-h2 {
        font-size: 14px;
    }
    .md-li {
        margin: 2px 0;
    }
    .md table {
        margin: 4px 0 8px;
        border-collapse: collapse;
    }
    .md th,
    .md td {
        text-align: left;
        padding: 2px 8px 2px 0;
        border-bottom: 1px solid var(--line);
    }
    .md hr {
        border: 0;
        border-top: 1px solid var(--line);
    }
</style>
