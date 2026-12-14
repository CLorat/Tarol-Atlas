<!--
  @component
  Atlas over the generated client: ScreenApp from the model's screens (navigation, routes, lists, detail pages and command
  forms of every aggregate), with the app's own overview as the start page and one search box. The route is the URL's hash
  (#/sites, #/sites/<id>). Taken over from legacy/v1's catalogue shell, without its computed lists.
-->
<script lang="ts">
    import { createClient } from '@clorat/tarol-client';
    import { detailRoute, ScreenApp, SearchBox, type SearchHit } from '@clorat/tarol-components';
    import { Button, getMessages } from '@clorat/tarol-design';
    import { query, setTarol } from '@clorat/tarol-svelte';
    import { requests, rules, shapes } from './lib/api';
    import NavIcon from './lib/NavIcon.svelte';
    import Due from './lib/Due.svelte';
    import Landscape from './lib/Landscape.svelte';
    import Overview from './lib/Overview.svelte';
    import ProtectionNeeds from './lib/ProtectionNeeds.svelte';
    import ScopeStatement from './lib/ScopeStatement.svelte';
    import ScopeStatements from './lib/ScopeStatements.svelte';
    import { app, search } from './lib/tarol/screens';
    import { en as texts } from './lib/tarol/messages';

    // Same origin: the generated paths start with /api. Development: Atlas.Host signs every request in.
    const client = createClient({ baseUrl: '' });
    setTarol(client);
    const t = getMessages();
    // values on the generated pages: English, dates as yyyy-mm-dd (en-CA writes them so), times on a 24-hour clock
    const locale = 'en-CA';
    const notation = { dateTime: { dateStyle: 'short', timeStyle: 'short', hourCycle: 'h23' } } as const;
    // the caller's roles decide which screens and commands are offered (the server decides what is allowed)
    const me = query<{ roles: string[]; subject?: string }>(() => requests.tarolMe());
    const roles = $derived(me.value?.roles ?? []);
    let route = $state(location.hash);
    const current = $derived(route === '' || route === '#/' ? '#/overview' : route);

    // global search: a hit opens its aggregate's page, as the model's manifest maps its type
    function open(hit: SearchHit): void {
        const aggregate = search[hit.type];
        const to = aggregate ? detailRoute(app, [], aggregate, hit.aggregate) : undefined;
        if (to) location.hash = `#${to}`;
    }

    // no push yet: another person's change shows after Reload (or one's own change); the client's queries have no
    // "read all again", so Reload reloads the page
    function reload(): void {
        location.reload();
    }

    $effect(() => {
        const hash = (): void => {
            route = location.hash;
        };
        addEventListener('hashchange', hash);
        return () => {
            removeEventListener('hashchange', hash);
        };
    });
</script>

{#snippet overviewPage()}<Overview />{/snippet}
{#snippet landscapePage()}<Landscape />{/snippet}
{#snippet duePage()}<Due />{/snippet}
{#snippet protectionPage()}<ProtectionNeeds />{/snippet}
{#snippet assetsNav()}
    <li>
        <a href="#/protection-needs" aria-current={current === '#/protection-needs' ? 'page' : undefined}>
            <span class="t-nav-icon" aria-hidden="true"><NavIcon name="protection" /></span><span class="t-nav-label">
                {t('protection.title')}
            </span>
        </a>
    </li>
{/snippet}
{#snippet policiesIcon()}<NavIcon name="PoliciesScreen" />{/snippet}
{#snippet rolesIcon()}<NavIcon name="RolesScreen" />{/snippet}
{#snippet objectivesIcon()}<NavIcon name="ObjectivesScreen" />{/snippet}
{#snippet reviewsIcon()}<NavIcon name="ManagementReviewsScreen" />{/snippet}
{#snippet communicationIcon()}<NavIcon name="CommunicationScreen" />{/snippet}
{#snippet statementsPage()}<ScopeStatements />{/snippet}
{#snippet statementPage(params: Readonly<Record<string, string>>)}<ScopeStatement id={params['id'] ?? ''} />{/snippet}
{#snippet contextNav()}
    <li>
        <a href="#/scope-statements" aria-current={current.startsWith('#/scope-statements') ? 'page' : undefined}>
            <span class="t-nav-icon" aria-hidden="true"><NavIcon name="statement" /></span><span class="t-nav-label">
                {t('statements.title')}
            </span>
        </a>
    </li>
{/snippet}
{#snippet scopesIcon()}<NavIcon name="ScopesScreen" />{/snippet}
{#snippet domainsIcon()}<NavIcon name="BusinessDomainsScreen" />{/snippet}
{#snippet areasIcon()}<NavIcon name="BusinessAreasScreen" />{/snippet}
{#snippet processesIcon()}<NavIcon name="ProcessesScreen" />{/snippet}
{#snippet partiesIcon()}<NavIcon name="InterestedPartiesScreen" />{/snippet}
{#snippet requirementsIcon()}<NavIcon name="RequirementsScreen" />{/snippet}
{#snippet regimesIcon()}<NavIcon name="RegimesScreen" />{/snippet}
{#snippet clausesIcon()}<NavIcon name="ClausesScreen" />{/snippet}
{#snippet organisationIcon()}<NavIcon name="OrganisationScreen" />{/snippet}
{#snippet sitesIcon()}<NavIcon name="SitesScreen" />{/snippet}
{#snippet teamsIcon()}<NavIcon name="TeamsScreen" />{/snippet}
{#snippet spacesIcon()}<NavIcon name="SpacesScreen" />{/snippet}
{#snippet needsIcon()}<NavIcon name="NeedsScreen" />{/snippet}
{#snippet spaceTypeNeedsIcon()}<NavIcon name="SpaceTypeNeedsScreen" />{/snippet}
{#snippet systemsIcon()}<NavIcon name="TechnicalSystemsScreen" />{/snippet}
{#snippet systemNeedsIcon()}<NavIcon name="SystemNeedsScreen" />{/snippet}
{#snippet systemTypesIcon()}<NavIcon name="SystemTypesScreen" />{/snippet}
{#snippet categoriesIcon()}<NavIcon name="SiteCategoriesScreen" />{/snippet}
{#snippet spaceTypesIcon()}<NavIcon name="SpaceTypesScreen" />{/snippet}
{#snippet devicesIcon()}<NavIcon name="DevicesScreen" />{/snippet}
{#snippet applicationsIcon()}<NavIcon name="ApplicationsScreen" />{/snippet}
{#snippet dataStoresIcon()}<NavIcon name="DataStoresScreen" />{/snippet}
{#snippet interfacesIcon()}<NavIcon name="InterfacesScreen" />{/snippet}
{#snippet dataCategoriesIcon()}<NavIcon name="DataCategoriesScreen" />{/snippet}
{#snippet hostsIcon()}<NavIcon name="HostsScreen" />{/snippet}
{#snippet operatingSystemsIcon()}<NavIcon name="OperatingSystemsScreen" />{/snippet}

<ScreenApp
    {app}
    api={{ requests, rules, shapes }}
    {roles}
    {texts}
    {locale}
    {notation}
    title={t('app.title')}
    navLabel={t('app.nav')}
    home="/overview"
    routes={{
        '/overview': overviewPage,
        '/landscape': landscapePage,
        '/due': duePage,
        '/protection-needs': protectionPage,
        '/scope-statements': statementsPage,
        '/scopes/:id/statement': statementPage,
    }}
    navGroups={{ Context: contextNav, Assets: assetsNav }}
    icons={{
        BusinessDomainsScreen: domainsIcon,
        BusinessAreasScreen: areasIcon,
        ProcessesScreen: processesIcon,
        InterestedPartiesScreen: partiesIcon,
        RequirementsScreen: requirementsIcon,
        RegimesScreen: regimesIcon,
        ClausesScreen: clausesIcon,
        ScopesScreen: scopesIcon,
        PoliciesScreen: policiesIcon,
        RolesScreen: rolesIcon,
        ObjectivesScreen: objectivesIcon,
        ManagementReviewsScreen: reviewsIcon,
        CommunicationScreen: communicationIcon,
        SpacesScreen: spacesIcon,
        NeedsScreen: needsIcon,
        SpaceTypeNeedsScreen: spaceTypeNeedsIcon,
        TechnicalSystemsScreen: systemsIcon,
        SystemNeedsScreen: systemNeedsIcon,
        SystemTypesScreen: systemTypesIcon,
        SiteCategoriesScreen: categoriesIcon,
        SpaceTypesScreen: spaceTypesIcon,
        DevicesScreen: devicesIcon,
        ApplicationsScreen: applicationsIcon,
        DataStoresScreen: dataStoresIcon,
        InterfacesScreen: interfacesIcon,
        DataCategoriesScreen: dataCategoriesIcon,
        HostsScreen: hostsIcon,
        OperatingSystemsScreen: operatingSystemsIcon,
        OrganisationScreen: organisationIcon,
        SitesScreen: sitesIcon,
        TeamsScreen: teamsIcon,
    }}
>
    {#snippet nav()}
        <li>
            <!-- as ScreenApp marks its entries: closed, the menu keeps the icon and hides the label -->
            <a href="#/overview" aria-current={current === '#/overview' ? 'page' : undefined}>
                <span class="t-nav-icon" aria-hidden="true"><NavIcon name="overview" /></span><span class="t-nav-label">
                    {t('overview.title')}
                </span>
            </a>
        </li>
        <li>
            <a href="#/due" aria-current={current === '#/due' ? 'page' : undefined}>
                <span class="t-nav-icon" aria-hidden="true"><NavIcon name="due" /></span><span class="t-nav-label">
                    {t('due.title')}
                </span>
            </a>
        </li>
        <li>
            <a href="#/landscape" aria-current={current === '#/landscape' ? 'page' : undefined}>
                <span class="t-nav-icon" aria-hidden="true"><NavIcon name="landscape" /></span><span
                    class="t-nav-label"
                >
                    {t('landscape.title')}
                </span>
            </a>
        </li>
    {/snippet}
    {#snippet actions()}
        <SearchBox
            label={t('search.label')}
            placeholder={t('search.placeholder')}
            path="/api/search"
            snippets={false}
            describe={(hit) => t(`search.type.${hit.type}`)}
            onselect={open}
        />
        <Button variant="ghost" onclick={reload}>{t('app.reload')}</Button>
    {/snippet}
</ScreenApp>
