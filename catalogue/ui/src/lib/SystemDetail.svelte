<!--
  @component
  One system: its facts and protection needs (from the generated SystemDetails read), its components with the needs they
  inherit, the systems it needs and that need it, its vendors, accounts and certificates, its findings and its history (the
  system's, its components' and their links'). Everything but the facts comes from the snapshot the lists use.
-->
<script lang="ts">
    import type { TarolClient } from '@clorat/tarol-client';
    import { DetailLayout } from '@clorat/tarol-components';
    import type { Translate } from '@clorat/tarol-design';
    import { query } from '@clorat/tarol-svelte';
    import { appEn } from './messages';
    import { requests, type SoftwareSystemId, type SystemDetails } from './api';
    import type { Finding } from './findings';
    import { systemMap, type MapEdge } from './graph';
    import { changes, readHistory, valueText, type Change } from './history';
    import { componentRows, needRank, type Need, type Snapshot } from './landscape';
    import { accountRows, certificateRows } from './parties';

    interface Props {
        id: string;
        snapshot: Snapshot;
        findings: readonly Finding[];
        client: TarolClient;
        t: Translate;
    }
    const { id, snapshot, findings, client, t }: Props = $props();

    const details = query<SystemDetails>(() => requests.systemDetails({ softwareSystem: id as SoftwareSystemId }));

    const rows = $derived(componentRows(snapshot).filter((r) => r.systemId === id));
    const today = new Date().toISOString().slice(0, 10);
    const vendorNames = $derived(new Map(snapshot.vendors.map((v) => [v.id, v.name])));
    const row = $derived(snapshot.systems.find((x) => x.id === id));
    const accounts = $derived(accountRows(snapshot).filter((a) => a.systemId === id));
    const certificates = $derived(
        certificateRows(snapshot, today).filter((c) => row !== undefined && c.systems.includes(row.name)),
    );
    const map = $derived(systemMap(snapshot));
    const names = $derived(new Map(snapshot.systems.map((x) => [x.id, x.name])));
    const needs = $derived(map.edges.filter((e) => e.source === id));
    const neededBy = $derived(map.edges.filter((e) => e.target === id));
    const own = $derived(findings.filter((f) => f.system === id));

    // ids in the history by their names: systems, components (System/name), frameworks, accounts, certificates, vendors
    const labels = $derived(
        new Map<string, string>([
            ...snapshot.systems.map((x): [string, string] => [x.id, x.name]),
            ...snapshot.components.map((c): [string, string] => [c.id, `${names.get(c.system) ?? c.system}/${c.name}`]),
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
                `${labels.get(l.source) ?? l.source} → ${labels.get(l.target) ?? l.target} (${t(`enum.LinkKind.${l.kind}`)})`,
            ]),
        ),
    );

    let history = $state.raw<{ changes: Change[]; more: boolean } | null>(null);
    let historyFailure = $state<string | null>(null);
    $effect(() => {
        const mine = new Set(snapshot.components.filter((c) => c.system === id).map((c) => c.id));
        const links = snapshot.links.filter((l) => mine.has(l.source) || mine.has(l.target)).map((l) => l.id);
        let current = true;
        readHistory(client, [id, ...mine, ...links])
            .then((h) => {
                if (current) history = { changes: changes(h.rows), more: h.more };
            })
            .catch((e: unknown) => {
                if (current) historyFailure = e instanceof Error ? e.message : 'error.generic';
            });
        return () => {
            current = false;
        };
    });

    const need = (n: string): string => t(`enum.ProtectionNeed.${n}`);
    // inherited: the need alone (the systems it serves are their own column); own: marked, with what it would inherit
    const needText = (n: Need): string => {
        if (!n.local) return need(n.need);
        if (n.need === n.inherited) return t('need.local', { need: need(n.need) });
        return t('need.ownShort', { need: need(n.need), inherited: need(n.inherited) });
    };
    const lowered = (n: Need): boolean => n.local && needRank[n.need] < needRank[n.inherited];
    const edgeText = (e: MapEdge): string =>
        e.links.map((l) => `${l.source} → ${l.target} (${t(`enum.LinkKind.${l.kind}`)})`).join(', ');
    // a field the app has no text for keeps its JSON name (an event member added to the model later)
    const fieldName = (field: string): string =>
        `history.field.${field}` in appEn ? t(`history.field.${field}`) : field;
    const time = (at: string): string => at.slice(0, 16).replace('T', ' ');
</script>

<p><a href="#/systems">{t('detail.back')}</a></p>
{#if details.violation?.kind === 'error' && details.violation.code === 'SoftwareSystem.NotFound'}
    <p role="alert">{t('detail.notFound')}</p>
{:else}
    <DetailLayout query={details} title={(d: SystemDetails) => d.name}>
        {#snippet meta(d: SystemDetails)}
            <span class="state state-{d.state}">{t(`state.SoftwareSystem.${d.state}`)}</span>
            {#if d.owner}<span class="sep">{t('detail.owner')}: {d.owner}</span>{/if}
        {/snippet}
        {#snippet children(d: SystemDetails)}
            {#if d.description}<p>{d.description}</p>{/if}

            <h2>{t('detail.protection')}</h2>
            <dl class="cia">
                <dt>{t('col.confidentiality')}</dt>
                <dd class="need-{d.confidentiality}">{need(d.confidentiality)}</dd>
                <dt>{t('col.integrity')}</dt>
                <dd class="need-{d.integrity}">{need(d.integrity)}</dd>
                <dt>{t('col.availability')}</dt>
                <dd class="need-{d.availability}">{need(d.availability)}</dd>
            </dl>

            <h2>{t('detail.components')}</h2>
            <table class="components">
                <thead>
                    <tr>
                        <th scope="col">{t('col.name')}</th>
                        <th scope="col">{t('col.kind')}</th>
                        <th scope="col">{t('col.state')}</th>
                        <th scope="col">{t('col.confidentiality')}</th>
                        <th scope="col">{t('col.integrity')}</th>
                        <th scope="col">{t('col.availability')}</th>
                        <th scope="col">{t('detail.served')}</th>
                        <th scope="col">{t('detail.assessment')}</th>
                        <th scope="col">{t('col.frameworks')}</th>
                    </tr>
                </thead>
                <tbody>
                    {#each rows as r (r.id)}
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
                            <td>{r.frameworks.join(', ')}</td>
                        </tr>
                    {/each}
                </tbody>
            </table>

            <div class="neighbours">
                <section>
                    <h2>{t('detail.needs')}</h2>
                    {#each needs as e (e.target)}
                        <p><a href="#/systems/{e.target}">{names.get(e.target)}</a>: {edgeText(e)}</p>
                    {:else}
                        <p class="muted">{t('detail.noNeighbours')}</p>
                    {/each}
                </section>
                <section>
                    <h2>{t('detail.neededBy')}</h2>
                    {#each neededBy as e (e.source)}
                        <p><a href="#/systems/{e.source}">{names.get(e.source)}</a>: {edgeText(e)}</p>
                    {:else}
                        <p class="muted">{t('detail.noNeighbours')}</p>
                    {/each}
                </section>
            </div>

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

            {#if d.documentation.length > 0}
                <h2>{t('detail.documentation')}</h2>
                <ul>
                    {#each d.documentation as doc (doc.url)}
                        <li><a href={doc.url} rel="noopener noreferrer" target="_blank">{doc.title}</a></li>
                    {/each}
                </ul>
            {/if}
        {/snippet}
        {#snippet aside()}
            <section aria-labelledby="findings">
                <h2 id="findings">{t('detail.findings')}</h2>
                {#each own as f, i (i)}
                    <p class="finding finding-{f.severity}">
                        <strong>{t(`severity.${f.severity}`)}</strong>
                        {t(`findings.${f.code}`, f.values)}
                        <code>{f.code}</code>
                    </p>
                {:else}
                    <p class="muted">{t('detail.noFindings')}</p>
                {/each}
            </section>
            <section aria-labelledby="history">
                <h2 id="history">{t('detail.history')}</h2>
                {#if historyFailure}
                    <p role="alert">{t(historyFailure)}</p>
                {:else if history}
                    <ol class="history">
                        {#each history.changes as c (`${c.at}${c.target}${c.event}`)}
                            <li>
                                <div class="when">{time(c.at)} · {c.actor}</div>
                                <div>
                                    <strong>{labels.get(c.target) ?? linkLabels.get(c.target) ?? c.streamType}</strong>
                                    {c.created ? t('history.created') : c.event.replaceAll('_', ' ')}
                                </div>
                                {#if !c.created}
                                    <ul>
                                        {#each c.fields as f (f.field)}
                                            <li>
                                                {t('history.change', {
                                                    field: fieldName(f.field),
                                                    before: valueText(f.before, (v) => labels.get(v)),
                                                    after: valueText(f.after, (v) => labels.get(v)),
                                                })}
                                            </li>
                                        {/each}
                                    </ul>
                                {/if}
                            </li>
                        {:else}
                            <li class="muted">{t('detail.historyNone')}</li>
                        {/each}
                    </ol>
                    {#if history.more}<p class="muted small">{t('detail.historyMore')}</p>{/if}
                {:else}
                    <p aria-busy="true">{t('app.loading')}</p>
                {/if}
            </section>
        {/snippet}
    </DetailLayout>
{/if}

<style>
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
    .finding {
        border-inline-start: 3px solid var(--t-color-border-strong);
        padding-inline-start: var(--t-space-2);
    }
    .finding-error {
        border-color: var(--t-color-danger);
    }
    .finding-warning {
        border-color: var(--t-color-warning);
    }
    .finding code {
        color: var(--t-color-fg-muted);
        font-size: var(--t-text-sm);
    }
    .history {
        list-style: none;
        padding: 0;
        display: grid;
        gap: var(--t-space-3);
    }
    .history ul {
        margin: var(--t-space-1) 0 0;
        padding-inline-start: var(--t-space-4);
    }
    .when {
        color: var(--t-color-fg-muted);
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
    .state-Retired {
        color: var(--t-color-fg-muted);
    }
    .state-Retiring {
        color: var(--t-color-warning);
    }
</style>
