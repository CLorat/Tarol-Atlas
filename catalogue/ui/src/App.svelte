<!--
  @component
  The catalogue: the lists of milestone 1 over the generated Landscape client. The route is the URL's hash (#/systems),
  so a list can be linked to.
-->
<script lang="ts">
    import { createClient } from '@clorat/tarol-client';
    import { AppShell } from '@clorat/tarol-components';
    import { Button, getMessages } from '@clorat/tarol-design';
    import { setTarol } from '@clorat/tarol-svelte';
    import type { Snapshot } from './lib/landscape';
    import { definitions } from './lib/lists';
    import ListScreen from './lib/ListScreen.svelte';
    import { LoadError, loadSnapshot } from './lib/load';

    // Same origin: the generated paths start with /api. Development: Landscape.Host signs every request in.
    const client = createClient({ baseUrl: '' });
    setTarol(client);
    const t = getMessages();
    const today = new Date().toISOString().slice(0, 10);
    const lists = definitions(t, today);
    const routes = ['systems', 'components', 'majors', 'stores'] as const;
    type Route = (typeof routes)[number];

    const routeOf = (hash: string): Route => routes.find((r) => hash === `#/${r}`) ?? 'systems';
    let route = $state<Route>(routeOf(location.hash));

    let snapshot = $state.raw<Snapshot | null>(null);
    let loading = $state(false);
    let failure = $state<string | null>(null);

    async function reload(): Promise<void> {
        loading = true;
        try {
            snapshot = await loadSnapshot(client);
            failure = null;
        } catch (e) {
            failure = e instanceof LoadError ? e.code : 'error.generic';
        } finally {
            loading = false;
        }
    }

    $effect(() => {
        void reload();
        const changed = client.onChange(() => void reload());
        const hash = (): void => {
            route = routeOf(location.hash);
        };
        addEventListener('hashchange', hash);
        return () => {
            changed();
            removeEventListener('hashchange', hash);
        };
    });
</script>

<AppShell title={t('app.title')} navLabel={t('app.nav')}>
    {#snippet nav()}
        <ul class="nav">
            {#each routes as r (r)}
                <li><a href="#/{r}" aria-current={route === r ? 'page' : undefined}>{lists[r].title}</a></li>
            {/each}
        </ul>
    {/snippet}
    {#snippet actions()}
        <Button variant="ghost" {loading} onclick={() => void reload()}>{t('app.reload')}</Button>
    {/snippet}
    {#if failure}
        <p role="alert">{t(failure)}</p>
    {/if}
    {#if snapshot}
        {@const s = snapshot}
        {#key route}
            {#if route === 'systems'}
                {@const d = lists.systems}
                <ListScreen
                    title={d.title}
                    rows={d.rows(s)}
                    columns={d.columns}
                    filters={d.filters}
                    sort={d.sort}
                    rowKey={d.rowKey}
                    file="systems"
                    {loading}
                />
            {:else if route === 'components'}
                {@const d = lists.components}
                <ListScreen
                    title={d.title}
                    rows={d.rows(s)}
                    columns={d.columns}
                    filters={d.filters}
                    sort={d.sort}
                    rowKey={d.rowKey}
                    file="components"
                    {loading}
                />
            {:else if route === 'majors'}
                {@const d = lists.majors}
                <ListScreen
                    title={d.title}
                    rows={d.rows(s)}
                    columns={d.columns}
                    filters={d.filters}
                    sort={d.sort}
                    rowKey={d.rowKey}
                    file="frameworks-by-major"
                    {loading}
                />
            {:else}
                {@const d = lists.stores}
                <ListScreen
                    title={d.title}
                    rows={d.rows(s)}
                    columns={d.columns}
                    filters={d.filters}
                    sort={d.sort}
                    rowKey={d.rowKey}
                    file="databases-and-shares"
                    {loading}
                />
            {/if}
        {/key}
    {:else if !failure}
        <p aria-busy="true">{t('app.loading')}</p>
    {/if}
</AppShell>

<style>
    .nav {
        list-style: none;
        margin: 0;
        padding: 0;
        display: grid;
        gap: var(--t-space-1);
    }
    .nav a {
        display: block;
        padding: var(--t-space-2) var(--t-space-3);
        border-radius: var(--t-radius-2);
        color: var(--t-color-fg);
        text-decoration: none;
    }
    .nav a[aria-current='page'] {
        background: var(--t-color-bg-muted);
        font-weight: var(--t-weight-medium);
    }
</style>
