<!--
  @component
  Risks (D-84, R1): the risk register judged per regime, and what each asset inherits. Each open risk with what it is on,
  severity, occurrence and detection, its priority number, and for each of its regimes whether that regime requires action
  (its own thresholds, else RPN 100 or severity 9); its treatment, and who accepted it when it is accepted; for a risk on a
  technical system or space, the protection it earns as a hint for the severity. Below, every asset in use with the risks it
  carries: its own, its type's and those of each characteristic it carries. Both worked out on this page (upstream
  suggestion 75); the server's to-do is a risk nobody has decided about.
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
    import PageTabs from './PageTabs.svelte';
    import { inherited, register, type RegisterRow } from './risks';
    import { en as texts } from './tarol/messages';

    const t = getMessages();
    const risks = all<RisksRow>(() => requests.risks());
    const regimes = all<RegimesRow>(() => requests.regimes());
    const requirements = all<RequirementsRow>(() => requests.requirements());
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
    const label = (key: string): string => (texts as Record<string, string>)[key] ?? key;
    const treatment = (r: RegisterRow): string =>
        r.treatment === null ? t('risks.undecided') : label(`enum.RiskTreatment.${r.treatment}`);
</script>

<article class="risks">
    <h1>{t('risks.title')}</h1>
    <p>{t('risks.lead')}</p>
    <Incomplete {lists} />
    {#if failed}
        <p role="alert">{t(failed.kind === 'invalid' ? 'error.generic' : failed.code)}</p>
    {:else if !ready}
        <p aria-busy="true">{t('risks.loading')}</p>
    {:else}
        <PageTabs
            label={t('risks.title')}
            tabs={[
                { id: 'register', title: t('risks.register'), count: rows.length },
                { id: 'assets', title: t('risks.assets'), count: carried.length },
            ]}
        >
            {#snippet children(tab: string)}
                {#if tab === 'register'}
                    {#if rows.length === 0}
                        <p>{t('risks.empty')}</p>
                    {:else}
                        <table aria-label={t('risks.register')}>
                            <thead>
                                <tr>
                                    <th scope="col">{t('risks.risk')}</th>
                                    <th scope="col">{t('risks.on')}</th>
                                    <th scope="col">{t('risks.sod')}</th>
                                    <th scope="col">{t('risks.rpn')}</th>
                                    <th scope="col">{t('risks.residual')}</th>
                                    <th scope="col">{t('risks.regimes')}</th>
                                    <th scope="col">{t('risks.treatment')}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {#each rows as r (r.id)}
                                    <tr>
                                        <td><a href="#/risk-register/{r.id}">{r.title}</a></td>
                                        <td>
                                            {#if r.target}
                                                <span class="muted">{r.target.kind}</span>
                                                <a href={r.target.href}>{r.target.name}</a>
                                            {/if}
                                            {#if r.hint}<div class="muted">
                                                    {t('risks.hint', { hint: r.hint })}
                                                </div>{/if}
                                        </td>
                                        <td>{r.severity} · {r.occurrence} · {r.detection}</td>
                                        <td>{r.rpn}</td>
                                        <td>
                                            {#if r.residual}
                                                {r.residual.severity} · {r.residual.occurrence} · {r.residual.detection} =
                                                {r.residual.rpn}
                                            {:else}<span class="muted">{t('risks.noResidual')}</span>{/if}
                                            {#each r.reducedBy as q (q.id)}
                                                <div class="muted">
                                                    {t('risks.reducedBy')} <a href="#/requirements/{q.id}">{q.title}</a>
                                                </div>
                                            {/each}
                                        </td>
                                        <td>
                                            {#each r.regimes as g (g.id)}
                                                <div>
                                                    {g.name}:
                                                    {g.actionRequired
                                                        ? t('risks.actionRequired')
                                                        : t('risks.noAction')}{#if g.residualAcceptable !== null}; {g.residualAcceptable
                                                            ? t('risks.residualAcceptable')
                                                            : t('risks.residualNotAcceptable')}{/if}
                                                </div>
                                            {/each}
                                        </td>
                                        <td>
                                            {treatment(r)}
                                            {#if r.accepted}
                                                <div class="muted">
                                                    {t('risks.acceptedBy', {
                                                        by: r.accepted.by,
                                                        on: r.accepted.on ?? '',
                                                    })}
                                                </div>
                                            {/if}
                                        </td>
                                    </tr>
                                {/each}
                            </tbody>
                        </table>
                    {/if}
                {:else if tab === 'assets'}
                    <p class="muted">{t('risks.assetsLead')}</p>
                    {#if carried.length === 0}
                        <p>{t('risks.assetsEmpty')}</p>
                    {:else}
                        <table aria-label={t('risks.assets')}>
                            <thead>
                                <tr>
                                    <th scope="col">{t('risks.asset')}</th>
                                    <th scope="col">{t('risks.risk')}</th>
                                    <th scope="col">{t('risks.via')}</th>
                                    <th scope="col">{t('risks.rpn')}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {#each carried as c (`${c.asset.href} ${c.risk.id}`)}
                                    <tr>
                                        <td>
                                            <span class="muted">{c.asset.kind}</span>
                                            <a href={c.asset.href}>{c.asset.name}</a>
                                        </td>
                                        <td><a href="#/risk-register/{c.risk.id}">{c.risk.title}</a></td>
                                        <td>{t(`risks.via.${c.via.kind}`, { name: c.via.name })}</td>
                                        <td>
                                            {c.risk.rpn}{c.risk.actionRequired ? ` · ${t('risks.actionRequired')}` : ''}
                                        </td>
                                    </tr>
                                {/each}
                            </tbody>
                        </table>
                    {/if}
                {/if}
            {/snippet}
        </PageTabs>
    {/if}
</article>

<style>
    .risks {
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
