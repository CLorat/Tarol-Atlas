<!--
  @component
  The catalogue over the generated Landscape client: ScreenApp from the model's screens (navigation, routes, the detail
  pages and the command forms of every aggregate), with the catalogue's own pages where it computes more than the server
  lists: each list over the snapshot (inherited protection needs, what uses what), the system map, the databases and
  shares and a system's page. The route is the URL's hash (#/map, #/systems, #/systems/<id>).
-->
<script lang="ts">
    import type { Snippet } from 'svelte';
    import { createClient } from '@clorat/tarol-client';
    import { detailRoute, ScreenActions, ScreenApp, SearchBox, type SearchHit } from '@clorat/tarol-components';
    import { Button, getMessages } from '@clorat/tarol-design';
    import { query, setTarol, type Form } from '@clorat/tarol-svelte';
    import { requests, rules, shapes } from './lib/api';
    import HostPicker from './lib/HostPicker.svelte';
    import { hostRows } from './lib/hosts';
    import InterfacePicker from './lib/InterfacePicker.svelte';
    import type { Snapshot } from './lib/landscape';
    import LandscapeList from './lib/LandscapeList.svelte';
    import { roadmapList, type RoadmapRow } from './lib/roadmap';
    import type { ReportKind } from './lib/report-kind';
    import { reviewDueList } from './lib/reviews';
    import ScopeSystems from './lib/ScopeSystems.svelte';
    import NavIcon from './lib/NavIcon.svelte';
    import { definitions } from './lib/lists';
    import { LoadError, loadSnapshot } from './lib/load';
    import { segmentRows, siteRows } from './lib/network';
    import ChoicePicker from './lib/ChoicePicker.svelte';
    import { partLabel } from './lib/subsystems';
    import TeamCard from './lib/TeamCard.svelte';
    import ImpactLink from './lib/impact/ImpactLink.svelte';
    import ItemAside from './lib/items/ItemAside.svelte';
    import { pinnedNotes } from './lib/notes';
    import { may } from './lib/tarol/access';
    import { app, search } from './lib/tarol/screens';
    import { en as texts } from './lib/tarol/messages';

    // Same origin: the generated paths start with /api. Development: Landscape.Host signs every request in.
    const client = createClient({ baseUrl: '' });
    // no push: another person's change shows on the next reload (the Reload button, or one's own change); D-22
    setTarol(client);
    const t = getMessages();
    const today = new Date().toISOString().slice(0, 10);
    const lists = definitions(t, today, new Date());
    // the owners' to-do lists (D-50 … D-52) load in a chunk of their own when the Due inbox or the open questions open first
    const todo = $derived.by(() => import('./lib/todo-lists').then((m) => m.todoLists(t, today)));
    // the roadmap (E-7, D-54): its own list, the timeline above it shows the same rows
    const roadmap = roadmapList(t, today);
    // when each system's next review is due (E-11, D-57)
    const reviewDue = reviewDueList(t, today);
    // values on the generated pages as the catalogue's lists and CSV write them (S-13): English, dates as
    // yyyy-mm-dd (en-CA writes them so, and numbers as en does), times on a 24-hour clock
    const locale = 'en-CA';
    const notation = { dateTime: { dateStyle: 'short', timeStyle: 'short', hourCycle: 'h23' } } as const;
    // the caller's roles decide which screens and commands are offered (the server decides what is allowed)
    // who is signed in (the development sign-in, or the identity provider's claims): roles and, for My landscape, the subject
    const me = query<{ roles: string[]; subject?: string; name?: string; email?: string }>(() => requests.tarolMe());
    const roles = $derived(me.value?.roles ?? []);
    let route = $state(location.hash);
    const current = $derived(route === '' || route === '#/' ? '#/me' : route);
    const signedIn = $derived(
        me.value?.subject ? { subject: me.value.subject, name: me.value.name, mail: me.value.email } : undefined,
    );

    // global search (D-54): a hit opens its aggregate's page, as the model's manifest maps its type
    function open(hit: SearchHit): void {
        const aggregate = search[hit.type];
        const to = aggregate ? detailRoute(app, [], aggregate, hit.aggregate) : undefined;
        if (to) location.hash = `#${to}`;
    }

    // the menu closes to its icons (AppShell's toggle), which leaves the map and the wide lists more room
    let navClosed = $state(false);

    let snapshot = $state.raw<Snapshot | null>(null);
    // the pinned notes by item (D-47), for the details' asides
    const pinned = $derived(snapshot ? pinnedNotes(snapshot) : new Map<string, never[]>());
    let loading = $state(false);
    let failure = $state<string | null>(null);

    // a reload asked for while one runs runs once more after it; `running` is no state, so the effect that starts the first reload doesn't depend on it
    let running = false;
    let again = false;
    async function reload(): Promise<void> {
        if (running) {
            again = true;
            return;
        }
        running = loading = true;
        try {
            snapshot = await loadSnapshot(client);
            failure = null;
        } catch (e) {
            failure = e instanceof LoadError ? e.code : 'error.generic';
        } finally {
            running = loading = false;
            if (again) {
                again = false;
                void reload();
            }
        }
    }

    $effect(() => {
        void reload();
        const changed = client.onChange(() => void reload());
        // the lists are computed over the whole landscape, so a change reloads it all (304s mostly)
        const hash = (): void => {
            route = location.hash;
        };
        addEventListener('hashchange', hash);
        // a list keeps its state in the query (url-state.ts): Back between entries that differ in more than the hash
        // fires popstate and no hashchange [verified, Chromium], so the routers (ScreenApp's, this one) are told; a second
        // hashchange for the same hash changes nothing (Tarol-Svelte suggestion 24)
        const popped = (): void => {
            if (location.hash !== route) dispatchEvent(new HashChangeEvent('hashchange'));
        };
        addEventListener('popstate', popped);
        return () => {
            changed();
            removeEventListener('hashchange', hash);
            removeEventListener('popstate', popped);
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
    {#if read}<ScreenActions {read} />{/if}
    {@render ready(page)}
{/snippet}

{#snippet systemList(s: Snapshot)}<LandscapeList definition={lists.systems} snapshot={s} file="systems" />{/snippet}
{#snippet subsystemList(s: Snapshot)}<LandscapeList
        definition={lists.subsystems}
        snapshot={s}
        file="subsystems"
    />{/snippet}
{#snippet componentList(s: Snapshot)}<LandscapeList
        definition={lists.components}
        snapshot={s}
        file="components"
    />{/snippet}
{#snippet linkList(s: Snapshot)}<LandscapeList definition={lists.links} snapshot={s} file="links" />{/snippet}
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
    />{/snippet}
{#snippet hostList(s: Snapshot)}<LandscapeList definition={lists.hosts} snapshot={s} file="hosts" />{/snippet}
{#snippet siteList(s: Snapshot)}<LandscapeList definition={lists.sites} snapshot={s} file="sites" />{/snippet}
{#snippet siteConnectionList(s: Snapshot)}<LandscapeList
        definition={lists.siteConnections}
        snapshot={s}
        file="site-connections"
    />{/snippet}
{#snippet segmentList(s: Snapshot)}<LandscapeList definition={lists.segments} snapshot={s} file="segments" />{/snippet}
{#snippet clientNetworkList(s: Snapshot)}<LandscapeList
        definition={lists.clientNetworks}
        snapshot={s}
        file="remote-access"
    />{/snippet}
{#snippet teamList(s: Snapshot)}<LandscapeList definition={lists.teams} snapshot={s} file="teams" />{/snippet}
{#snippet personList(s: Snapshot)}<LandscapeList definition={lists.people} snapshot={s} file="people" />{/snippet}
{#snippet identityProviderList(s: Snapshot)}<LandscapeList
        definition={lists.identityProviders}
        snapshot={s}
        file="identity-providers"
    />{/snippet}
{#snippet signInList(s: Snapshot)}<LandscapeList definition={lists.signIns} snapshot={s} file="sign-ins" />{/snippet}
{#snippet vendorList(s: Snapshot)}<LandscapeList definition={lists.vendors} snapshot={s} file="vendors" />{/snippet}
{#snippet storeList(s: Snapshot)}<LandscapeList
        definition={lists.stores}
        snapshot={s}
        file="databases-and-shares"
    />{/snippet}
{#snippet systems()}{@render list(systemList, 'systems')}{/snippet}
{#snippet subsystems()}{@render list(subsystemList, 'subsystems')}{/snippet}
{#snippet components()}{@render list(componentList, 'components')}{/snippet}
{#snippet links()}{@render list(linkList, 'links')}{/snippet}
{#snippet majors()}{@render list(majorList, 'frameworks')}{/snippet}
{#snippet accounts()}{@render list(accountList, 'accounts')}{/snippet}
{#snippet certificates()}{@render list(certificateList, 'certificates')}{/snippet}
{#snippet vendors()}{@render list(vendorList, 'vendors')}{/snippet}
{#snippet hosts()}{@render list(hostList, 'hosts')}{/snippet}
{#snippet sites()}{@render list(siteList, 'sites')}{/snippet}
{#snippet siteConnections()}{@render list(siteConnectionList, 'siteConnections')}{/snippet}
{#snippet deviceList(s: Snapshot)}<LandscapeList
        definition={lists.networkDevices}
        snapshot={s}
        file="network-devices"
    />{/snippet}
{#snippet haGroupList(s: Snapshot)}<LandscapeList definition={lists.haGroups} snapshot={s} file="ha-groups" />{/snippet}
{#snippet networkDevices()}{@render list(deviceList, 'networkDevices')}{/snippet}
{#snippet deviceItemList(s: Snapshot)}<LandscapeList definition={lists.devices} snapshot={s} file="devices" />{/snippet}
{#snippet devices()}{@render list(deviceItemList, 'devices')}{/snippet}
{#snippet connectionList(s: Snapshot)}<LandscapeList
        definition={lists.deviceConnections}
        snapshot={s}
        file="device-connections"
    />{/snippet}
{#snippet deviceConnections()}{@render list(connectionList, 'deviceConnections')}{/snippet}
{#snippet haGroups()}{@render list(haGroupList, 'haGroups')}{/snippet}
{#snippet segments()}{@render list(segmentList, 'segments')}{/snippet}
{#snippet clientNetworks()}{@render list(clientNetworkList, 'clientNetworks')}{/snippet}
{#snippet wirelessList(s: Snapshot)}<LandscapeList definition={lists.wireless} snapshot={s} file="wireless" />{/snippet}
{#snippet wirelessNetworks()}{@render list(wirelessList, 'wirelessNetworks')}{/snippet}
{#snippet identityProviders()}{@render list(identityProviderList, 'identityProviders')}{/snippet}
{#snippet teams()}{@render list(teamList, 'teams')}{/snippet}
{#snippet people()}{@render list(personList, 'people')}{/snippet}
{#snippet signIns()}{@render list(signInList, 'signIns')}{/snippet}
{#snippet stores()}{@render list(storeList)}{/snippet}
{#snippet questionsList(s: Snapshot)}
    {#await todo then { questions }}<LandscapeList definition={questions} snapshot={s} file="open-questions" />{/await}
{/snippet}
{#snippet questionsListPage()}{@render list(questionsList)}{/snippet}
<!-- the pages below each load in a chunk of their own when first opened, as the map and the import do: the main chunk
     keeps under its 500 kB budget (vite.config.ts) -->
{#snippet questionsOverview(s: Snapshot)}
    {#await Promise.all([import('./lib/OpenQuestions.svelte'), todo]) then [{ default: OpenQuestions }, { questions }]}
        <OpenQuestions snapshot={s} {t} list={questions} />
    {/await}
{/snippet}
{#snippet questionsPage()}{@render ready(questionsOverview)}{/snippet}
{#snippet dueList(s: Snapshot)}
    {#await todo then { due }}<LandscapeList definition={due} snapshot={s} file="due" />{/await}
{/snippet}
{#snippet due()}{@render list(dueList)}{/snippet}
{#snippet retentionList(s: Snapshot)}<LandscapeList
        definition={lists.retention}
        snapshot={s}
        file="retention"
    />{/snippet}
{#snippet retention()}{@render list(retentionList)}{/snippet}
{#snippet roadmapTimeline(rows: readonly RoadmapRow[])}
    {#await import('./lib/RoadmapTimeline.svelte') then { default: RoadmapTimeline }}<RoadmapTimeline
            {rows}
            {today}
            {t}
        />{/await}
{/snippet}
{#snippet roadmapList_(s: Snapshot)}<LandscapeList
        definition={roadmap}
        snapshot={s}
        file="roadmap"
        above={roadmapTimeline}
    />{/snippet}
{#snippet roadmapPage()}{@render list(roadmapList_)}{/snippet}
{#snippet reviewDueList_(s: Snapshot)}<LandscapeList definition={reviewDue} snapshot={s} file="review-due" />{/snippet}
{#snippet reviewDuePage()}{@render list(reviewDueList_)}{/snippet}
<!-- reports to print or attach (E-13, D-74), each in a chunk of its own with the report functions (bundle budget) -->
{#snippet reportsIndex_(s: Snapshot)}
    {#await import('./lib/ReportsIndex.svelte') then { default: ReportsIndex }}<ReportsIndex snapshot={s} {t} />{/await}
{/snippet}
{#snippet reportsIndex()}{@render ready(reportsIndex_)}{/snippet}
{#snippet reportPage(kind: ReportKind, s: Snapshot, id: string)}
    {#await import('./lib/ReportPage.svelte') then { default: ReportPage }}<ReportPage
            {kind}
            {id}
            snapshot={s}
            {today}
            {t}
        />{/await}
{/snippet}
{#snippet protectionReport_(s: Snapshot)}{@render reportPage('protection', s, '')}{/snippet}
{#snippet protectionReportPage()}{@render ready(protectionReport_)}{/snippet}
{#snippet continuityReport_(s: Snapshot)}{@render reportPage('continuity', s, '')}{/snippet}
{#snippet continuityReportPage()}{@render ready(continuityReport_)}{/snippet}
{#snippet roadmapReport_(s: Snapshot)}{@render reportPage('roadmap', s, '')}{/snippet}
{#snippet roadmapReportPage()}{@render ready(roadmapReport_)}{/snippet}
{#snippet questionsReport_(s: Snapshot)}{@render reportPage('questions', s, '')}{/snippet}
{#snippet questionsReportPage()}{@render ready(questionsReport_)}{/snippet}
{#snippet systemSheetPage(params: Readonly<Record<string, string>>)}
    {#snippet page(s: Snapshot)}{@render reportPage('system', s, params['id'] ?? '')}{/snippet}
    {@render ready(page)}
{/snippet}
{#snippet reviewReportPage(params: Readonly<Record<string, string>>)}
    {#snippet page(s: Snapshot)}{@render reportPage('review', s, params['id'] ?? '')}{/snippet}
    {@render ready(page)}
{/snippet}
<!-- who changed what (E-14, D-58) -->
{#snippet activityPage_(s: Snapshot)}
    {#await import('./lib/ActivityPage.svelte') then { default: ActivityPage }}<ActivityPage snapshot={s} {t} />{/await}
{/snippet}
{#snippet activityPage()}{@render ready(activityPage_)}{/snippet}
{#snippet campaign(params: Readonly<Record<string, string>>)}
    {#snippet page(s: Snapshot)}
        {#await import('./lib/CampaignDetail.svelte') then { default: CampaignDetail }}<CampaignDetail
                id={params['id'] ?? ''}
                snapshot={s}
                {t}
            />{/await}
    {/snippet}
    {@render ready(page)}
{/snippet}
<!-- a review campaign's systems: the live systems its scope picks (D-56) -->
{#snippet scopeSystems(form: Form<Record<string, unknown>, unknown>, path: string, label: string)}
    <ScopeSystems {form} {path} {label} {snapshot} {t} />
{/snippet}
{#snippet exposedList(s: Snapshot)}<LandscapeList definition={lists.exposed} snapshot={s} file="exposed" />{/snippet}
{#snippet exposed()}{@render list(exposedList)}{/snippet}
{#snippet openingList(s: Snapshot)}<LandscapeList
        definition={lists.openings}
        snapshot={s}
        file="required-openings"
    />{/snippet}
{#snippet openings()}{@render list(openingList)}{/snippet}
{#snippet patchWindowList(s: Snapshot)}<LandscapeList
        definition={lists.patchWindows}
        snapshot={s}
        file="patch-windows"
    />{/snippet}
{#snippet patchWindows()}{@render list(patchWindowList, 'maintenanceWindows')}{/snippet}
{#snippet backupList(s: Snapshot)}<LandscapeList definition={lists.backups} snapshot={s} file="backups" />{/snippet}
{#snippet backups()}{@render list(backupList, 'backups')}{/snippet}
{#snippet patchImpactList(s: Snapshot)}<LandscapeList
        definition={lists.patchImpact}
        snapshot={s}
        file="what-goes-down"
    />{/snippet}
{#snippet patchImpact()}{@render list(patchImpactList)}{/snippet}
{#snippet patchCalendarList(s: Snapshot)}<LandscapeList
        definition={lists.patchCalendar}
        snapshot={s}
        file="upcoming-windows"
    />{/snippet}
{#snippet patchCalendar()}{@render list(patchCalendarList)}{/snippet}
<!-- the map and the network view in a chunk of their own, loaded when the map opens (the main chunk stays under 500 kB) -->
<!-- My landscape (D-45): the start page, for the person signed in or the one in the URL -->
{#snippet mePage(params: Readonly<Record<string, string>>)}
    {#snippet page(s: Snapshot)}
        {#await import('./lib/MyLandscape.svelte') then { default: MyLandscape }}<MyLandscape
                snapshot={s}
                {t}
                me={signedIn}
                person={params['person']}
                {today}
            />{/await}
    {/snippet}
    {@render ready(page)}
{/snippet}
{#snippet mapPage(s: Snapshot)}
    {#await import('./lib/map/MapPage.svelte') then { default: MapPage }}<MapPage snapshot={s} {t} {lists} />{/await}
{/snippet}
{#snippet map()}{@render ready(mapPage)}{/snippet}
<!-- what is affected (D-46): in a chunk of its own as the map, whose layout it uses for the chain -->
{#snippet impactPage(s: Snapshot)}
    {#await import('./lib/impact/ImpactPage.svelte') then { default: ImpactPage }}<ImpactPage
            snapshot={s}
            {t}
            {lists}
        />{/await}
{/snippet}
{#snippet impact()}{@render ready(impactPage)}{/snippet}
<!-- importing a spreadsheet (D-70): in a chunk of its own, opened rarely -->
{#snippet importPage(s: Snapshot)}
    {#await import('./lib/import/ImportPage.svelte') then { default: ImportPage }}<ImportPage
            snapshot={s}
            {t}
            canEdit={roles.includes('editor')}
            refresh={() => void reload()}
        />{/await}
{/snippet}
{#snippet importScreen()}{@render ready(importPage)}{/snippet}
<!-- "What is affected?" beside the generated details of what can be a start (D-46) -->
{#snippet affected(kind: string | undefined, view: Readonly<Record<string, unknown>>)}
    <ItemAside {view} {kind} notes={pinned.get(String(view['id'])) ?? []} canEdit={may('pinNote', roles)} />
{/snippet}
{#snippet vendorAside(v: Readonly<Record<string, unknown>>)}{@render affected(undefined, v)}{/snippet}
{#snippet accountAside(v: Readonly<Record<string, unknown>>)}{@render affected(undefined, v)}{/snippet}
{#snippet certificateAside(v: Readonly<Record<string, unknown>>)}{@render affected(undefined, v)}{/snippet}
{#snippet hostAside(v: Readonly<Record<string, unknown>>)}{@render affected('host', v)}{/snippet}
{#snippet componentAside(v: Readonly<Record<string, unknown>>)}{@render affected('component', v)}{/snippet}
{#snippet siteAside(v: Readonly<Record<string, unknown>>)}{@render affected('site', v)}{/snippet}
{#snippet siteConnectionAside(v: Readonly<Record<string, unknown>>)}{@render affected('siteConnection', v)}{/snippet}
{#snippet segmentAside(v: Readonly<Record<string, unknown>>)}{@render affected('segment', v)}{/snippet}
{#snippet clientNetworkAside(v: Readonly<Record<string, unknown>>)}{@render affected('clientNetwork', v)}{/snippet}
{#snippet identityProviderAside(v: Readonly<Record<string, unknown>>)}{@render affected(
        'identityProvider',
        v,
    )}{/snippet}
{#snippet patchWindowAside(v: Readonly<Record<string, unknown>>)}{@render affected('patchWindow', v)}{/snippet}
{#snippet networkDeviceAside(v: Readonly<Record<string, unknown>>)}{@render affected('networkDevice', v)}{/snippet}
{#snippet deviceAside(v: Readonly<Record<string, unknown>>)}{@render affected('device', v)}{/snippet}
<!-- a framework: one link per major, then its notes -->
{#snippet frameworkAside(v: Readonly<Record<string, unknown>>)}
    <ul class="affected-link">
        {#each (v['majors'] as { version: string }[] | undefined) ?? [] as m (m.version)}
            <li>
                <ImpactLink
                    starts={[{ kind: 'major', id: `${String(v['id'])}/${m.version}` }]}
                    label={t('impact.openFor', { name: `${String(v['name'])} ${m.version}` })}
                />
            </li>
        {/each}
    </ul>
    {@render affected(undefined, v)}
{/snippet}
{#snippet system(params: Readonly<Record<string, string>>)}
    <!-- a system's page in a chunk of its own, like the map: the main chunk stays under 500 kB -->
    {#snippet page(s: Snapshot)}
        {#await import('./lib/SystemDetail.svelte') then { default: SystemDetail }}
            <SystemDetail id={params['id'] ?? ''} snapshot={s} {t} canEdit={may('pinNote', roles)} />
        {/await}
    {/snippet}
    {@render ready(page)}
{/snippet}
<!-- a link's interface, named with its component and what it offers (the default picker shows the bare name) -->
{#snippet interfacePicker(form: Form<Record<string, unknown>, unknown>, path: string, label: string)}
    <InterfacePicker {form} {path} {label} interfaces={snapshot?.interfaces ?? []} />
{/snippet}
<!-- a component's host, named with its kind and operating system; only active hosts (D-23) -->
{#snippet hostPicker(form: Form<Record<string, unknown>, unknown>, path: string, label: string)}
    <HostPicker
        {form}
        {path}
        {label}
        hosts={snapshot ? hostRows(snapshot, today) : []}
        kindText={(k) => t(`enum.HostKind.${k}`)}
    />
{/snippet}
<!-- a host's site and a connection's two sites, named with kind and location; only open sites (D-24) -->
{#snippet sitePicker(form: Form<Record<string, unknown>, unknown>, path: string, label: string)}
    <ChoicePicker
        {form}
        {path}
        {label}
        options={(snapshot ? siteRows(snapshot) : [])
            .filter((x) => x.state === 'Active')
            .map((x) => ({
                value: x.id,
                label: [x.name, t(`enum.SiteKind.${x.kind}`), x.location].filter((p) => p !== '').join(' · '),
            }))}
    />
{/snippet}
<!-- a host's segment, named with trust level and VLAN; only active segments (D-25) -->
{#snippet segmentPicker(form: Form<Record<string, unknown>, unknown>, path: string, label: string)}
    <ChoicePicker
        {form}
        {path}
        {label}
        options={(snapshot ? segmentRows(snapshot) : [])
            .filter((x) => x.state === 'Active')
            .map((x) => ({
                value: x.id,
                label: [x.name, t(`enum.TrustLevel.${x.trust}`), x.vlan === null ? '' : `VLAN ${String(x.vlan)}`]
                    .filter((p) => p !== '')
                    .join(' · '),
            }))}
    />
{/snippet}
<!-- a host's patch window, named with its schedule's frequency and time zone; only active windows (D-32) -->
{#snippet patchWindowPicker(form: Form<Record<string, unknown>, unknown>, path: string, label: string)}
    <ChoicePicker
        {form}
        {path}
        {label}
        options={(snapshot?.maintenanceWindows ?? [])
            .filter((w) => w.state === 'Active')
            .map((w) => ({
                value: w.id,
                label: [w.name, t(`enum.WindowFrequency.${w.frequency}`), w.timeZone].join(' · '),
            }))}
    />
{/snippet}
<!-- a component's subsystem, named with its system ("ERP / Finance"); only active subsystems (D-68) -->
{#snippet subsystemPicker(form: Form<Record<string, unknown>, unknown>, path: string, label: string)}
    <ChoicePicker
        {form}
        {path}
        {label}
        options={(snapshot?.subsystems ?? [])
            .filter((x) => x.state === 'Active')
            .map((x) => ({
                value: x.id,
                label: partLabel(snapshot?.systems.find((y) => y.id === x.system)?.name ?? x.systemName ?? '', x.name),
            }))
            .sort((a, b) => a.label.localeCompare(b.label, 'en'))}
    />
{/snippet}
<!-- an owner team on the generated pages, with its contact card (D-44): a detail's field and a related list's cell -->
{#snippet teamValue(value: unknown)}
    {#if typeof value === 'string' && snapshot}<TeamCard team={value} {snapshot} {t} />{/if}
{/snippet}
{#snippet teamCell(row: Readonly<Record<string, unknown>>)}
    {#if typeof row['team'] === 'string' && snapshot}<TeamCard
            team={row['team']}
            {snapshot}
            {t}
            fallback={typeof row['teamName'] === 'string' ? row['teamName'] : ''}
        />{/if}
{/snippet}
<!-- an entry of the app's own in the navigation: the map above the model's groups, the databases and
     shares in the Landscape group (navGroups) -->
{#snippet entry(
    to: string,
    icon:
        | 'me'
        | 'map'
        | 'due'
        | 'questions'
        | 'stores'
        | 'exposed'
        | 'openings'
        | 'impact'
        | 'calendar'
        | 'retention'
        | 'roadmap'
        | 'reviewDue'
        | 'import'
        | 'activity'
        | 'reports',
    label: string,
)}
    <li>
        <!-- as ScreenApp marks its entries: closed, the menu keeps the icon and hides the label -->
        <a href="#{to}" aria-current={current === `#${to}` ? 'page' : undefined}>
            <span class="t-nav-icon" aria-hidden="true"><NavIcon name={icon} /></span><span class="t-nav-label">
                {label}
            </span>
        </a>
    </li>
{/snippet}
<!-- the roadmap and when reviews are due (E-7, E-11) join the Planning group after the model's reviews -->
{#snippet planningNav()}{@render entry('/roadmap', 'roadmap', roadmap.title)}{@render entry(
        '/review-due',
        'reviewDue',
        reviewDue.title,
    )}{@render entry('/reports', 'reports', t('report.title'))}{/snippet}
{#snippet reviewsIcon()}<NavIcon name="ReviewsScreen" />{/snippet}
{#snippet landscapeNav()}{@render entry('/stores', 'stores', lists.stores.title)}{@render entry(
        '/import',
        'import',
        t('app.import'),
    )}{/snippet}
<!-- the app's exposed interfaces (D-27) join the Network group after the model's screens -->
{#snippet networkNav()}{@render entry('/exposed', 'exposed', lists.exposed.title)}{@render entry(
        '/openings',
        'openings',
        lists.openings.title,
    )}{/snippet}
<!-- what goes down in a patch window and the coming windows (D-32) join the Operations group after the model's screens -->
{#snippet operationsNav()}{@render entry('/patch-impact', 'impact', lists.patchImpact.title)}{@render entry(
        '/patch-calendar',
        'calendar',
        lists.patchCalendar.title,
    )}{/snippet}
<!-- retention per system and category (D-37) joins the Compliance group after the model's regimes -->
{#snippet complianceNav()}{@render entry('/retention', 'retention', lists.retention.title)}{@render entry(
        '/activity',
        'activity',
        t('activity.title'),
    )}{/snippet}
{#snippet systemsIcon()}<NavIcon name="SystemsScreen" />{/snippet}
{#snippet componentsIcon()}<NavIcon name="ComponentsScreen" />{/snippet}
{#snippet subsystemsIcon()}<NavIcon name="SubsystemsScreen" />{/snippet}
{#snippet frameworksIcon()}<NavIcon name="FrameworksScreen" />{/snippet}
{#snippet accountsIcon()}<NavIcon name="AccountsScreen" />{/snippet}
{#snippet certificatesIcon()}<NavIcon name="CertificatesScreen" />{/snippet}
{#snippet vendorsIcon()}<NavIcon name="VendorsScreen" />{/snippet}
{#snippet hostsIcon()}<NavIcon name="HostsScreen" />{/snippet}
{#snippet patchWindowsIcon()}<NavIcon name="MaintenanceWindowsScreen" />{/snippet}
{#snippet backupsIcon()}<NavIcon name="BackupsScreen" />{/snippet}
{#snippet sitesIcon()}<NavIcon name="SitesScreen" />{/snippet}
{#snippet siteConnectionsIcon()}<NavIcon name="SiteConnectionsScreen" />{/snippet}
{#snippet segmentsIcon()}<NavIcon name="SegmentsScreen" />{/snippet}
{#snippet devicesIcon()}<NavIcon name="DevicesScreen" />{/snippet}
{#snippet networkDevicesIcon()}<NavIcon name="NetworkDevicesScreen" />{/snippet}
{#snippet clientNetworksIcon()}<NavIcon name="ClientNetworksScreen" />{/snippet}
{#snippet wirelessIcon()}<NavIcon name="WirelessNetworksScreen" />{/snippet}
{#snippet identityProvidersIcon()}<NavIcon name="IdentityProvidersScreen" />{/snippet}
{#snippet teamsIcon()}<NavIcon name="TeamsScreen" />{/snippet}
{#snippet peopleIcon()}<NavIcon name="PeopleScreen" />{/snippet}
{#snippet signInsIcon()}<NavIcon name="SignInsScreen" />{/snippet}
{#snippet regimesIcon()}<NavIcon name="RegimesScreen" />{/snippet}

<ScreenApp
    {app}
    api={{ requests, rules, shapes }}
    {roles}
    {texts}
    {locale}
    {notation}
    bind:navClosed
    title={t('app.title')}
    navLabel={t('app.nav')}
    home="/me"
    routes={{
        '/me': mePage,
        '/me/:person': mePage,
        '/map': map,
        '/roadmap': roadmapPage,
        '/review-due': reviewDuePage,
        '/reviews/:id': campaign,
        '/activity': activityPage,
        '/reports': reportsIndex,
        '/reports/protection': protectionReportPage,
        '/reports/continuity': continuityReportPage,
        '/reports/roadmap': roadmapReportPage,
        '/reports/questions': questionsReportPage,
        '/reports/review/:id': reviewReportPage,
        '/reports/system/:id': systemSheetPage,
        '/stores': stores,
        '/exposed': exposed,
        '/retention': retention,
        '/due': due,
        '/questions': questionsPage,
        '/questions/list': questionsListPage,
        '/openings': openings,
        '/patch-impact': patchImpact,
        '/patch-calendar': patchCalendar,
        '/systems/:id': system,
        '/impact': impact,
        '/import': importScreen,
    }}
    pages={{
        systems,
        subsystems,
        components,
        links,
        frameworks: majors,
        accounts,
        certificates,
        vendors,
        hosts,
        sites,
        siteConnections,
        segments,
        clientNetworks,
        wirelessNetworks,
        identityProviders,
        teams,
        people,
        signIns,
        maintenanceWindows: patchWindows,
        backups,
        networkDevices,
        devices,
        haGroups,
        deviceConnections,
    }}
    asides={{
        hostDetails: hostAside,
        componentDetails: componentAside,
        siteDetails: siteAside,
        siteConnectionDetails: siteConnectionAside,
        segmentDetails: segmentAside,
        clientNetworkDetails: clientNetworkAside,
        identityProviderDetails: identityProviderAside,
        maintenanceWindowDetails: patchWindowAside,
        networkDeviceDetails: networkDeviceAside,
        deviceDetails: deviceAside,
        frameworkDetails: frameworkAside,
        vendorDetails: vendorAside,
        accountDetails: accountAside,
        certificateDetails: certificateAside,
    }}
    inputs={{
        interface: interfacePicker,
        host: hostPicker,
        site: sitePicker,
        peer: sitePicker,
        segment: segmentPicker,
        managementSegment: segmentPicker,
        patchWindow: patchWindowPicker,
        systems: scopeSystems,
        subsystem: subsystemPicker,
    }}
    values={{ team: teamValue }}
    cells={{ team: teamCell }}
    navGroups={{
        Landscape: landscapeNav,
        Operations: operationsNav,
        Network: networkNav,
        Compliance: complianceNav,
        Planning: planningNav,
    }}
    icons={{
        SystemsScreen: systemsIcon,
        ComponentsScreen: componentsIcon,
        SubsystemsScreen: subsystemsIcon,
        FrameworksScreen: frameworksIcon,
        AccountsScreen: accountsIcon,
        CertificatesScreen: certificatesIcon,
        VendorsScreen: vendorsIcon,
        HostsScreen: hostsIcon,
        MaintenanceWindowsScreen: patchWindowsIcon,
        BackupsScreen: backupsIcon,
        SitesScreen: sitesIcon,
        SiteConnectionsScreen: siteConnectionsIcon,
        SegmentsScreen: segmentsIcon,
        DevicesScreen: devicesIcon,
        NetworkDevicesScreen: networkDevicesIcon,
        ClientNetworksScreen: clientNetworksIcon,
        WirelessNetworksScreen: wirelessIcon,
        IdentityProvidersScreen: identityProvidersIcon,
        TeamsScreen: teamsIcon,
        PeopleScreen: peopleIcon,
        SignInsScreen: signInsIcon,
        RegimesScreen: regimesIcon,
        ReviewsScreen: reviewsIcon,
    }}
>
    {#snippet nav()}
        {@render entry('/me', 'me', t('me.title'))}
        {@render entry('/map', 'map', t('app.map'))}
        <!-- what comes due (D-51), right under the map: the owners' to-do list -->
        {@render entry('/due', 'due', t('list.due'))}
        <!-- what the landscape doesn't say yet (D-52) -->
        {@render entry('/questions', 'questions', t('list.questions'))}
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
        <Button variant="ghost" {loading} onclick={() => void reload()}>{t('app.reload')}</Button>
    {/snippet}
</ScreenApp>
