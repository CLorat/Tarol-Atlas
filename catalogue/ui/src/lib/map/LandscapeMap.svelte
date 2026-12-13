<!--
  @component
  The landscape map (ADR-005 §3 V1, step M4): every system a container with its active components, an arrow for the active
  links between them, laid out by ELK in a web worker (loaded with this page only). Colour by lifecycle, kind, C, I or A; a
  search fades what doesn't match; a selected box can be isolated with what is within n links (either way, what it needs or
  what needs it: V3, also from the URL `?isolate=…&follow=…&hops=…`), its system shown alone,
  hidden or collapsed; zoom, pan, fit and an SVG download; the arrows as a list. Opened from a list's "Show on map"
  (`?list=…&show=map`), it fades every system no row of that list stands on.
-->
<script lang="ts">
    import TeamCard from '../TeamCard.svelte';
    import { getScreenContext, listRows } from '@clorat/tarol-components';
    import { Button, Checkbox, Select, TextField, type Translate } from '@clorat/tarol-design';
    import { untrack } from 'svelte';
    import { environmentOrder, type Snapshot } from '../landscape';
    import type { ListDefinition, Lists } from '../lists';
    import { isolationOf, readState, shownList, withoutIsolation, withoutShow } from '../url-state';
    import { colourings, legend, type ColourBy } from './colour';
    import { systemLook } from './canvas';
    import { pinnedNotes } from '../notes';
    import type { CanvasApi } from './elk-layout';
    import { directions, emptyView, landscapeGraph, type Direction, type MapView } from './landscape-graph';
    import { LayoutRunner } from './layout-runner.svelte';
    import MapCanvas from './MapCanvas.svelte';
    import { downloadSvg } from './svg-export';
    import { partLabel } from '../subsystems';

    interface Props {
        snapshot: Snapshot;
        t: Translate;
        /** The lists, for a list's "Show on map". */
        lists: Lists;
    }
    const { snapshot, t, lists }: Props = $props();
    const ctx = getScreenContext();

    // a box isolated by the URL (V3, e.g. a system page's "What needs it"), read once
    const asked = isolationOf(location.search);
    let view = $state.raw<MapView>(asked ? { ...emptyView, isolate: asked } : emptyView);
    let colourBy = $state<ColourBy>('lifecycle');
    let search = $state<string | null>('');
    let selected = $state<string | undefined>(asked?.id);
    let hops = $state<'1' | '2' | '3' | 'all'>(
        asked ? (asked.hops === Infinity ? 'all' : (String(asked.hops) as '1' | '2' | '3')) : '1',
    );
    let follow = $state<Direction>(asked?.direction ?? 'both');
    const graph = $derived(landscapeGraph(snapshot, view));
    // the items with a pinned note (D-47) carry a pin
    const noted = $derived(new Set(pinnedNotes(snapshot).keys()));
    const look = $derived(systemLook(graph, colourBy, t, noted));

    // the layout, in a worker made on the first one; a newer layout replaces an older one
    const layout = new LayoutRunner();
    $effect(() => {
        void layout.run(graph);
    });
    $effect(() => () => {
        layout.stop();
    });

    // the list whose rows the map highlights (M2), read once from the URL; "Show all" forgets it
    const shownKey = shownList(location.search);
    let from = $state<ListDefinition<unknown> | undefined>(
        untrack(() =>
            Object.values(lists as unknown as Record<string, ListDefinition<unknown>>).find(
                (l) => l.key === shownKey && l.systemsOf,
            ),
        ),
    );
    const lit = $derived.by(() => {
        if (!from?.systemsOf) return undefined;
        const tabs = ctx.app.screens.flatMap((s) => s.reads).find((r) => r.request === from?.read)?.tabs ?? [];
        // the rows the list shows, by ListScreen's own rule
        const kept = listRows(from.rows(snapshot), from.columns, from.filters, readState(location.search, from), tabs);
        return new Set(kept.flatMap((r) => from?.systemsOf?.(r) ?? []));
    });
    function showAll(): void {
        from = undefined;
        history.replaceState(history.state, '', `${location.pathname}${withoutShow(location.search)}${location.hash}`);
    }

    // a box is faded when the search doesn't find it (its name, kind, or its system's name) or a list's rows don't stand on it
    const systemOf = $derived(
        new Map(
            graph.systems.flatMap((x) => [
                [x.id, x] as const,
                ...x.components.map((c) => [c.id, x] as const),
                ...(x.groups ?? []).map((g) => [g.id, x] as const),
            ]),
        ),
    );
    // a split system's subsystems and cores on the map (D-69), by their box's id
    const groups = $derived(new Map(graph.systems.flatMap((x) => (x.groups ?? []).map((g) => [g.id, g] as const))));
    const components = $derived(new Map(graph.systems.flatMap((x) => x.components.map((c) => [c.id, c] as const))));
    const needle = $derived((search ?? '').trim().toLocaleLowerCase());
    const found = (id: string): boolean => {
        if (needle === '') return true;
        const x = systemOf.get(id);
        const c = components.get(id);
        const g = groups.get(id);
        const texts = c
            ? [
                  c.name,
                  c.device ? t(`enum.DeviceType.${c.device.type}`) : t(`enum.ComponentKind.${c.kind ?? ''}`),
                  x?.name ?? '',
              ]
            : g
              ? [g.name, x?.name ?? '']
              : [x?.name ?? ''];
        if (!c && x) texts.push(...x.components.map((m) => m.name));
        return texts.some((s) => s.toLocaleLowerCase().includes(needle));
    };
    const dimmed = (id: string): boolean => {
        const x = systemOf.get(id);
        return (lit !== undefined && (!x || !lit.has(x.id))) || !found(id);
    };
    const matches = $derived(needle === '' ? undefined : [...components.keys()].filter(found).length);

    // what the selection is: a system, a subsystem (or a system's core) and its system, or a component and its system
    const chosen = $derived.by(() => {
        if (!selected) return undefined;
        const x = systemOf.get(selected);
        const c = components.get(selected);
        const g = groups.get(selected);
        return x ? { id: selected, system: x, component: c, group: g } : undefined;
    });
    // the chosen box's system's owner team, for its contact card (D-44)
    const chosenTeam = $derived(chosen ? snapshot.systems.find((x) => x.id === chosen.system.id)?.team : undefined);
    const without = (set: ReadonlySet<string>, id: string): Set<string> => new Set([...set].filter((v) => v !== id));
    const isolate = (id: string): void => {
        view = { ...view, isolate: { id, hops: hops === 'all' ? Infinity : Number(hops), direction: follow } };
    };
    const only = (system: string): void => {
        view = { ...view, isolate: undefined, only: new Set([system]), hidden: without(view.hidden, system) };
    };
    const hide = (system: string): void => {
        view = {
            ...view,
            isolate: undefined,
            hidden: new Set([...view.hidden, system]),
            only: without(view.only, system),
        };
        selected = undefined;
    };
    const collapse = (system: string): void => {
        view = {
            ...view,
            collapsed: view.collapsed.has(system)
                ? without(view.collapsed, system)
                : new Set([...view.collapsed, system]),
        };
        selected = system;
    };
    const shown = (system: string): boolean => (view.only.size > 0 ? view.only.has(system) : !view.hidden.has(system));
    const setShown = (system: string, on: boolean): void => {
        view = on
            ? {
                  ...view,
                  only: view.only.size > 0 ? new Set([...view.only, system]) : view.only,
                  hidden: without(view.hidden, system),
              }
            : {
                  ...view,
                  only: without(view.only, system),
                  hidden: view.only.size > 1 || view.only.size === 0 ? new Set([...view.hidden, system]) : view.hidden,
              };
    };
    const narrowed = $derived(
        view.isolate !== undefined || view.only.size > 0 || view.hidden.size > 0 || view.collapsed.size > 0,
    );
    const reset = (): void => {
        view = emptyView;
        selected = undefined;
        // the URL's isolation is gone too, so a reload shows everything
        history.replaceState(
            history.state,
            '',
            `${location.pathname}${withoutIsolation(location.search)}${location.hash}`,
        );
    };

    let canvas: CanvasApi | undefined = $state();
    const names = $derived(new Map([...systemOf.values()].map((x) => [x.id, x.name])));
    const boxName = (id: string): string => {
        const g = groups.get(id);
        return components.get(id)?.name ?? (g ? partLabel(names.get(g.system) ?? '', g.name) : names.get(id)) ?? id;
    };
    // the counts, what the search found and what is isolated, in one line
    const statusText = $derived(
        [
            t('map.counts', {
                systems: graph.systems.length,
                components: components.size,
                arrows: graph.arrows.length,
            }),
            ...(matches === undefined ? [] : [t('map.matches', { count: matches })]),
            ...(view.isolate
                ? [
                      t(`map.isolated.${view.isolate.direction ?? 'both'}`, {
                          name: boxName(view.isolate.id),
                          hops: view.isolate.hops === Infinity ? t('map.anyNumber') : view.isolate.hops,
                      }),
                  ]
                : []),
        ].join(' · '),
    );

    const sortedSystems = $derived([...snapshot.systems].sort((a, b) => a.name.localeCompare(b.name, 'en')));
</script>

<section aria-labelledby="map-title" class="map">
    <h1 id="map-title">{t('map.title')}</h1>
    <p class="hint">{t('map.hint')}</p>
    {#if from && lit}
        <p class="note" role="status">
            {t('map.highlighted', { list: from.title, count: lit.size, total: snapshot.systems.length })}
            <a href="#/{from.key}">{t('map.backToList')}</a>
            <Button variant="ghost" onclick={showAll}>{t('map.showAll')}</Button>
        </p>
    {/if}

    <div class="toolbar">
        <!-- only one environment's systems (D-34): "show me only production" -->
        <Select
            label={t('col.environment')}
            options={[
                { value: 'all', label: t('environment.all') },
                ...environmentOrder.map((e) => ({ value: e, label: t(`enum.EnvironmentKind.${e}`) })),
            ]}
            bind:value={
                () => view.environment ?? 'all',
                (v) => {
                    view = { ...view, environment: environmentOrder.find((e) => e === v) };
                }
            }
        />
        <Select
            label={t('map.colourBy')}
            options={colourings.map((c) => ({ value: c, label: t(`map.colour.${c}`) }))}
            bind:value={
                () => colourBy,
                (v) => {
                    colourBy = v;
                }
            }
        />
        <TextField label={t('map.search')} type="search" bind:value={search} />
        <div class="buttons">
            <Button
                variant="secondary"
                onclick={() => {
                    canvas?.zoom(0.8);
                }}
            >
                {t('map.zoomOut')}
            </Button>
            <Button
                variant="secondary"
                onclick={() => {
                    canvas?.zoom(1.25);
                }}
            >
                {t('map.zoomIn')}
            </Button>
            <Button
                variant="secondary"
                onclick={() => {
                    canvas?.fit();
                }}
            >
                {t('map.fit')}
            </Button>
            <Button
                variant="secondary"
                disabled={!layout.placed}
                onclick={() => {
                    const svg = canvas?.svg();
                    if (svg && layout.placed) downloadSvg(svg, layout.placed, 'landscape-map');
                }}
            >
                {t('map.download')}
            </Button>
            {#if narrowed}<Button variant="ghost" onclick={reset}>{t('map.reset')}</Button>{/if}
        </div>
    </div>

    <p class="status" aria-live="polite" data-layout-ms={layout.ms === undefined ? undefined : Math.round(layout.ms)}>
        {#if layout.failed}
            <span role="alert">{t('map.failed')}</span>
        {:else if layout.laying && !layout.placed}
            {t('map.laying')}
        {:else}
            {statusText}
        {/if}
    </p>

    {#if chosen}
        <div class="selection" role="group" aria-label={t('map.selection')}>
            <strong>
                {chosen.component
                    ? chosen.component.name
                    : chosen.group
                      ? partLabel(chosen.system.name, chosen.group.name)
                      : chosen.system.name}
            </strong>
            <a
                href={chosen.component
                    ? `#/components/${chosen.component.id}`
                    : chosen.group?.subsystem
                      ? `#/subsystems/${chosen.group.subsystem}`
                      : `#/systems/${chosen.system.id}`}
            >
                {t('map.open')}
            </a>
            {#if chosenTeam}<span class="owner">
                    {t('col.team')}: <TeamCard team={chosenTeam} {snapshot} {t} />
                </span>{/if}
            <Select
                label={t('map.hops')}
                options={[
                    { value: '1', label: '1' },
                    { value: '2', label: '2' },
                    { value: '3', label: '3' },
                    { value: 'all', label: t('map.allHops') },
                ]}
                bind:value={
                    () => hops,
                    (v) => {
                        hops = v;
                    }
                }
            />
            <Select
                label={t('map.follow')}
                options={directions.map((d) => ({ value: d, label: t(`map.follow.${d}`) }))}
                bind:value={
                    () => follow,
                    (v) => {
                        follow = v;
                    }
                }
            />
            <Button
                variant="secondary"
                onclick={() => {
                    isolate(chosen.id);
                }}
            >
                {t('map.isolate')}
            </Button>
            <Button
                variant="secondary"
                onclick={() => {
                    only(chosen.system.id);
                }}
            >
                {t('map.only')}
            </Button>
            <Button
                variant="secondary"
                onclick={() => {
                    hide(chosen.system.id);
                }}
            >
                {t('map.hide')}
            </Button>
            <!-- a subsystem collapses on its own, inside its system (D-69) -->
            {#if chosen.group}<Button
                    variant="secondary"
                    onclick={() => {
                        if (chosen.group) collapse(chosen.group.id);
                    }}
                >
                    {view.collapsed.has(chosen.group.id) ? t('map.expandPart') : t('map.collapsePart')}
                </Button>{/if}
            <Button
                variant="secondary"
                onclick={() => {
                    collapse(chosen.system.id);
                }}
            >
                {view.collapsed.has(chosen.system.id) ? t('map.expand') : t('map.collapse')}
            </Button>
        </div>
    {/if}

    <figure aria-label={t('map.title')}>
        {#if layout.placed}
            <MapCanvas
                bind:this={canvas}
                {graph}
                placed={layout.placed}
                {look}
                {selected}
                {dimmed}
                caption={t('map.title')}
                keys="map-keys"
                onselect={(id: string | undefined) => {
                    selected = id;
                }}
            />
        {:else}
            <div class="placeholder" aria-busy={layout.laying}></div>
        {/if}
        <p id="map-keys" class="keys">{t('map.keys')}</p>
    </figure>

    <ul class="legend" aria-label={t('map.legend')}>
        {#each legend(colourBy) as e (e.text)}
            <li><span class="swatch" style:background={e.colour} aria-hidden="true"></span>{t(e.text)}</li>
        {/each}
    </ul>

    <details>
        <summary>{t('map.systems')}</summary>
        <ul class="systems">
            {#each sortedSystems as x (x.id)}
                <li>
                    <Checkbox
                        label={x.name}
                        bind:checked={
                            () => shown(x.id),
                            (on) => {
                                setShown(x.id, on);
                            }
                        }
                    />
                </li>
            {/each}
        </ul>
    </details>
    <details>
        <summary>{t('map.arrows')}</summary>
        <ul>
            {#each graph.arrows as a (a.id)}
                <li>
                    {boxName(a.source)} → {boxName(a.target)}: {a.links
                        .map((l) => `${l.source} → ${l.target} (${t(`enum.LinkKind.${l.kind}`)})`)
                        .join(', ')}
                </li>
            {/each}
        </ul>
    </details>
</section>

<style>
    .map {
        display: grid;
        gap: var(--t-space-3);
    }
    h1 {
        margin: 0;
        font-size: var(--t-text-xl);
    }
    .hint,
    .status,
    .keys {
        margin: 0;
        color: var(--t-color-fg-muted);
    }
    .keys {
        font-size: var(--t-text-sm);
    }
    .note,
    .selection,
    .toolbar,
    .buttons {
        display: flex;
        flex-wrap: wrap;
        align-items: end;
        gap: var(--t-space-3);
        margin: 0;
    }
    .selection {
        align-items: center;
        padding: var(--t-space-2) var(--t-space-3);
        border: 1px solid var(--t-color-border);
        border-radius: var(--t-radius-md, 6px);
        background: var(--t-color-bg-subtle);
    }
    figure {
        margin: 0;
        display: grid;
        gap: var(--t-space-2);
    }
    .placeholder {
        block-size: max(28rem, calc(100vh - 17rem));
        background: var(--atlas-canvas);
        border: 1px solid var(--t-color-border);
    }
    .legend {
        display: flex;
        flex-wrap: wrap;
        gap: var(--t-space-4);
        margin: 0;
        padding: 0;
        list-style: none;
        font-size: var(--t-text-sm);
    }
    .swatch {
        display: inline-block;
        inline-size: 0.75rem;
        block-size: 0.75rem;
        margin-inline-end: var(--t-space-2);
        border-radius: 2px;
        vertical-align: middle;
    }
    .systems {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr));
        gap: var(--t-space-2);
        padding: 0;
        list-style: none;
    }
</style>
