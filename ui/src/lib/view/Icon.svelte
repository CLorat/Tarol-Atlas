<!--
  @component
  A Lucide icon by name, or an image (data URI or URL). Inside an SVG give `x`/`y`; in HTML leave them out.
-->
<script lang="ts">
    import { iconNode, isImage } from './icons.svelte';

    interface Props {
        name?: string | undefined;
        fallback?: string | undefined;
        size?: number;
        color?: string;
        x?: number | undefined;
        y?: number | undefined;
        /** In an SVG (`<svg>` is nested; images use `<image>`). */
        svg?: boolean;
    }

    let { name, fallback, size = 16, color = 'currentColor', x, y, svg = false }: Props = $props();
    const image = $derived(name !== undefined && isImage(name) ? name : undefined);
    const node = $derived(iconNode(name, fallback));
</script>

{#if image && svg}
    <image href={image} {x} {y} width={size} height={size} preserveAspectRatio="xMidYMid meet" />
{:else if image}
    <img src={image} width={size} height={size} alt="" class="icon-img" />
{:else}
    <svg
        {x}
        {y}
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        stroke-width={svg ? (2 * 24) / size : 2}
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
        class="icon"
    >
        {#each node as [tag, attrs], i (i)}
            <svelte:element this={tag} {...attrs} />
        {/each}
    </svg>
{/if}

<style>
    .icon,
    .icon-img {
        vertical-align: middle;
        flex: none;
    }
    .icon-img {
        object-fit: contain;
    }
</style>
