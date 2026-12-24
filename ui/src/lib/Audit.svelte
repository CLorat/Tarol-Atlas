<!--
  @component
  Audit (D-86, R3): pick a management system or regime and see its risks, per asset, in three groups: reduced to an
  acceptable level (the residual acceptable to this regime and every reducing requirement reviewed fulfilled on the asset),
  accepted (by whom, when, why), and open. Each with its priority number before and after treatment, and its requirements
  with their fulfilment on the asset. Worked out on this page from the server's lists (D-84).
-->
<script lang="ts">
    import { getMessages } from '@clorat/tarol-design';
    import { all } from '@clorat/tarol-svelte';
    import {
        requests,
        type AccountsRow,
        type VpnsRow,
        type ApplicationsRow,
        type DataStoresRow,
        type EquipmentListRow,
        type FulfilmentsRow,
        type HostCharacteristicsRow,
        type HostsRow,
        type RegimesRow,
        type RequirementsRow,
        type RisksRow,
        type SpaceCharacteristicsRow,
        type SpacesRow,
        type TechnicalSystemCharacteristicsRow,
        type TechnicalSystemsRow,
    } from './api';
    import Incomplete from './Incomplete.svelte';
    import { audit, met, type AuditRow } from './audit';
    import { inherited, register } from './risks';
    import { en as texts } from './tarol/messages';

    const t = getMessages();
    const risks = all<RisksRow>(() => requests.risks());
    const regimes = all<RegimesRow>(() => requests.regimes());
    const requirements = all<RequirementsRow>(() => requests.requirements());
    const fulfilments = all<FulfilmentsRow>(() => requests.fulfilments());
    const spaces = all<SpacesRow>(() => requests.spaces());
    const spaceCharacteristics = all<SpaceCharacteristicsRow>(() => requests.spaceCharacteristics());
    const systems = all<TechnicalSystemsRow>(() => requests.technicalSystems());
    const systemCharacteristics = all<TechnicalSystemCharacteristicsRow>(() =>
        requests.technicalSystemCharacteristics(),
    );
    const applications = all<ApplicationsRow>(() => requests.applications());
    const hosts = all<HostsRow>(() => requests.hosts());
    const hostCharacteristics = all<HostCharacteristicsRow>(() => requests.hostCharacteristics());
    const equipment = all<EquipmentListRow>(() => requests.equipmentList());
    const dataStores = all<DataStoresRow>(() => requests.dataStores());
    const accounts = all<AccountsRow>(() => requests.accounts());
    const vpns = all<VpnsRow>(() => requests.vpns());
    const lists = [
        risks,
        regimes,
        requirements,
        fulfilments,
        spaces,
        spaceCharacteristics,
        systems,
        systemCharacteristics,
        applications,
        hosts,
        hostCharacteristics,
        equipment,
        dataStores,
        accounts,
        vpns,
    ];
    const failed = $derived(lists.find((l) => l.violation)?.violation);
    const ready = $derived(lists.every((l) => l.ready));
    const rows = $derived(
        register(risks.items, regimes.items, { systems: systems.items, spaces: spaces.items }, requirements.items),
    );
    const carried = $derived(
        inherited(rows, {
            spaces: spaces.items,
            spaceCharacteristics: spaceCharacteristics.items,
            systems: systems.items,
            systemCharacteristics: systemCharacteristics.items,
            applications: applications.items,
            hosts: hosts.items,
            hostCharacteristics: hostCharacteristics.items,
            equipment: equipment.items,
            dataStores: dataStores.items,
            accounts: accounts.items,
            vpns: vpns.items,
        }),
    );
    // the regimes that have risks, by name; the first is chosen until the reader picks another
    const withRisks = $derived(
        regimes.items
            .filter((g) => rows.some((r) => r.regimes.some((x) => x.id === g.id)))
            .sort((a, b) => a.name.localeCompare(b.name)),
    );
    let picked = $state('');
    const regime = $derived(picked !== '' ? picked : (withRisks[0]?.id ?? ''));
    const result = $derived(audit(regime, rows, carried, fulfilments.items));
    const label = (key: string): string => (texts as Record<string, string>)[key] ?? key;
    const status = (s: string | null): string =>
        s === null ? t('audit.neverReviewed') : label(`enum.FulfilmentStatus.${s}`);
</script>

{#snippet group(id: string, title: string, list: readonly AuditRow[], accepted: boolean)}
    <section aria-labelledby={id}>
        <h2 {id}>{title} ({list.length})</h2>
        {#if list.length === 0}
            <p class="muted">{t('audit.none')}</p>
        {:else}
            <table aria-labelledby={id}>
                <thead>
                    <tr>
                        <th scope="col">{t('audit.risk')}</th>
                        <th scope="col">{t('audit.asset')}</th>
                        <th scope="col">{t('audit.before')}</th>
                        <th scope="col">{t('audit.after')}</th>
                        <th scope="col">{accepted ? t('audit.acceptance') : t('audit.requirements')}</th>
                    </tr>
                </thead>
                <tbody>
                    {#each list as row (`${row.risk.id} ${row.asset?.id ?? ''}`)}
                        <tr>
                            <td><a href="#/risk-register/{row.risk.id}">{row.risk.title}</a></td>
                            <td>
                                {#if row.asset}
                                    <span class="muted">{row.asset.kind}</span>
                                    <a href={row.asset.href}>{row.asset.name}</a>
                                {:else}<span class="muted">{t('audit.noAsset')}</span>{/if}
                            </td>
                            <td>{row.risk.rpn}</td>
                            <td>{row.risk.residual?.rpn ?? '–'}</td>
                            <td>
                                {#if accepted && row.risk.accepted}
                                    {t('audit.acceptedBy', {
                                        by: row.risk.accepted.by,
                                        on: row.risk.accepted.on ?? '',
                                    })}
                                    {#if row.risk.accepted.why}<div class="muted">{row.risk.accepted.why}</div>{/if}
                                {:else if row.requirements.length === 0}
                                    <span class="muted">{t('audit.noRequirement')}</span>
                                {:else}
                                    {#each row.requirements as q (q.id)}
                                        <div class:muted={met(q.status)}>
                                            <a href="#/requirements/{q.id}">{q.title}</a>: {status(q.status)}
                                        </div>
                                    {/each}
                                {/if}
                            </td>
                        </tr>
                    {/each}
                </tbody>
            </table>
        {/if}
    </section>
{/snippet}

<article class="audit">
    <h1>{t('audit.title')}</h1>
    <p>{t('audit.lead')}</p>
    <Incomplete {lists} />
    {#if failed}
        <p role="alert">{t(failed.kind === 'invalid' ? 'error.generic' : failed.code)}</p>
    {:else if !ready}
        <p aria-busy="true">{t('audit.loading')}</p>
    {:else if withRisks.length === 0}
        <p>{t('audit.empty')}</p>
    {:else}
        <label>
            {t('audit.regime')}
            <select bind:value={picked}>
                {#each withRisks as g (g.id)}
                    <option value={g.id} selected={g.id === regime}>{g.name}</option>
                {/each}
            </select>
        </label>
        {@render group('audit-reduced', t('audit.reduced'), result.reduced, false)}
        {@render group('audit-accepted', t('audit.accepted'), result.accepted, true)}
        {@render group('audit-open', t('audit.open'), result.open, false)}
    {/if}
</article>

<style>
    .audit {
        max-width: 72rem;
    }
    table {
        border-collapse: collapse;
        width: 100%;
    }
    th,
    td {
        text-align: left;
        vertical-align: top;
        padding: var(--t-space-1) var(--t-space-2);
        border-bottom: 1px solid var(--t-color-border);
    }
    .muted {
        color: var(--t-color-fg-muted);
    }
</style>
