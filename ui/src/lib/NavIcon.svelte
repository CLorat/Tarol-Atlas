<!--
  A menu icon: a 24×24 outline drawn in the link's colour (AppShell sizes an svg in a navigation link to 1.25em), taken over
  from legacy/v1. Decorative: the link's text names it, so it is hidden from assistive technology.
-->
<script lang="ts">
    import { iconPath, type IconName } from './icons';

    const { name }: { name: IconName } = $props();
</script>

<svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.75"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    focusable="false"
>
    <path d={iconPath(name)} />
</svg>
