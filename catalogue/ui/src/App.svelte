<!--
  @component
  The catalogue over the generated Landscape client: the system map, the lists of milestone 1 and a system's detail. The
  route is the URL's hash (#/map, #/systems, #/systems/<id>), so every page can be linked to.
-->
<script lang="ts">
    import { createClient } from '@clorat/tarol-client';
    import { AppShell } from '@clorat/tarol-components';
    import { Button, getMessages } from '@clorat/tarol-design';
    import { setTarol } from '@clorat/tarol-svelte';
    import { findings as findingsOf } from './lib/findings';
    import type { Snapshot } from './lib/landscape';
    import { definitions } from './lib/lists';
    import ListScreen from './lib/ListScreen.svelte';
    import { LoadError, loadSnapshot } from './lib/load';
    import SystemDetail from './lib/SystemDetail.svelte';
    import SystemMap from './lib/SystemMap.svelte';

    // Same origin: the generated paths start with /api. Development: Landscape.Host signs every request in.
    const client = createClient({ baseUrl: '' });
    setTarol(client);
    const t = getMessages();
    const today = new Date().toISOString().slice(0, 10);
    const lists = definitions(t, today);
    const routes = ['systems', 'components', 'majors', 'stores', 'links'] as const;
    type ListRoute = (typeof routes)[number];
    type Route = ListRoute | 'map' | `system:${string}`;

    const routeOf = (hash: string): Route => {
        const system = /^#\/systems\/([0-9a-f-]{36})$/.exec(hash);
        if (system?.[1]) return `system:${system[1]}`;
        if (hash === '#/map') return 'map';
        return routes.find((r) => hash === `#/${r}`) ?? 'map';
    };
    let route = $state<Route>(routeOf(location.hash));

    let snapshot = $state.raw<Snapshot | null>(null);
    let loading = $state(false);
    let failure = $state<string | null>(null);
    const findings = $derived(snapshot ? findingsOf(snapshot, today) : []);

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
            <li><a href="#/map" aria-current={route === 'map' ? 'page' : undefined}>{t('app.map')}</a></li>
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
            {#if route === 'map'}
                <SystemMap snapshot={s} {findings} {t} />
            {:else if route.startsWith('system:')}
                <SystemDetail id={route.slice('system:'.length)} snapshot={s} {findings} {client} {t} />
            {:else if route === 'systems'}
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
            {:else if route === 'links'}
                {@const d = lists.links}
                <ListScreen
                    title={d.title}
                    rows={d.rows(s)}
                    columns={d.columns}
                    filters={d.filters}
                    sort={d.sort}
                    rowKey={d.rowKey}
                    file="links"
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
