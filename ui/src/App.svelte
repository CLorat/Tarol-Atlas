<!--
  @component
  Atlas over the generated client: ScreenApp from the model's screens (navigation, routes, lists, detail pages and command
  forms of every aggregate), with the app's own overview as the start page and one search box. The route is the URL's hash
  (#/sites, #/sites/<id>). Taken over from legacy/v1's catalogue shell, without its computed lists.
-->
<script lang="ts">
    import { createClient, type TokenProvider } from '@clorat/tarol-client';
    import { detailRoute, hashQuery, ScreenApp, ScreenList, SearchBox, type SearchHit } from '@clorat/tarol-components';
    import { Button, getMessages } from '@clorat/tarol-design';
    import { query, setTarol } from '@clorat/tarol-svelte';
    import { requests, rules, shapes } from './lib/api';
    import NavIcon from './lib/NavIcon.svelte';
    import { isIconName } from './lib/icons';
    import Due from './lib/Due.svelte';
    import History from './lib/History.svelte';
    import { mayReadHistory, viewRequests } from './lib/history';
    import Landscape from './lib/Landscape.svelte';
    import Overview from './lib/Overview.svelte';
    import Gdpr from './lib/Gdpr.svelte';
    import Topology from './lib/Topology.svelte';
    import NetworkPlan from './lib/NetworkPlan.svelte';
    import ProcessGraph from './lib/ProcessGraph.svelte';
    import NetworkGraph from './lib/NetworkGraph.svelte';
    import DataflowGraph from './lib/DataflowGraph.svelte';
    import InfraGraph from './lib/InfraGraph.svelte';
    import PlanGraph from './lib/PlanGraph.svelte';
    import ProtectionNeeds from './lib/ProtectionNeeds.svelte';
    import Risks from './lib/Risks.svelte';
    import Audit from './lib/Audit.svelte';
    import Soa from './lib/Soa.svelte';
    import ProcessingRecord from './lib/ProcessingRecord.svelte';
    import ScopeStatement from './lib/ScopeStatement.svelte';
    import ScopeStatements from './lib/ScopeStatements.svelte';
    import InterfaceTable from './lib/InterfaceTable.svelte';
    import ApplicationTable from './lib/ApplicationTable.svelte';
    import DataCategoryTable from './lib/DataCategoryTable.svelte';
    import FirewallRuleTable from './lib/FirewallRuleTable.svelte';
    import HostTable from './lib/HostTable.svelte';
    import DeviceTable from './lib/DeviceTable.svelte';
    import SignInPage from './lib/SignInPage.svelte';
    import { access, type Account } from './lib/signin';
    import { app, reads, search } from './lib/tarol/screens';
    import { en as texts } from './lib/tarol/messages';

    // Same origin: the generated paths start with /api. With Entra ID the login's tokens and the signed-in account (D-78,
    // D-120); without them Atlas.Host signs every request in (Development, the test site).
    const { tokens, account }: { tokens?: TokenProvider | undefined; account?: Account | undefined } = $props();
    // svelte-ignore state_referenced_locally
    const client = createClient({ baseUrl: '', ...(tokens ? { tokens } : {}) });
    setTarol(client);
    const t = getMessages();
    // values on the generated pages: English, dates as yyyy-mm-dd (en-CA writes them so), times on a 24-hour clock
    const locale = 'en-CA';
    const notation = { dateTime: { dateStyle: 'short', timeStyle: 'short', hourCycle: 'h23' } } as const;
    // the caller's roles decide which screens and commands are offered (the server decides what is allowed)
    const me = query<{ roles: string[]; subject?: string; actor?: { id: string } }>(() => requests.tarolMe());
    const roles = $derived(me.value?.roles ?? []);
    // D-132: every detail page shows its item's change history beside its fields, to those the host lets read it. With
    // Entra ID the signed-in person's own changes carry their name (the others' their id: no users directory, suggestion 96)
    const self = $derived(account && me.value?.actor ? { id: me.value.actor.id, name: account.user } : undefined);
    // ScreenDetail takes its aside once, when the page is made: on a page opened by its address (a reload, a bookmark)
    // that is before /api/me has answered. So every view has the aside from the start and the aside itself waits for the
    // roles (suggestion 96).
    const historyOffered = $derived(mayReadHistory(roles));
    const asides = Object.fromEntries(viewRequests(reads).map((r) => [r, historyAside]));
    // with Entra ID: an expired sign-in (401) or an account without viewer or editor shows the sign-in page, not empty lists
    const gate = $derived(account ? access(me) : 'ok');
    let route = $state(location.hash);
    // D-121, D-123: editors edit some lists as tables (those whose changing command they may run); viewers keep the plain list
    const listOf = (screen: string, request: string) => {
        const s = app.screens.find((x) => x.name === screen);
        const read = s?.reads.find((r) => r.request === request);
        return s && read ? { screen: s, read } : undefined;
    };
    const interfacesList = listOf('InterfacesScreen', 'interfaces');
    const applicationsList = listOf('ApplicationsScreen', 'applications');
    const categoriesList = listOf('DataCategoriesScreen', 'dataCategories');
    const rulesList = listOf('FirewallRulesScreen', 'firewallRules');
    const hostsList = listOf('HostsScreen', 'hosts');
    const devicesList = listOf('DevicesScreen', 'devices');
    const mayEdit = (change: string): boolean => app.may(change, roles);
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
{#snippet gdprPage()}<Gdpr />{/snippet}
{#snippet topologyPage()}<Topology />{/snippet}
{#snippet networkPlanPage()}<NetworkPlan />{/snippet}
{#snippet networkNav()}
    <li>
        <a href="#/topology" aria-current={current === '#/topology' ? 'page' : undefined}>
            <span class="t-nav-icon" aria-hidden="true"><NavIcon name="topology" /></span><span class="t-nav-label">
                {t('topology.title')}
            </span>
        </a>
    </li>
    <li>
        <a href="#/network-plan" aria-current={current === '#/network-plan' ? 'page' : undefined}>
            <span class="t-nav-icon" aria-hidden="true"><NavIcon name="network-plan" /></span><span class="t-nav-label">
                {t('netplan.title')}
            </span>
        </a>
    </li>
{/snippet}
{#snippet processGraphPage()}<ProcessGraph />{/snippet}
{#snippet processFocusPage(params: Readonly<Record<string, string>>)}<ProcessGraph
        focus={params['id'] ?? null}
    />{/snippet}
{#snippet networkGraphPage()}<NetworkGraph />{/snippet}
{#snippet networkSitePage(params: Readonly<Record<string, string>>)}<NetworkGraph
        site={params['site'] ?? null}
    />{/snippet}
{#snippet dataGraphPage()}<DataflowGraph />{/snippet}
{#snippet dataLanesPage()}<DataflowGraph tab="categories" />{/snippet}
{#snippet infraGraphPage()}<InfraGraph />{/snippet}
{#snippet planGraphPage()}<PlanGraph />{/snippet}
{#snippet planCellPage(params: Readonly<Record<string, string>>)}<PlanGraph
        from={params['from'] ?? null}
        to={params['to'] ?? null}
    />{/snippet}
{#snippet diagramsNav()}
    <li>
        <a href="#/diagrams/processes" aria-current={current.startsWith('#/diagrams/processes') ? 'page' : undefined}>
            <span class="t-nav-icon" aria-hidden="true"><NavIcon name="diagram" /></span><span class="t-nav-label">
                {t('graph.process.title')} · {t('graph.prototype')}
            </span>
        </a>
    </li>
    <li>
        <a href="#/diagrams/network" aria-current={/^#\/diagrams\/network(\/|$)/.test(current) ? 'page' : undefined}>
            <span class="t-nav-icon" aria-hidden="true"><NavIcon name="topology" /></span><span class="t-nav-label">
                {t('graph.net.title')} · {t('graph.prototype')}
            </span>
        </a>
    </li>
    <li>
        <a href="#/diagrams/data" aria-current={current.startsWith('#/diagrams/data') ? 'page' : undefined}>
            <span class="t-nav-icon" aria-hidden="true"><NavIcon name="data-category" /></span><span
                class="t-nav-label"
            >
                {t('graph.data.title')} · {t('graph.prototype')}
            </span>
        </a>
    </li>
    <li>
        <a
            href="#/diagrams/infrastructure"
            aria-current={current.startsWith('#/diagrams/infrastructure') ? 'page' : undefined}
        >
            <span class="t-nav-icon" aria-hidden="true"><NavIcon name="technical-system" /></span><span
                class="t-nav-label"
            >
                {t('graph.infra.title')} · {t('graph.prototype')}
            </span>
        </a>
    </li>
    <li>
        <a
            href="#/diagrams/network-plan"
            aria-current={current.startsWith('#/diagrams/network-plan') ? 'page' : undefined}
        >
            <span class="t-nav-icon" aria-hidden="true"><NavIcon name="network-plan" /></span><span class="t-nav-label">
                {t('graph.plan.title')} · {t('graph.prototype')}
            </span>
        </a>
    </li>
{/snippet}
{#snippet risksPage()}<Risks />{/snippet}
{#snippet auditPage()}<Audit />{/snippet}
{#snippet soaPage()}<Soa />{/snippet}
{#snippet recordPage()}<ProcessingRecord />{/snippet}
{#snippet assetsNav()}
    <li>
        <a href="#/protection-needs" aria-current={current === '#/protection-needs' ? 'page' : undefined}>
            <span class="t-nav-icon" aria-hidden="true"><NavIcon name="protection" /></span><span class="t-nav-label">
                {t('protection.title')}
            </span>
        </a>
    </li>
    <li>
        <a href="#/gdpr" aria-current={current === '#/gdpr' ? 'page' : undefined}>
            <span class="t-nav-icon" aria-hidden="true"><NavIcon name="data-category" /></span><span
                class="t-nav-label"
            >
                {t('gdpr.title')}
            </span>
        </a>
    </li>
    <li>
        <a href="#/processing-record" aria-current={current === '#/processing-record' ? 'page' : undefined}>
            <span class="t-nav-icon" aria-hidden="true"><NavIcon name="data-category" /></span><span
                class="t-nav-label"
            >
                {t('record.title')}
            </span>
        </a>
    </li>
{/snippet}
{#snippet historyAside(view: Readonly<Record<string, unknown>>)}
    {#if historyOffered && typeof view['id'] === 'string'}<History id={view['id']} {self} {locale} />{/if}
{/snippet}
{#snippet icon(name: string)}{#if isIconName(name)}<NavIcon {name} />{/if}{/snippet}
{#snippet listWithTable(list: ReturnType<typeof listOf>, change: string, table: string)}
    {#if mayEdit(change)}
        <p class="table-link"><a href={table}>{t('table.open')}</a></p>
    {/if}
    {#if list}
        <ScreenList screen={list.screen} read={list.read} tab={hashQuery(location.hash).get('tab') ?? undefined} />
    {/if}
{/snippet}
{#snippet interfacesPage()}{@render listWithTable(interfacesList, 'changeInterface', '#/interfaces/table')}{/snippet}
{#snippet applicationsPage()}{@render listWithTable(
        applicationsList,
        'changeApplication',
        '#/applications/table',
    )}{/snippet}
{#snippet categoriesPage()}{@render listWithTable(
        categoriesList,
        'classifyDataCategory',
        '#/data-categories/table',
    )}{/snippet}
{#snippet categoryTablePage()}
    {#if mayEdit('classifyDataCategory')}
        <DataCategoryTable />
    {:else if categoriesList}
        <ScreenList screen={categoriesList.screen} read={categoriesList.read} />
    {/if}
{/snippet}
{#snippet rulesPage()}{@render listWithTable(rulesList, 'changeFirewallRule', '#/firewall-rules/table')}{/snippet}
{#snippet ruleTablePage()}
    {#if mayEdit('changeFirewallRule')}
        <FirewallRuleTable />
    {:else if rulesList}
        <ScreenList screen={rulesList.screen} read={rulesList.read} />
    {/if}
{/snippet}
{#snippet devicesPage()}{@render listWithTable(devicesList, 'changeDevice', '#/devices/table')}{/snippet}
{#snippet deviceTablePage()}
    {#if mayEdit('changeDevice')}
        <DeviceTable />
    {:else if devicesList}
        <ScreenList screen={devicesList.screen} read={devicesList.read} />
    {/if}
{/snippet}
{#snippet hostsPage()}{@render listWithTable(hostsList, 'changeHost', '#/hosts/table')}{/snippet}
{#snippet hostTablePage()}
    {#if mayEdit('changeHost')}
        <HostTable />
    {:else if hostsList}
        <ScreenList screen={hostsList.screen} read={hostsList.read} />
    {/if}
{/snippet}
{#snippet interfaceTablePage()}
    {#if mayEdit('changeInterface')}
        <InterfaceTable />
    {:else if interfacesList}
        <ScreenList screen={interfacesList.screen} read={interfacesList.read} />
    {/if}
{/snippet}
{#snippet applicationTablePage()}
    {#if mayEdit('changeApplication')}
        <ApplicationTable />
    {:else if applicationsList}
        <ScreenList screen={applicationsList.screen} read={applicationsList.read} />
    {/if}
{/snippet}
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
    <li>
        <a href="#/risks" aria-current={current === '#/risks' ? 'page' : undefined}>
            <span class="t-nav-icon" aria-hidden="true"><NavIcon name="protection" /></span><span class="t-nav-label">
                {t('risks.title')}
            </span>
        </a>
    </li>
    <li>
        <a href="#/audit" aria-current={current === '#/audit' ? 'page' : undefined}>
            <span class="t-nav-icon" aria-hidden="true"><NavIcon name="statement" /></span><span class="t-nav-label">
                {t('audit.title')}
            </span>
        </a>
    </li>
    <li>
        <a href="#/soa" aria-current={current === '#/soa' ? 'page' : undefined}>
            <span class="t-nav-icon" aria-hidden="true"><NavIcon name="clause" /></span><span class="t-nav-label">
                {t('soa.title')}
            </span>
        </a>
    </li>
{/snippet}

{#if account && gate !== 'ok'}
    <SignInPage
        message={gate === 'expired' ? t('signin.expired') : t('signin.noRole')}
        user={gate === 'no-role' ? account.user : undefined}
        signInLabel={gate === 'expired' ? t('signin.again') : t('signin.other')}
        onsignin={() => void account.signIn()}
        onsignout={() => void account.signOut()}
    />
{:else}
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
            '/gdpr': gdprPage,
            '/topology': topologyPage,
            '/network-plan': networkPlanPage,
            '/diagrams/processes': processGraphPage,
            '/diagrams/processes/:id': processFocusPage,
            '/diagrams/network': networkGraphPage,
            '/diagrams/network/:site': networkSitePage,
            '/diagrams/data': dataGraphPage,
            '/diagrams/data/categories': dataLanesPage,
            '/diagrams/infrastructure': infraGraphPage,
            '/diagrams/network-plan': planGraphPage,
            '/diagrams/network-plan/:from/:to': planCellPage,
            '/risks': risksPage,
            '/audit': auditPage,
            '/soa': soaPage,
            '/processing-record': recordPage,
            '/scope-statements': statementsPage,
            '/scopes/:id/statement': statementPage,
            '/interfaces/table': interfaceTablePage,
            '/applications/table': applicationTablePage,
            '/data-categories/table': categoryTablePage,
            '/firewall-rules/table': ruleTablePage,
            '/hosts/table': hostTablePage,
            '/devices/table': deviceTablePage,
        }}
        pages={{
            interfaces: interfacesPage,
            applications: applicationsPage,
            dataCategories: categoriesPage,
            firewallRules: rulesPage,
            devices: devicesPage,
            hosts: hostsPage,
        }}
        {asides}
        navGroups={{ Context: contextNav, Assets: assetsNav, Network: networkNav, Diagrams: diagramsNav }}
        {icon}
    >
        {#snippet nav()}
            <li>
                <!-- as ScreenApp marks its entries: closed, the menu keeps the icon and hides the label -->
                <a href="#/overview" aria-current={current === '#/overview' ? 'page' : undefined}>
                    <span class="t-nav-icon" aria-hidden="true"><NavIcon name="overview" /></span><span
                        class="t-nav-label"
                    >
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
            {#if account}
                <span class="user">{account.user}</span>
                <Button variant="ghost" onclick={() => void account.signOut()}>{t('signin.out')}</Button>
            {/if}
        {/snippet}
    </ScreenApp>
{/if}
