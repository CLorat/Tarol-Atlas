<!--
  @component
  One system: its facts and protection needs (from the generated SystemDetails read) with the model's changes of it, its
  components with the needs they inherit, their connections (the system context on the map's engine, V2: the interfaces
  each offers as ports and the links that attach to them, and the same as a list per component with links to the map's
  "what needs it" and "what it needs", V3, D-18), how its users sign in (D-31), its vendors, accounts and certificates,
  and its history (the
  system's, its components' and their links'). Everything but the facts comes from the snapshot the lists use.
-->
<script lang="ts">
    import { ChangeHistory, DetailLayout, ScreenActions } from '@clorat/tarol-components';
    import { Button, type Translate } from '@clorat/tarol-design';
    import { lifecycle } from './lifecycle';
    import { reviewDueRows } from './reviews';
    import { changeHistory, query } from '@clorat/tarol-svelte';
    import { limits, requests, type SoftwareSystemId, type SystemDetails } from './api';
    import { systemContext, type Connection } from './map/context';
    import SystemContext from './map/SystemContext.svelte';
    import { periodText, retentionRows } from './retention';
    import { commandLabel } from './commands';
    import RowFix from './RowFix.svelte';
    import { componentRows, needRank, type HeldData, type Need, type Objective, type Snapshot } from './landscape';
    import { partsOf } from './subsystems';
    import { accountRows, certificateRows } from './parties';
    import { noSignIn, systemSignIns } from './identity';
    import TeamCard from './TeamCard.svelte';
    import { fieldEnums } from './tarol/messages';
    import ImpactLink from './impact/ImpactLink.svelte';
    import LinkButtons from './items/LinkButtons.svelte';
    import NotesPanel from './items/NotesPanel.svelte';
    import { pinnedNotes } from './notes';
    import { backupRows, systemContinuity } from './continuity';
    import { systemOperations } from './operations';
    import { isolationQuery } from './url-state';
    import type { Direction } from './map/landscape-graph';

    interface Props {
        id: string;
        snapshot: Snapshot;
        t: Translate;
        /** May pin and unpin notes (D-47). */
        canEdit: boolean;
    }
    const { id, snapshot, t, canEdit }: Props = $props();
    const notes = $derived(pinnedNotes(snapshot).get(id) ?? []);
    const today = new Date().toISOString().slice(0, 10);
    // its backups and its components' (D-48), and its DR site by name
    const ownBackups = $derived(backupRows(snapshot, today).filter((b) => b.systemId === id && b.state === 'Active'));
    const continuity = $derived(systemContinuity(snapshot, today).get(id));
    const operations = $derived(systemOperations(snapshot).get(id));
    const recorded = (v: string | boolean | null | undefined): string =>
        v === null || v === undefined || v === ''
            ? t('recovery.notAgreed')
            : typeof v === 'boolean'
              ? t(v ? 'flag.yes' : 'flag.no')
              : v;

    const details = query<SystemDetails>(() => requests.systemDetails({ softwareSystem: id as SoftwareSystemId }));

    const rows = $derived(componentRows(snapshot).filter((r) => r.systemId === id));
    // its components by subsystem, the core last (D-67): one shape for every system
    const parts = $derived(partsOf(snapshot, id, rows));
    const vendorNames = $derived(new Map(snapshot.vendors.map((v) => [v.id, v.name])));
    const row = $derived(snapshot.systems.find((x) => x.id === id));
    const accounts = $derived(accountRows(snapshot).filter((a) => a.systemId === id));
    const certificates = $derived(
        certificateRows(snapshot, today).filter((c) => row !== undefined && c.systems.includes(row.name)),
    );
    const signIn = $derived(systemSignIns(snapshot).get(id) ?? noSignIn);
    const names = $derived(new Map(snapshot.systems.map((x) => [x.id, x.name])));
    const connections = $derived(systemContext(snapshot, id));
    // where it stands in its lifecycle and what usually follows (E-8, D-55); the form opens from here
    const stage = $derived(lifecycle(snapshot, id, today));
    let screenActions = $state<ReturnType<typeof ScreenActions>>();
    // its review (E-11, D-57): the campaign it waits in, its last confirmation and when the next is due
    const review = $derived(reviewDueRows(snapshot, today).find((r) => r.id === id));
    const campaign = $derived(snapshot.reviewCampaigns.find((c) => c.id === row?.reviewCampaign));

    // ids in the history by their names: systems, components (System/name), frameworks, accounts, certificates, vendors
    const labels = $derived(
        new Map<string, string>([
            ...snapshot.systems.map((x): [string, string] => [x.id, x.name]),
            ...snapshot.components.map((c): [string, string] => [c.id, `${names.get(c.system) ?? c.system}/${c.name}`]),
            ...snapshot.interfaces.map((i): [string, string] => [
                i.id,
                `${i.systemName ?? ''}/${i.componentName ?? ''}:${i.name}`,
            ]),
            ...snapshot.frameworks.map((f): [string, string] => [f.id, f.name]),
            ...snapshot.accounts.map((a): [string, string] => [a.id, a.name]),
            ...snapshot.certificates.map((c): [string, string] => [c.id, c.subject]),
            ...snapshot.vendors.map((v): [string, string] => [v.id, v.name]),
        ]),
    );
    const linkLabels = $derived(
        new Map(
            snapshot.links.map((l): [string, string] => [
                l.id,
                `${labels.get(l.source) ?? l.source} → ${labels.get(l.interface) ?? labels.get(l.target) ?? l.target} (${t(`enum.LinkKind.${l.kind}`)})`,
            ]),
        ),
    );

    // the history of the system, its components, their interfaces and links, in one list (Tarol.Audit, the generated read)
    const targets = $derived.by(() => {
        const mine = new Set(snapshot.components.filter((c) => c.system === id).map((c) => c.id));
        const offered = snapshot.interfaces.filter((i) => mine.has(i.offeredBy)).map((i) => i.id);
        const links = snapshot.links.filter((l) => mine.has(l.source) || mine.has(l.target)).map((l) => l.id);
        return [id, ...mine, ...offered, ...links];
    });
    const history = changeHistory(requests.tarolAudit, () => targets, { limits: limits.tarolAudit });
    const label = (target: string): string | undefined => labels.get(target) ?? linkLabels.get(target);

    const need = (n: string): string => t(`enum.ProtectionNeed.${n}`);
    // inherited: the need alone (the systems it serves are their own column); own: marked, with what it would inherit
    const needText = (n: Need): string => {
        if (!n.local) return need(n.need);
        if (n.need === n.inherited) return t('need.local', { need: need(n.need) });
        return t('need.ownShort', { need: need(n.need), inherited: need(n.inherited) });
    };
    const objective = (o: string | null): string => (o ? t(`enum.RecoveryObjective.${o}`) : t('recovery.notAgreed'));
    // a component's objective: its own system's alone, else with the system it inherits it from (D-30)
    const objectiveText = (o: Objective | null): string =>
        !o
            ? ''
            : o.own
              ? objective(o.objective)
              : t('recovery.from', { objective: objective(o.objective), system: o.system });
    // the data a component holds (D-35), with the systems it comes from when they are not only its own
    // how long it keeps each category it holds (D-37), or none recorded
    const kept = $derived(retentionRows(snapshot).filter((r) => r.systemId === id));
    const regimeNames = $derived(new Map(snapshot.regimes.map((r) => [r.id, r.name])));
    const dataText = (held: readonly HeldData[]): string =>
        held
            .map((h) =>
                h.own && h.systems.length === 1
                    ? t(`enum.DataCategory.${h.category}`)
                    : t('data.from', { category: t(`enum.DataCategory.${h.category}`), systems: h.systems.join(', ') }),
            )
            .join(', ');
    const lowered = (n: Need): boolean => n.local && needRank[n.need] < needRank[n.inherited];
    const kindText = (k: string): string => t(`enum.LinkKind.${k}`);
    // the other end: this system's component by its page, another system's by that system's page
    const href = (c: Connection): string =>
        c.other.own ? `#/components/${c.other.id}` : `#/systems/${c.other.systemId}`;
    // V3: the map with a component and everything that needs it (what breaks if it is down), or everything it needs
    const onMap = (component: string, direction: Direction): string =>
        `${isolationQuery(component, direction, Infinity)}#/map`;
    const toMap = (component: string, direction: Direction) => (e: MouseEvent) => {
        e.preventDefault();
        window.history.replaceState(
            window.history.state,
            '',
            `${location.pathname}${isolationQuery(component, direction, Infinity)}${location.hash}`,
        );
        location.hash = '#/map';
        // the map starts at its top, not at the scroll position of this page
        window.scrollTo(0, 0);
    };
</script>

<p><a href="#/systems">{t('detail.back')}</a></p>
{#if details.violation?.kind === 'error' && details.violation.code === 'SoftwareSystem.NotFound'}
    <p role="alert">{t('detail.notFound')}</p>
{:else}
    <DetailLayout query={details} title={(d: SystemDetails) => d.name}>
        {#snippet meta(d: SystemDetails)}
            <span class="state state-{d.state}">{t(`state.SoftwareSystem.${d.state}`)}</span>
            <span class="sep environment">{t('col.environment')}: {t(`enum.EnvironmentKind.${d.environment}`)}</span>
            <!-- changed in place (D-53): the model's form of the command that sets it, for this system -->
            {#if d.state !== 'Retired'}<RowFix
                    fix={{
                        command: 'changeSystemEnvironment',
                        ids: { softwareSystem: id },
                        from: { environment: d.environment },
                    }}
                    label={commandLabel('changeSystemEnvironment')}
                    item={d.name}
                    compact
                />{/if}
            <span class="sep owner">
                {t('detail.owner')}:
                {#if d.team}<TeamCard team={d.team} {snapshot} {t} fallback={row?.teamName ?? ''} />{:else}{t(
                        'team.none',
                    )}{/if}
            </span>
            {#if d.state !== 'Retired'}<RowFix
                    fix={{ command: 'changeSystemOwner', ids: { softwareSystem: id }, from: { team: d.team } }}
                    label={commandLabel('changeSystemOwner')}
                    item={d.name}
                    compact
                />{/if}
        {/snippet}
        {#snippet actions()}
            <ImpactLink starts={[{ kind: 'system', id }]} />
            <!-- the system on one page, to print or attach (E-13, D-76) -->
            <a href="#/reports/system/{id}">{t('report.sheet.open')}</a>
            <!-- the model's changes of a system (SystemsScreen), each with its form -->
            <ScreenActions bind:this={screenActions} read="systemDetails" {id} view={details} />
        {/snippet}
        {#snippet children(d: SystemDetails)}
            <!-- its runbook, dashboard, logs … first (D-47) -->
            <LinkButtons links={d.documentation} />
            {#if d.description}<p>{d.description}</p>{/if}
            <NotesPanel about={id} {notes} {canEdit} />

            <h2>{t('detail.lifecycle')}</h2>
            <dl class="cia dates">
                <dt>{t('field.SoftwareSystem.goLiveOn')}</dt>
                <dd>
                    {d.goLiveOn ?? '—'}{#if d.liveSince}<span class="since">
                            ({t('lifecycle.since', { date: d.liveSince })})
                        </span>{/if}
                </dd>
                <dt>{t('field.SoftwareSystem.sunsetOn')}</dt>
                <dd>
                    {d.sunsetOn ?? '—'}{#if d.sunsetSince}<span class="since">
                            ({t('lifecycle.since', { date: d.sunsetSince })})
                        </span>{/if}
                </dd>
                <dt>{t('field.SoftwareSystem.retireOn')}</dt>
                <dd>{d.retireOn ?? '—'}</dd>
            </dl>
            {#if stage.next !== null || (d.state === 'Retiring' && stage.dependants.length > 0)}
                <div class="next" role="note" aria-label={t('lifecycle.next')}>
                    {#if stage.next}<p>
                            {t(`lifecycle.${stage.next}`, {
                                goLiveOn: d.goLiveOn ?? '',
                                sunsetOn: d.sunsetOn ?? '',
                                retireOn: d.retireOn ?? '',
                                sunsetSince: d.sunsetSince ?? '',
                            })}
                        </p>{/if}
                    {#if (d.state === 'Retiring' || stage.next === 'sunsetOverdue') && stage.dependants.length > 0}
                        <p>
                            {t(
                                stage.dependants.length === 1
                                    ? 'lifecycle.dependants.one'
                                    : 'lifecycle.dependants.other',
                                {
                                    count: stage.dependants.length,
                                    systems: stage.dependants.join(', '),
                                },
                            )}
                        </p>
                    {/if}
                    {#if stage.next === 'planGoLive' || stage.next === 'planRetirement'}
                        <Button variant="secondary" onclick={() => screenActions?.start('planSystemDates')}>
                            {t('lifecycle.planDates')}
                        </Button>
                    {:else if stage.next === 'goLiveOverdue'}
                        <Button variant="secondary" onclick={() => screenActions?.start('putSystemLive')}>
                            {t('lifecycle.putLive')}
                        </Button>
                    {:else if stage.next === 'sunsetOverdue'}
                        <Button variant="secondary" onclick={() => screenActions?.start('startRetiringSystem')}>
                            {t('lifecycle.startSunset')}
                        </Button>
                    {:else if stage.next === 'retirementOverdue'}
                        <Button variant="secondary" onclick={() => screenActions?.start('retireSystem')}>
                            {t('lifecycle.retire')}
                        </Button>
                    {/if}
                </div>
            {/if}

            {#if review}
                <h2>{t('detail.review')}</h2>
                {#if row?.underReview && campaign}
                    <div class="next" role="note" aria-label={t('detail.review')}>
                        <p>{t('review.waiting', { campaign: campaign.name, due: campaign.due })}</p>
                        <Button variant="secondary" onclick={() => screenActions?.start('confirmSystemReview')}>
                            {t('enum.ReviewStatus.Confirmed')}
                        </Button>
                        <Button variant="secondary" onclick={() => screenActions?.start('declineSystemReview')}>
                            {t('enum.ReviewStatus.NotMine')}
                        </Button>
                    </div>
                {/if}
                <p>
                    {review.lastReviewed
                        ? t('review.lastReviewed', { date: review.lastReviewed, by: row?.lastReviewedBy ?? '' })
                        : t('review.never')}
                    {t('review.nextDue', {
                        due: review.nextDue ?? t('review.dueNow'),
                        interval: t(`review.every${String(review.interval)}`),
                    })}
                </p>
            {/if}

            <h2>{t('detail.protection')}</h2>
            <dl class="cia">
                <dt>{t('col.confidentiality')}</dt>
                <dd class="need-{d.confidentiality}">{need(d.confidentiality)}</dd>
                <dt>{t('col.integrity')}</dt>
                <dd class="need-{d.integrity}">{need(d.integrity)}</dd>
                <dt>{t('col.availability')}</dt>
                <dd class="need-{d.availability}">{need(d.availability)}</dd>
            </dl>

            <h2 class="with-edit">{t('detail.recovery')}</h2>
            {#if d.state !== 'Retired'}<RowFix
                    fix={{
                        command: 'setSystemRecoveryObjectives',
                        ids: { softwareSystem: id },
                        from: {
                            recoveryTime: d.recoveryTime,
                            recoveryPoint: d.recoveryPoint,
                            recoveryReason: d.recoveryReason,
                        },
                    }}
                    label={commandLabel('setSystemRecoveryObjectives')}
                    item={d.name}
                    compact
                />{/if}
            <dl class="cia">
                <dt>{t('field.SoftwareSystem.recoveryTime')}</dt>
                <dd>{objective(d.recoveryTime)}</dd>
                <dt>{t('field.SoftwareSystem.recoveryPoint')}</dt>
                <dd>{objective(d.recoveryPoint)}</dd>
                <dt>{t('col.drSite')}</dt>
                <dd>
                    {#if d.drSite}{continuity?.drSite}{#if d.standby}
                            ({t(`enum.Standby.${d.standby}`)}){/if}{:else}{t('recovery.notAgreed')}{/if}
                </dd>
                <dt>{t('col.redundancy')}</dt>
                <dd>{d.redundancy ? t(`enum.Redundancy.${d.redundancy}`) : t('recovery.notAgreed')}</dd>
                <dt>{t('col.backups')}</dt>
                <dd>
                    {#if ownBackups.length === 0}{t('detail.none')}{:else}
                        <ul class="backups">
                            {#each ownBackups as b (b.id)}
                                <li>
                                    <a href="#/backups/{b.id}">{b.of}: {b.scope}</a>,
                                    {t(`enum.BackupFrequency.${b.frequency}`)}, {b.where} ·
                                    {t('col.restoreTest')}: {b.lastRestoreTest ?? t('restore.never')}
                                    {#if b.tooRare}· <strong>{t('col.rpoGap')}</strong>{/if}
                                </li>
                            {/each}
                        </ul>
                    {/if}
                </dd>
                {#if d.recoveryReason}
                    <dt>{t('field.SoftwareSystem.recoveryReason')}</dt>
                    <dd>{d.recoveryReason}</dd>
                {/if}
            </dl>

            <h2>{t('detail.data')}</h2>
            <dl class="cia data">
                <dt>{t('col.classification')}</dt>
                <dd>
                    {d.dataClassification
                        ? t(`enum.DataClassification.${d.dataClassification}`)
                        : t('data.unclassified')}
                </dd>
                <dt>{t('col.dataCategories')}</dt>
                <dd>{d.dataCategories.map((k) => t(`enum.DataCategory.${k}`)).join(', ') || t('data.none')}</dd>
                <dt>{t('col.regimes')}</dt>
                <dd>
                    {d.regimes.map((r) => regimeNames.get(r) ?? r).join(', ') || t('data.none')}
                </dd>
            </dl>

            {#if kept.length > 0}
                <h3>{t('detail.retention')}</h3>
                <table class="retention">
                    <thead>
                        <tr>
                            <th scope="col">{t('col.dataCategory')}</th>
                            <th scope="col">{t('col.retention')}</th>
                            <th scope="col">{t('col.retentionBasis')}</th>
                            <th scope="col">{t('col.deletion')}</th>
                        </tr>
                    </thead>
                    <tbody>
                        {#each kept as r (r.id)}
                            <tr>
                                <th scope="row">{t(`enum.DataCategory.${r.category}`)}</th>
                                <td class:missing={!r.retention && r.personal}>{periodText(t, r.retention)}</td>
                                <td>{r.retention?.basis ?? ''}</td>
                                <td>{r.retention ? t(`enum.Deletion.${r.retention.deletion}`) : ''}</td>
                            </tr>
                        {/each}
                    </tbody>
                </table>
            {/if}

            <h2>{t('detail.operations')}</h2>
            <dl class="cia">
                <dt>{t('col.monitoring')}</dt>
                <dd>
                    {#if operations?.monitoringUrl}<a
                            href={operations.monitoringUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                        >
                            {operations.monitoringTool || operations.monitoringUrl}
                        </a>{:else}{recorded(operations?.monitoringTool)}{/if}
                </dd>
                <dt>{t('col.centralLogging')}</dt>
                <dd>{recorded(operations?.centralLogging)}</dd>
                <dt>{t('col.siem')}</dt>
                <dd>{recorded(operations?.siem)}</dd>
                <dt>{t('col.alertTeam')}</dt>
                <dd>{recorded(operations?.alertTeam)}</dd>
                <dt>{t('col.supportHours')}</dt>
                <dd>{recorded(operations?.supportHours ? t(`enum.SupportHours.${operations.supportHours}`) : null)}</dd>
                <dt>{t('field.SoftwareSystem.osPatchedBy')}</dt>
                <dd>{recorded(operations?.osPatchedBy)}</dd>
                <dt>{t('field.SoftwareSystem.middlewarePatchedBy')}</dt>
                <dd>{recorded(operations?.middlewarePatchedBy)}</dd>
                <dt>{t('field.SoftwareSystem.applicationPatchedBy')}</dt>
                <dd>{recorded(operations?.applicationPatchedBy)}</dd>
            </dl>

            <h2>{t('detail.components')}</h2>
            <table class="components">
                <thead>
                    <tr>
                        <th scope="col">{t('col.name')}</th>
                        <th scope="col">{t('col.kind')}</th>
                        <th scope="col">{t('field.Component.state')}</th>
                        <th scope="col">{t('col.confidentiality')}</th>
                        <th scope="col">{t('col.integrity')}</th>
                        <th scope="col">{t('col.availability')}</th>
                        <th scope="col">{t('detail.served')}</th>
                        <th scope="col">{t('detail.assessment')}</th>
                        <th scope="col">{t('col.rto')}</th>
                        <th scope="col">{t('col.rpo')}</th>
                        <th scope="col">{t('col.data')}</th>
                        <th scope="col">{t('col.frameworks')}</th>
                    </tr>
                </thead>
                {#each parts as part (part.id ?? '')}
                    <tbody aria-labelledby="part-{part.id ?? 'core'}">
                        <tr class="part">
                            <th scope="rowgroup" colspan="12" id="part-{part.id ?? 'core'}">
                                {#if part.id}<a href="#/subsystems/{part.id}">{part.name}</a>{:else}{part.name}{/if}
                                <span class="part-facts small">
                                    {#if part.owner && part.ownerId}· <a href="#/teams/{part.ownerId}">
                                            {part.owner}
                                        </a>{/if}
                                    · {t('detail.partComponents', { count: String(part.rollup.components) })}
                                    {#if part.rollup.components > 0}· {t('detail.partStrictest', {
                                            c: need(part.rollup.confidentiality),
                                            i: need(part.rollup.integrity),
                                            a: need(part.rollup.availability),
                                        })}{/if}
                                    {#if part.state === 'Retired'}· {t('state.Subsystem.Retired')}{/if}
                                </span>
                            </th>
                        </tr>
                        {#each part.rows as r (r.id)}
                            {@const p = r.protection}
                            <tr class:muted={r.state !== 'Active'}>
                                <th scope="row">{r.name}</th>
                                <td>{t(`enum.ComponentKind.${r.kind}`)}</td>
                                <td>{t(`state.Component.${r.state}`)}</td>
                                {#each [p.confidentiality, p.integrity, p.availability] as n, i (i)}
                                    <td class="need-{n.need}" class:lowered={lowered(n)}>{needText(n)}</td>
                                {/each}
                                <td>{p.servedSystems.join(', ')}</td>
                                <td>{p.reason ?? ''}</td>
                                <td>{objectiveText(r.recovery.rto)}</td>
                                <td>{objectiveText(r.recovery.rpo)}</td>
                                <td>{dataText(r.data)}</td>
                                <td>{r.frameworks.join(', ')}</td>
                            </tr>
                        {/each}
                    </tbody>
                {/each}
            </table>

            <h2 id="connections">{t('detail.connections')}</h2>
            {#if connections.graph.arrows.length > 0}
                <SystemContext
                    system={id}
                    graph={connections.graph}
                    label={t('detail.connectionsOf', { system: d.name })}
                    {t}
                />
            {/if}
            <div class="connections">
                {#each connections.components as c (c.id)}
                    <section aria-labelledby="conn-{c.id}">
                        <h3 id="conn-{c.id}"><a href="#/components/{c.id}">{c.name}</a></h3>
                        {#if c.incoming.length > 0 || c.outgoing.length > 0}
                            <p class="small to-map">
                                <a href={onMap(c.id, 'neededBy')} onclick={toMap(c.id, 'neededBy')}>
                                    {t('detail.neededBy', { name: c.name })}
                                </a>
                                <a href={onMap(c.id, 'needs')} onclick={toMap(c.id, 'needs')}>
                                    {t('detail.needs', { name: c.name })}
                                </a>
                            </p>
                        {/if}
                        {#if c.points.length > 0}
                            <p class="small">
                                {t('detail.offers')}:
                                {#each c.points as p, i (p.id)}{#if i > 0},
                                    {/if}<code>{p.name}</code>
                                    {p.offers}{/each}
                            </p>
                        {/if}
                        <ul class="conn-list">
                            {#each c.incoming as x (x.link)}
                                <li>
                                    ← <a href={href(x)}>{x.other.label}</a>
                                    {kindText(x.kind)}
                                    <code title={x.offers}>{x.point}</code>
                                </li>
                            {/each}
                            {#each c.outgoing as x (x.link)}
                                <li>
                                    → {kindText(x.kind)} <a href={href(x)}>{x.other.label}</a>
                                    <code title={x.offers}>{x.point}</code>
                                    <span class="muted small">{x.offers}</span>
                                </li>
                            {/each}
                            {#if c.incoming.length === 0 && c.outgoing.length === 0}
                                <li class="muted">{t('detail.noConnections')}</li>
                            {/if}
                        </ul>
                    </section>
                {/each}
            </div>

            <section aria-labelledby="sign-in">
                <h2 id="sign-in">{t('detail.signIns')}</h2>
                {#each signIn.signIns as w (w.id)}
                    <p>
                        <strong>{t(`enum.UserGroup.${w.users}`)}</strong>
                        <a href="#/identity-providers/{w.providerId}">{w.provider}</a>
                        · {t(`enum.SignInProtocol.${w.protocol}`)} · {t('col.sso')}
                        {t(w.sso ? 'value.yes' : 'value.no')} · {t('col.mfa')}
                        {t(`signInMfa.${w.mfa}`)}{w.provisioning
                            ? ` · ${t(`enum.Provisioning.${w.provisioning}`)}`
                            : ''}
                    </p>
                {:else}
                    <p class="muted">{t('detail.none')}</p>
                {/each}
            </section>

            <h2>{t('detail.vendors')}</h2>
            <dl class="cia">
                <dt>{t('detail.vendor')}</dt>
                <dd>{row?.vendor ? vendorNames.get(row.vendor) : t('detail.none')}</dd>
                <dt>{t('detail.supportBy')}</dt>
                <dd>
                    {row && row.supportBy.length > 0
                        ? row.supportBy.map((v) => vendorNames.get(v) ?? v).join(', ')
                        : t('detail.none')}
                </dd>
            </dl>

            <div class="neighbours">
                <section>
                    <h2>{t('detail.accounts')}</h2>
                    {#each accounts as a (a.id)}
                        <p class:muted={a.state !== 'Active'}>
                            <strong>{a.name}</strong>
                            {t(`enum.AccountKind.${a.kind}`)}{a.credential
                                ? `, ${t(`enum.Credential.${a.credential}`)}`
                                : ''}{a.rotationDue ? ` · ${t('col.rotationDue')} ${a.rotationDue}` : ''}
                        </p>
                    {:else}
                        <p class="muted">{t('detail.none')}</p>
                    {/each}
                </section>
                <section>
                    <h2>{t('detail.certificates')}</h2>
                    {#each certificates as c (c.id)}
                        <p class:muted={c.state !== 'Active'}>
                            <strong>{c.subject}</strong>
                            {t('col.expires')}
                            {c.expires} · {c.installedOn.join(', ')}
                        </p>
                    {:else}
                        <p class="muted">{t('detail.none')}</p>
                    {/each}
                </section>
            </div>
        {/snippet}
        {#snippet aside()}
            <section aria-labelledby="history">
                <h2 id="history">{t('detail.history')}</h2>
                <ChangeHistory {history} {label} enums={fieldEnums} showTarget title={t('detail.history')} />
            </section>
        {/snippet}
    </DetailLayout>
{/if}

<style>
    .with-edit {
        display: inline-block;
    }
    h2 {
        font-size: var(--t-text-lg);
        margin-block: var(--t-space-5) var(--t-space-2);
    }
    .cia {
        display: grid;
        grid-template-columns: max-content max-content;
        gap: var(--t-space-1) var(--t-space-4);
        margin: 0;
    }
    .cia dd {
        margin: 0;
    }
    .need-High {
        color: var(--t-color-warning);
    }
    .need-VeryHigh {
        color: var(--t-color-danger);
        font-weight: var(--t-weight-medium);
    }
    .backups {
        margin: 0;
        padding-inline-start: var(--t-space-4);
    }
    .components {
        border-collapse: collapse;
        inline-size: 100%;
    }
    .components th,
    .components td {
        text-align: start;
        vertical-align: top;
        padding: var(--t-space-2);
        border-block-end: 1px solid var(--t-color-border);
    }
    .components thead th {
        color: var(--t-color-fg-muted);
        font-weight: var(--t-weight-medium);
    }
    /* a subsystem's heading row (D-67): its name, then its team, count and strictest needs */
    .components .part th {
        padding-block-start: var(--t-space-4);
        font-weight: var(--t-weight-bold);
        background: var(--t-color-bg-subtle);
    }
    .part-facts {
        color: var(--t-color-fg-muted);
        font-weight: normal;
    }
    .muted {
        color: var(--t-color-fg-muted);
    }
    .small {
        font-size: var(--t-text-sm);
    }
    .neighbours {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: var(--t-space-5);
    }
    .connections {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(18rem, 1fr));
        gap: var(--t-space-2) var(--t-space-5);
    }
    .connections h3 {
        font-size: var(--t-text-md, 1rem);
        margin-block: var(--t-space-3) var(--t-space-1);
    }
    .connections p {
        margin-block: 0 var(--t-space-1);
    }
    .to-map {
        display: flex;
        flex-wrap: wrap;
        gap: var(--t-space-1) var(--t-space-3);
    }
    .conn-list {
        margin: 0;
        padding: 0;
        list-style: none;
    }
    .conn-list li {
        padding-block: 2px;
    }
    code {
        font-size: var(--t-text-sm);
    }
    .sep::before {
        content: '·';
        margin-inline: var(--t-space-2);
        color: var(--t-color-fg-muted);
    }
    .lowered {
        text-decoration: underline dotted;
    }
    /* personal data without a recorded retention (D-37): shown, not reported */
    .missing {
        color: var(--t-color-warning);
    }
    h3 {
        font-size: var(--t-text-md);
        margin-block: var(--t-space-3) var(--t-space-2);
    }
    .state-Retired {
        color: var(--t-color-fg-muted);
    }
    .state-Retiring {
        color: var(--t-color-warning);
    }
    .next {
        margin-block-end: var(--t-space-4);
    }
    .since {
        margin-inline-start: 0.35em;
    }
</style>
