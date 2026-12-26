<!--
  @component
  The parts of a long page as tabs (D-140), each with its number of rows, and each able to go into a browser window of its own.
  The tab is in the address (`?part=hosts`), so a link leads to it and Back and a reload come back to it. It is not `?tab=`:
  that is ScreenApp's, which makes the page anew for another one and would read its lists again. Choosing a tab replaces the
  address, so Back leaves the page.
-->
<script module lang="ts">
    /** One part of the page. */
    export interface PageTab {
        /** Its name in the address. */
        id: string;
        /** Its title. */
        title: string;
        /** The number of its rows, shown behind the title. */
        count?: number;
    }
</script>

<script lang="ts">
    import { hashPath, hashQuery } from '@clorat/tarol-components';
    import { UndockTabs } from '@clorat/tarol-design';
    import type { Snippet } from 'svelte';

    interface Props {
        /** The tab list's accessible name: the page's title. */
        label: string;
        tabs: readonly PageTab[];
        /** Renders a part; receives its id. */
        children: Snippet<[string]>;
    }
    const { label, tabs, children: part }: Props = $props();
    let place = $state<HTMLElement>();
    const inAddress = (): string | undefined => hashQuery(location.hash).get('part') ?? undefined;
    const path = hashPath(location.hash);
    let selected = $state(inAddress());
    // a page in a window of its own has no address: the one here is the app's
    const out = (): boolean => place?.ownerDocument !== document;

    function remember(id: string): void {
        if (out()) return;
        history.replaceState(history.state, '', `${location.hash.replace(/\?.*$/, '')}?part=${id}`);
    }
    /** The page is kept while a tab of it is in a window (PageWindows); a link or Back may then lead to another tab. */
    function follow(): void {
        if (!out() && hashPath(location.hash) === path) selected = inAddress() ?? selected;
    }
</script>

<svelte:window onhashchange={follow} />
<div bind:this={place}>
    <UndockTabs
        {label}
        tabs={tabs.map((x) => ({
            id: x.id,
            label: x.count === undefined ? x.title : `${x.title} (${String(x.count)})`,
        }))}
        bind:selected
        onchange={remember}
    >
        {#snippet children(id, out)}
            {#if out}<h1>{tabs.find((x) => x.id === id)?.title}</h1>{/if}
            {@render part(id)}
        {/snippet}
    </UndockTabs>
</div>
