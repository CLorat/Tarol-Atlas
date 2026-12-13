<!--
  @component
  "What is affected?" (ADR-006 E-1, D-46): what the items in the URL (`?impact=host:<id>`, or a list's rows shown with
  `show=impact`) take down or cut off, directly and down every chain of links. A sentence first, then every affected system
  with its C, I, A, RTO, RPO and owner, the most critical first, the chain on a small map, and a link and a text to share.
  Shown, never reported (D-22).
-->
<script lang="ts">
    import { getScreenContext, listRows } from '@clorat/tarol-components';
    import { Button, type Translate } from '@clorat/tarol-design';
    import { impactOf, startsOf, underFourHours, type AffectedSystem, type Start } from '../impact';
    import type { Snapshot } from '../landscape';
    import type { ListDefinition, Lists } from '../lists';
    import { emptyView, landscapeGraph } from '../map/landscape-graph';
    import SystemContext from '../map/SystemContext.svelte';
    import LinkButtons from '../items/LinkButtons.svelte';
    import { partsLabel } from '../subsystems';
    import TeamCard from '../TeamCard.svelte';
    import { readState } from '../url-state';

    interface Props {
        snapshot: Snapshot;
        t: Translate;
        lists: Lists;
    }
    const { snapshot, t, lists }: Props = $props();
    const ctx = getScreenContext();

    // the query changes without a reload (ImpactLink, Back): read it on every move
    let search = $state(location.search);
    $effect(() => {
        const read = (): void => {
            search = location.search;
        };
        addEventListener('hashchange', read);
        addEventListener('popstate', read);
        return () => {
            removeEventListener('hashchange', read);
            removeEventListener('popstate', read);
        };
    });

    // the starts: the items named, or the rows a list shows (its filters, search and tab, by ListScreen's own rule)
    const fromList = $derived.by((): { list: ListDefinition<unknown>; starts: Start[] } | undefined => {
        const p = new URLSearchParams(search);
        if (p.get('show') !== 'impact') return undefined;
        const list = Object.values(lists as unknown as Record<string, ListDefinition<unknown>>).find(
            (l) => l.key === p.get('list') && l.startsOf,
        );
        if (!list?.startsOf) return undefined;
        const tabs = ctx.app.screens.flatMap((s) => s.reads).find((r) => r.request === list.read)?.tabs ?? [];
        const kept = listRows(list.rows(snapshot), list.columns, list.filters, readState(search, list), tabs);
        return { list, starts: kept.flatMap((r) => list.startsOf?.(r) ?? []) };
    });
    const starts = $derived(fromList?.starts ?? startsOf(search));
    const impact = $derived(impactOf(snapshot, starts));
    const strict = $derived(impact.systems.filter((x) => underFourHours(x.rto)).length);

    // "Patching host app-fra1-01 affects 4 systems, 2 of them with an RTO under 4 h."
    const what = $derived.by(() => {
        if (fromList) return t('impact.what.list', { count: String(impact.starts.length), list: fromList.list.title });
        const [one, ...more] = impact.starts;
        if (!one) return '';
        if (more.length > 0) return t('impact.what.several', { count: String(impact.starts.length) });
        const key = `impact.what.${one.kind}`;
        const text = t(key, { name: one.name });
        return text === key ? t('impact.what.other', { name: one.name }) : text;
    });
    const summary = $derived.by(() => {
        const count = impact.systems.length;
        if (count === 0) return t('impact.summaryNone', { what });
        if (count === 1) return t(strict === 1 ? 'impact.summaryOneStrict' : 'impact.summaryOne', { what });
        const key = strict === 0 ? 'impact.summaryNoStrict' : 'impact.summary';
        return t(key, { what, count: String(count), strict: String(strict) });
    });

    // each affected system's runbook, dashboard … (D-47): what someone opens next
    const linksOf = $derived(new Map(snapshot.systems.map((x) => [x.id, x.documentation])));
    const graph = $derived(landscapeGraph(snapshot, { ...emptyView, focus: impact.components }));
    const need = (n: string): string => t(`enum.ProtectionNeed.${n}`);
    const objective = (o: string | null): string => (o ? t(`enum.RecoveryObjective.${o}`) : '');

    // share: the page's link, or the sentence and the table as text (tab-separated, for a ticket or a chat)
    let copied = $state<'link' | 'text' | null>(null);
    async function copy(kind: 'link' | 'text'): Promise<void> {
        const row = (x: AffectedSystem): string =>
            [
                partsLabel(x.name, x.subsystems),
                t(`impact.how.${x.how}`),
                objective(x.rto),
                need(x.availability),
                x.owner,
                x.through.join(', '),
            ].join('\t');
        const head = [
            t('col.system'),
            t('impact.col.how'),
            t('col.rto'),
            t('col.availability'),
            t('col.owner'),
            t('impact.col.through'),
        ].join('\t');
        const text =
            kind === 'link'
                ? location.href
                : [summary, '', head, ...impact.systems.map(row), '', location.href].join('\n');
        try {
            await navigator.clipboard.writeText(text);
            copied = kind;
        } catch {
            copied = null;
        }
    }
</script>

<h1>{t('impact.title')}</h1>
{#if impact.starts.length === 0}
    <p>{t('impact.empty')}</p>
{:else}
    <p class="summary" data-testid="impact-summary">{summary}</p>
    <p class="starts small">
        {t('impact.from')}:
        {#each impact.starts as x, i (`${x.kind}:${x.id}`)}{#if i > 0},
            {/if}{x.name}{/each}
    </p>
    <div class="share">
        <Button variant="secondary" onclick={() => void copy('link')}>{t('impact.copyLink')}</Button>
        <Button variant="secondary" onclick={() => void copy('text')}>{t('impact.copyText')}</Button>
        <span role="status">{copied ? t(`impact.copied.${copied}`) : ''}</span>
    </div>

    {#if impact.systems.length > 0}
        <table class="affected">
            <caption class="visually-hidden">{t('impact.systems')}</caption>
            <thead>
                <tr>
                    <th scope="col">{t('col.system')}</th>
                    <th scope="col">{t('impact.col.how')}</th>
                    <th scope="col">{t('col.rto')}</th>
                    <th scope="col">{t('col.rpo')}</th>
                    <th scope="col">{t('col.confidentiality')}</th>
                    <th scope="col">{t('col.integrity')}</th>
                    <th scope="col">{t('col.availability')}</th>
                    <th scope="col">{t('col.owner')}</th>
                    <th scope="col">{t('impact.col.through')}</th>
                    <th scope="col">{t('links.label')}</th>
                </tr>
            </thead>
            <tbody>
                {#each impact.systems as x (x.id)}
                    <tr>
                        <!-- the system, and the subsystems of it that are hit: "ERP / Finance, HR" (D-67) -->
                        <th scope="row">
                            <a href="#/systems/{x.id}">{x.name}</a>{#if x.subsystems.length > 0}<span class="parts">
                                    {` / ${x.subsystems.join(', ')}`}
                                </span>{/if}
                        </th>
                        <td class="how-{x.how}">{t(`impact.how.${x.how}`)}</td>
                        <td class:strict={underFourHours(x.rto)}>{objective(x.rto)}</td>
                        <td>{objective(x.rpo)}</td>
                        <td class="need-{x.confidentiality}">{need(x.confidentiality)}</td>
                        <td class="need-{x.integrity}">{need(x.integrity)}</td>
                        <td class="need-{x.availability}">{need(x.availability)}</td>
                        <td>
                            {#if x.ownerId}<TeamCard
                                    team={x.ownerId}
                                    {snapshot}
                                    {t}
                                    fallback={x.owner}
                                />{:else}{x.owner}{/if}
                        </td>
                        <td class="through">{x.through.join(', ')}</td>
                        <td><LinkButtons links={linksOf.get(x.id) ?? []} compact /></td>
                    </tr>
                {/each}
            </tbody>
        </table>

        <h2>{t('impact.chain')}</h2>
        {#if graph.systems.length > 0}
            <SystemContext system="" {graph} label={t('impact.chainOf', { what })} {t} />
        {/if}
    {/if}
{/if}

<style>
    .parts {
        font-weight: normal;
    }
    .summary {
        font-size: 1.15rem;
        font-weight: 600;
    }
    .small {
        font-size: 0.875rem;
        color: var(--t-color-text-muted);
    }
    .share {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--t-space-2);
        margin-block: var(--t-space-3);
    }
    .affected {
        border-collapse: collapse;
        inline-size: 100%;
    }
    .affected th,
    .affected td {
        text-align: start;
        padding: var(--t-space-1) var(--t-space-2);
        border-block-end: 1px solid var(--t-color-border);
        vertical-align: top;
    }
    .through {
        white-space: normal;
    }
    .strict,
    .how-down,
    .how-cut {
        font-weight: 600;
    }
    .need-High {
        color: var(--t-color-warning);
    }
    .need-VeryHigh {
        color: var(--t-color-danger);
        font-weight: var(--t-weight-medium);
    }
    .visually-hidden {
        position: absolute;
        inline-size: 1px;
        block-size: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
    }
</style>
