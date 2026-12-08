<!--
  @component
  The catalogue over the generated Landscape client: ScreenApp from the model's screens (navigation, routes, the detail
  pages and the command forms of every aggregate), with the catalogue's own pages where it computes more than the server
  lists: each list over the snapshot (inherited protection needs, what uses what), the system map, the databases and
  shares, the findings and a system's page. The route is the URL's hash (#/map, #/systems, #/systems/<id>).
-->
<script lang="ts">
    import type { Snippet } from 'svelte';
    import { createClient } from '@clorat/tarol-client';
    import { ScreenApp } from '@clorat/tarol-components';
    import { Button, getMessages } from '@clorat/tarol-design';
    import { query, setTarol, type Form } from '@clorat/tarol-svelte';
    import { requests, rules, shapes } from './lib/api';
    import { findings as findingsOf } from './lib/findings';
    import InterfacePicker from './lib/InterfacePicker.svelte';
    import type { Snapshot } from './lib/landscape';
    import LandscapeList from './lib/LandscapeList.svelte';
    import NavIcon from './lib/NavIcon.svelte';
    import { definitions } from './lib/lists';
    import { LoadError, loadSnapshot } from './lib/load';
    import ScreenCommands from './lib/ScreenCommands.svelte';
    import SystemDetail from './lib/SystemDetail.svelte';
    import SystemMap from './lib/SystemMap.svelte';
    import { app } from './lib/tarol/screens';
    import { en as texts } from './lib/tarol/messages';

    // Same origin: the generated paths start with /api. Development: Landscape.Host signs every request in.
    const client = createClient({ baseUrl: '' });
    setTarol(client);
    const t = getMessages();
    const today = new Date().toISOString().slice(0, 10);
    const lists = definitions(t, today);
    // the caller's roles decide which screens and commands are offered (the server decides what is allowed)
    const me = query<{ roles: string[] }>(() => requests.tarolMe());
    const roles = $derived(me.value?.roles ?? []);
    let route = $state(location.hash);
    const current = $derived(route === '' || route === '#/' ? '#/map' : route);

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
            route = location.hash;
        };
        addEventListener('hashchange', hash);
        return () => {
            changed();
            removeEventListener('hashchange', hash);
        };
    });
</script>

<!-- a page over the snapshot: a message while it loads or after it failed -->
{#snippet ready(page: Snippet<[Snapshot]>)}
    {#if failure}<p role="alert">{t(failure)}</p>{/if}
    {#if snapshot}
        {@render page(snapshot)}
    {:else if !failure}
        <p aria-busy="true">{t('app.loading')}</p>
    {/if}
{/snippet}

<!-- a computed list (its page in `page`), with the screen's creating commands where it stands for a read of the model -->
{#snippet list(page: Snippet<[Snapshot]>, read?: string)}
    {#if read}<ScreenCommands {read} />{/if}
    {@render ready(page)}
{/snippet}

{#snippet systemList(s: Snapshot)}<LandscapeList
        definition={lists.systems}
        snapshot={s}
        file="systems"
        read="systems"
    />{/snippet}
{#snippet componentList(s: Snapshot)}<LandscapeList
        definition={lists.components}
        snapshot={s}
        file="components"
    />{/snippet}
{#snippet linkList(s: Snapshot)}<LandscapeList
        definition={lists.links}
        snapshot={s}
        file="links"
        read="links"
    />{/snippet}
{#snippet majorList(s: Snapshot)}<LandscapeList
        definition={lists.majors}
        snapshot={s}
        file="frameworks-by-major"
    />{/snippet}
{#snippet accountList(s: Snapshot)}<LandscapeList definition={lists.accounts} snapshot={s} file="accounts" />{/snippet}
{#snippet certificateList(s: Snapshot)}<LandscapeList
        definition={lists.certificates}
        snapshot={s}
        file="certificates"
        read="certificates"
    />{/snippet}
{#snippet vendorList(s: Snapshot)}<LandscapeList definition={lists.vendors} snapshot={s} file="vendors" />{/snippet}
{#snippet storeList(s: Snapshot)}<LandscapeList
        definition={lists.stores}
        snapshot={s}
        file="databases-and-shares"
    />{/snippet}
{#snippet findingList(s: Snapshot)}<LandscapeList definition={lists.findings} snapshot={s} file="findings" />{/snippet}
{#snippet systems()}{@render list(systemList, 'systems')}{/snippet}
{#snippet components()}{@render list(componentList, 'components')}{/snippet}
{#snippet links()}{@render list(linkList, 'links')}{/snippet}
{#snippet majors()}{@render list(majorList, 'frameworks')}{/snippet}
{#snippet accounts()}{@render list(accountList, 'accounts')}{/snippet}
{#snippet certificates()}{@render list(certificateList, 'certificates')}{/snippet}
{#snippet vendors()}{@render list(vendorList, 'vendors')}{/snippet}
{#snippet stores()}{@render list(storeList)}{/snippet}
{#snippet findingPage()}{@render list(findingList)}{/snippet}
{#snippet mapPage(s: Snapshot)}<SystemMap snapshot={s} {findings} {t} />{/snippet}
{#snippet map()}{@render ready(mapPage)}{/snippet}
{#snippet system(params: Readonly<Record<string, string>>)}
    {#snippet page(s: Snapshot)}<SystemDetail id={params['id'] ?? ''} snapshot={s} {findings} {t} />{/snippet}
    {@render ready(page)}
{/snippet}
<!-- a link's interface, named with its component and what it offers (the default picker shows the bare name) -->
{#snippet interfacePicker(form: Form<Record<string, unknown>, unknown>, path: string, label: string)}
    <InterfacePicker {form} {path} {label} interfaces={snapshot?.interfaces ?? []} />
{/snippet}
<!-- AddLink's target: the chosen interface's component, not a second choice that could disagree with it -->
{#snippet targetOfInterface(form: Form<Record<string, unknown>, unknown>, path: string, label: string)}
    <InterfacePicker
        {form}
        {path}
        {label}
        interfaces={snapshot?.interfaces ?? []}
        show="target"
        pending={t('link.targetFromInterface')}
    />
{/snippet}
<!-- a component's frameworks by name and major (the generated detail shows a record's reference as its id) -->
{#snippet systemsIcon()}<NavIcon name="SystemsScreen" />{/snippet}
{#snippet componentsIcon()}<NavIcon name="ComponentsScreen" />{/snippet}
{#snippet frameworksIcon()}<NavIcon name="FrameworksScreen" />{/snippet}
{#snippet accountsIcon()}<NavIcon name="AccountsScreen" />{/snippet}
{#snippet certificatesIcon()}<NavIcon name="CertificatesScreen" />{/snippet}
{#snippet vendorsIcon()}<NavIcon name="VendorsScreen" />{/snippet}

<ScreenApp
    {app}
    api={{ requests, rules, shapes }}
    {roles}
    {texts}
    title={t('app.title')}
    navLabel={t('app.nav')}
    home="/map"
    routes={{ '/map': map, '/stores': stores, '/findings': findingPage, '/systems/:id': system }}
    pages={{ systems, components, links, frameworks: majors, accounts, certificates, vendors }}
    inputs={{ interface: interfacePicker, target: targetOfInterface }}
    icons={{
        SystemsScreen: systemsIcon,
        ComponentsScreen: componentsIcon,
        FrameworksScreen: frameworksIcon,
        AccountsScreen: accountsIcon,
        CertificatesScreen: certificatesIcon,
        VendorsScreen: vendorsIcon,
    }}
>
    {#snippet nav()}
        {#each [['/map', 'map', t('app.map')], ['/findings', 'findings', lists.findings.title], ['/stores', 'stores', lists.stores.title]] as const as [to, icon, label] (to)}
            <li>
                <a href="#{to}" aria-current={current === `#${to}` ? 'page' : undefined}>
                    <NavIcon name={icon} />{label}
                </a>
            </li>
        {/each}
    {/snippet}
    {#snippet actions()}
        <Button variant="ghost" {loading} onclick={() => void reload()}>{t('app.reload')}</Button>
    {/snippet}
</ScreenApp>
