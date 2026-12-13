<!--
  @component
  My landscape (D-45, ADR-006 E-10): the start page for the person signed in. The host says who that is (`/api/me`); a
  person is found by their login, mail or name (`personFor`). It shows their teams with their contact cards, everything
  those teams own that is in use, what comes due for those teams in the next 90 days (the Due inbox's lines, `dueFor`,
  D-51) and the recent changes others made to those items (the audit history). When nobody matches, or to see a colleague's landscape, a person
  is chosen: `#/me/<person>`.
-->
<script lang="ts">
    import { ChangeHistory, getScreenContext } from '@clorat/tarol-components';
    import { Select, type Translate } from '@clorat/tarol-design';
    import { changeHistory, type ChangeHistory as History } from '@clorat/tarol-svelte';
    import { limits, requests } from './api';
    import { dueFor, dueIn, dueItems } from './due';
    import type { Snapshot } from './landscape';
    import { myLandscape, personFor, type SignedIn } from './me';
    import TeamCard from './TeamCard.svelte';
    import { ownedKinds, type OwnedKind } from './teams';
    import { fieldEnums } from './tarol/messages';

    interface Props {
        snapshot: Snapshot;
        t: Translate;
        /** Who the host says is signed in. */
        me: SignedIn | undefined;
        /** A person chosen in the URL (`#/me/<id>`), else the one signed in. */
        person?: string | undefined;
        /** Today (ISO date): what comes due is counted from it. */
        today: string;
    }
    const { snapshot, t, me, person, today }: Props = $props();
    const ctx = getScreenContext();

    const signedIn = $derived(me ? personFor(snapshot, me) : undefined);
    const shown = $derived(person ? snapshot.people.find((p) => p.id === person) : signedIn);
    const mine = $derived(shown ? myLandscape(snapshot, shown.id) : undefined);
    const people = $derived(
        snapshot.people
            .filter((p) => p.state === 'Active')
            .map((p) => ({ value: p.id, label: p.name }))
            .sort((a, b) => a.label.localeCompare(b.label, 'en')),
    );

    // what comes due for the person's teams within the horizon, what has passed included (the Due inbox has the rest)
    const horizon = 90;
    const due = $derived(
        mine
            ? dueFor(dueItems(snapshot, today), new Set(mine.teams.map((x) => x.id))).filter((i) => i.days <= horizon)
            : [],
    );

    // each kind's aggregate, for the link to an item's page
    const aggregateOf: Record<OwnedKind, string> = {
        systems: 'SoftwareSystem',
        subsystems: 'Subsystem',
        hosts: 'Host',
        accounts: 'Account',
        certificates: 'Certificate',
        vendors: 'Vendor',
        sites: 'Site',
        segments: 'Segment',
        clientNetworks: 'ClientNetwork',
        wirelessNetworks: 'WirelessNetwork',
        networkDevices: 'NetworkDevice',
        haGroups: 'HaGroup',
        maintenanceWindows: 'MaintenanceWindow',
        identityProviders: 'IdentityProvider',
        regimes: 'ComplianceRegime',
    };
    const hrefOf = (kind: OwnedKind, id: string): string | undefined =>
        kind === 'systems' ? `#/systems/${id}` : ctx.href(aggregateOf[kind], id);
    const groups = $derived(
        ownedKinds
            .map((k) => ({ kind: k, items: (mine?.owned ?? []).filter((i) => i.kind === k) }))
            .filter((g) => g.items.length > 0),
    );

    // what others changed on those items, newest first (the audit history; the signed-in person's own changes left out)
    const names = $derived(new Map((mine?.owned ?? []).map((i) => [i.id, i.name])));
    const targets = $derived(mine ? mine.owned.map((i) => i.id) : null);
    const history = changeHistory(requests.tarolAudit, () => targets, { limits: limits.tarolAudit });
    const others: History = {
        get items() {
            return history.items.filter((c) => c.actor.id !== me?.subject);
        },
        get hasMore() {
            return history.hasMore;
        },
        get loading() {
            return history.loading;
        },
        get ready() {
            return history.ready;
        },
        get violation() {
            return history.violation;
        },
        get requestId() {
            return history.requestId;
        },
        get stale() {
            return history.stale;
        },
        more: () => history.more(),
        refresh: () => history.refresh(),
    };
</script>

<section class="me" aria-labelledby="me-title">
    <h1 id="me-title">{shown ? t('me.titleOf', { name: shown.name }) : t('me.title')}</h1>
    {#if !signedIn && me}
        <p class="who">{t('me.unknown', { subject: me.subject })}</p>
    {/if}
    <div class="choose">
        <Select
            label={t('me.choose')}
            options={people}
            value={shown?.id ?? null}
            placeholder="—"
            onchange={(e: Event) => {
                const v = (e.currentTarget as HTMLSelectElement).value;
                if (v) location.hash = `#/me/${v}`;
            }}
        />
    </div>

    {#if mine}
        <section aria-labelledby="me-teams">
            <h2 id="me-teams">{t('me.teams')}</h2>
            {#each mine.teams as team (team.id)}
                <p><TeamCard team={team.id} {snapshot} {t} /></p>
            {:else}
                <p class="muted">{t('me.noTeams')}</p>
            {/each}
        </section>

        <section aria-labelledby="me-due">
            <h2 id="me-due">{t('me.due')}</h2>
            <ul class="due">
                {#each due as item (item.id)}
                    <li>
                        <a href={item.href}>{t(`due.kind.${item.kind}`, { what: item.what })}</a>:
                        {t(`due.action.${item.action}`)}, <time datetime={item.when}>{item.when}</time>
                        ({dueIn(t, item.days)})
                    </li>
                {:else}
                    <li class="muted">{t('me.dueNone', { n: String(horizon) })}</li>
                {/each}
            </ul>
            <p><a href="#/due">{t('me.dueAll')}</a></p>
        </section>

        <section aria-labelledby="me-owned">
            <h2 id="me-owned">{t('me.owned', { count: mine.owned.length })}</h2>
            {#each groups as g (g.kind)}
                <section aria-labelledby="me-owned-{g.kind}" class="kind">
                    <h3 id="me-owned-{g.kind}">{t(`owned.${g.kind}`)} ({g.items.length})</h3>
                    <ul>
                        {#each g.items as item (item.id)}
                            {@const href = hrefOf(g.kind, item.id)}
                            <li>
                                {#if href}<a {href}>{item.name}</a>{:else}{item.name}{/if}
                            </li>
                        {/each}
                    </ul>
                </section>
            {:else}
                <p class="muted">{t('detail.none')}</p>
            {/each}
        </section>

        <section aria-labelledby="me-changes">
            <h2 id="me-changes">{t('me.changes')}</h2>
            <ChangeHistory
                history={others}
                label={(id) => names.get(id)}
                enums={fieldEnums}
                showTarget
                title={t('me.changes')}
            />
        </section>
    {/if}
</section>

<style>
    .me {
        display: grid;
        gap: 1rem;
        max-width: 72rem;
    }
    h1 {
        margin: 0;
    }
    h2 {
        margin: 0 0 0.5rem;
        font-size: 1.125rem;
    }
    h3 {
        margin: 0 0 0.25rem;
        font-size: 1rem;
    }
    .choose {
        max-width: 20rem;
    }
    .kind {
        display: inline-block;
        vertical-align: top;
        min-width: 14rem;
        margin: 0 1.5rem 1rem 0;
    }
    ul {
        margin: 0;
        padding-left: 1.25rem;
    }
    .muted,
    .who {
        color: var(--t-color-text-muted, #5b6370);
    }
</style>
