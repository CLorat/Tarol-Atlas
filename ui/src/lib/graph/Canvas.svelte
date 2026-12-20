<!--
  @component
  The graph views' canvas (D-103), shared by every view; the view lays out its scene, the canvas draws it and lets one move
  around: pan (drag the background, arrow keys), zoom (wheel, pinch, the buttons, + and −), Fit (0), a minimap, a search
  that picks and centres a node, the legend's edge types shown or hidden, a picked item lighting up what it depends on and
  what depends on it (the rest greyed), groups collapsed, nodes nudged by hand (kept in this browser, Reset layout), and the
  details of the picked node or edge. A node is a link to its page: a click picks it, Enter or a double click opens it;
  arrow keys on a node move to the nearest node that way, Space picks it, Escape lets go.
-->
<script lang="ts">
    import { getMessages } from '@clorat/tarol-design';
    import { tick, untrack } from 'svelte';
    import {
        bounds,
        drawWindow,
        meets,
        nearest,
        pinPoint,
        reach,
        type Node,
        type Reach,
        type Rect,
        type Scene,
        type Side,
    } from './scene';
    import { pillLength, routeAll } from './route';
    import { obstaclesOf, spread, wiresOf } from './spread';
    import {
        belonging,
        dash,
        load as loadLines,
        save as saveLines,
        styleOf as routing,
        type LineSettings,
        type LineStyle,
    } from './lines';

    let {
        scene: given,
        label,
        storageKey,
        picked = $bindable(null),
        ontoggle,
    }: {
        scene: Scene;
        /** The canvas's accessible name. */
        label: string;
        /** Where nudged positions are kept in this browser (`atlas.graph.<view>`). */
        storageKey: string;
        /** The picked node's or edge's id. */
        picked?: string | null;
        /** A collapsible group's chevron was pressed. */
        ontoggle?: (group: string) => void;
    } = $props();

    const t = getMessages();
    let viewport: HTMLDivElement | undefined = $state();
    let edgeLayer: SVGSVGElement | undefined = $state();
    let tx = $state(0),
        ty = $state(0),
        k = $state(1),
        vw = $state(1),
        vh = $state(1);
    let how: Reach = $state('chain');
    let hidden: ReadonlySet<string> = $state(new Set());
    // how lines are coloured and dashed, as the person set it for this view (D-115)
    // svelte-ignore state_referenced_locally
    let lines: LineSettings = $state(loadLines(storageKey));
    function setLines(next: LineSettings): void {
        lines = next;
        saveLines(storageKey, next);
    }
    const styleOf = (type: string): LineStyle => lines.styles[type] ?? 'auto';
    let search = $state('');

    // nudged positions: per view, in this browser only (G-8); unreadable storage just means none
    function load(): Record<string, readonly [number, number]> {
        try {
            const raw = localStorage.getItem(storageKey);
            return raw ? (JSON.parse(raw) as Record<string, readonly [number, number]>) : {};
        } catch {
            return {};
        }
    }
    let moved: Record<string, readonly [number, number]> = $state(load());
    function save(): void {
        try {
            localStorage.setItem(storageKey, JSON.stringify(moved));
        } catch {
            // private window or storage blocked: the nudge lasts until the page is left
        }
    }
    function resetLayout(): void {
        moved = {};
        try {
            localStorage.removeItem(storageKey);
        } catch {
            // nothing kept
        }
    }

    const offset = (id: string): readonly [number, number] => moved[id] ?? [0, 0];
    // the view's layout with each gap widened by the room its bundles of edges need (D-114); nudges move nodes after that
    const scene = $derived(spread(given));
    const byId = $derived(new Map(scene.nodes.map((n) => [n.id, n])));
    const belongs = $derived(belonging(scene));
    const edgeColour = (e: Scene['edges'][number]): string =>
        lines.colourBy === 'belongs'
            ? (belongs.colours.get(belongs.of.get(e.id) ?? '') ?? colour(e.type))
            : colour(e.type);
    const shown = $derived(scene.edges.filter((e) => !hidden.has(e.type)));
    // every edge routed at once (D-111): along tracks in the gaps between the nodes and frames, like an underground map
    const routed = $derived.by(() => {
        const { wires, edges } = wiresOf({ ...scene, edges: shown }, offset);
        const paths = routeAll(wires, obstaclesOf(scene, offset), routing(lines.shape));
        return edges.flatMap((e) => {
            const p = paths.get(e.id);
            return p ? [{ e, p, box: p.box }] : [];
        });
    });
    // how many shown edges meet each pin: a pin with more is drawn as a pill they run into side by side (D-113)
    const degree = $derived.by(() => {
        const d: Record<string, number> = {};
        for (const { e } of routed) {
            for (const [node, pin] of [e.from, e.to]) d[`${node}|${pin}`] = (d[`${node}|${pin}`] ?? 0) + 1;
        }
        return d;
    });
    // where each edge meets a pill: a dot in its colour on its lane (D-114), relative to the world
    const dots = $derived.by(() => {
        const d: Record<string, { x: number; y: number; c: string }[]> = {};
        for (const { e, p } of routed) {
            for (const [key, at] of [
                [`${e.from[0]}|${e.from[1]}`, p.points[0]],
                [`${e.to[0]}|${e.to[1]}`, p.points.at(-1)],
            ] as const) {
                if (!at || (degree[key] ?? 1) < 2) continue;
                (d[key] ??= []).push({ x: at[0], y: at[1], c: edgeColour(e) });
            }
        }
        return d;
    });
    const pill = (node: string, pin: string, side: Side): string => {
        const n = degree[`${node}|${pin}`] ?? 1;
        if (n < 2) return '';
        const len = pillLength(n);
        return side === 'top' || side === 'bottom'
            ? `;width:${len}px;margin-left:${-len / 2}px;border-radius:5px`
            : `;height:${len}px;margin-top:${-len / 2}px;border-radius:5px`;
    };
    const lit = $derived(picked ? reach({ ...scene, edges: shown }, picked, how) : null);
    // a quiet edge is drawn only while lit
    const quietOk = $derived(routed.filter(({ e }) => !e.quiet || lit?.edges.has(e.id) === true));

    // Only what is on screen is drawn (D-110): the visible part of the world and a margin around it, snapped to a grid so
    // panning redraws only when it crosses a cell. Far out (below `DETAIL`), a node drops its pin labels and small lines.
    const DETAIL = 0.4;
    // a string, so a pan within the same grid cells gives an equal value and nothing downstream recomputes
    const windowKey = $derived(drawWindow(tx, ty, k, vw, vh).join(','));
    const view = $derived(windowKey.split(',').map(Number) as unknown as Rect);
    const onScreen = $derived(
        scene.nodes.filter((n) => {
            const [dx, dy] = offset(n.id);
            return n.id === picked || meets([n.x + dx, n.y + dy, n.x + dx + n.w, n.y + dy + n.h], view);
        }),
    );
    const visibleIds = $derived(new Set(onScreen.map((n) => n.id)));
    const drawn = $derived(
        quietOk.filter(({ e, box }) => visibleIds.has(e.from[0]) || visibleIds.has(e.to[0]) || meets(box, view)),
    );
    const groupsOnScreen = $derived(scene.groups.filter((g) => meets([g.x, g.y, g.x + g.w, g.y + g.h], view)));
    const detail = $derived(k >= DETAIL);
    const pickedItem = $derived(picked ? (byId.get(picked) ?? scene.edges.find((e) => e.id === picked) ?? null) : null);

    function measure(): void {
        if (!viewport) return;
        vw = viewport.clientWidth;
        vh = viewport.clientHeight;
    }
    /** Fit: the whole scene (the button, 0); `readable`: no smaller than names can be read, from the top left (on open). */
    export function fit(readable = false): void {
        measure();
        const [x0, y0, x1, y1] = bounds(scene),
            pad = 32;
        const whole = Math.min(vw / (x1 - x0 + 2 * pad), vh / (y1 - y0 + 2 * pad), 1.25);
        k = readable && whole < 0.72 ? 0.8 : whole;
        tx = (x1 - x0) * k + 2 * pad * k <= vw ? (vw - (x1 - x0) * k) / 2 - x0 * k : pad * k - x0 * k;
        ty = (y1 - y0) * k + 2 * pad * k <= vh ? (vh - (y1 - y0) * k) / 2 - y0 * k : pad * k - y0 * k;
    }
    function zoomAt(f: number, mx = vw / 2, my = vh / 2): void {
        const nk = Math.min(4, Math.max(0.05, k * f));
        tx = mx - (mx - tx) * (nk / k);
        ty = my - (my - ty) * (nk / k);
        k = nk;
    }
    function centre(n: Node): void {
        const [dx, dy] = offset(n.id);
        const cx = (n.x + dx + n.w / 2) * k + tx,
            cy = (n.y + dy + n.h / 2) * k + ty;
        if (cx < 40 || cx > vw - 40 || cy < 40 || cy > vh - 40) {
            tx += vw / 2 - cx;
            ty += vh / 2 - cy;
        }
    }

    $effect(() => {
        // a new scene fits; zooming, panning and nudging afterwards don't
        void bounds(scene);
        untrack(() => {
            fit(true);
        });
    });
    $effect(() => {
        if (!viewport) return;
        const r = new ResizeObserver(measure);
        r.observe(viewport);
        return () => {
            r.disconnect();
        };
    });

    // pointer: drag the background to pan, two fingers to pinch, drag a node to nudge it
    // the pointers down on the canvas (not state: only the handlers read them)
    let pointers: readonly (readonly [number, number, number])[] = [];
    const two = (): [readonly [number, number], readonly [number, number]] => [
        [pointers[0]?.[1] ?? 0, pointers[0]?.[2] ?? 0],
        [pointers[1]?.[1] ?? 0, pointers[1]?.[2] ?? 0],
    ];
    const track = (e: PointerEvent): void => {
        pointers = [...pointers.filter((q) => q[0] !== e.pointerId), [e.pointerId, e.clientX, e.clientY]];
    };
    let pan: readonly [number, number] | null = null;
    let panFrom: readonly [number, number] | null = null;
    let pinch: { d: number; k: number } | null = null;
    let nudge: { id: string; x: number; y: number; ox: number; oy: number; moved: boolean } | null = null;
    let swallowClick = false;
    function down(e: PointerEvent): void {
        track(e);
        const target = e.target as Element;
        const node = target.closest<HTMLElement>('[data-node]');
        if (pointers.length === 2) {
            const [p, q] = two();
            pinch = { d: Math.hypot(p[0] - q[0], p[1] - q[1]), k };
            pan = null;
            nudge = null;
        } else if (node?.dataset['node']) {
            const [ox, oy] = offset(node.dataset['node']);
            // captured only once it really moves: a capture now would take the click that picks the node
            nudge = { id: node.dataset['node'], x: e.clientX, y: e.clientY, ox, oy, moved: false };
            return;
        } else if (!target.closest('button, a, input, .details')) {
            // captured once it moves, like a nudge, so a click on an edge still reaches the edge
            pan = [e.clientX - tx, e.clientY - ty];
            panFrom = [e.clientX, e.clientY];
            return;
        } else return;
        viewport?.setPointerCapture(e.pointerId);
    }
    function move(e: PointerEvent): void {
        if (!pointers.some((q) => q[0] === e.pointerId)) return;
        track(e);
        if (pinch && pointers.length === 2 && viewport) {
            const [p, q] = two();
            const r = viewport.getBoundingClientRect();
            zoomAt(
                (pinch.k * Math.hypot(p[0] - q[0], p[1] - q[1])) / pinch.d / k,
                (p[0] + q[0]) / 2 - r.left,
                (p[1] + q[1]) / 2 - r.top,
            );
        } else if (nudge) {
            const dx = (e.clientX - nudge.x) / k,
                dy = (e.clientY - nudge.y) / k;
            if (!nudge.moved && Math.hypot(dx * k, dy * k) < 4) return;
            if (!nudge.moved) viewport?.setPointerCapture(e.pointerId);
            nudge.moved = true;
            moved = { ...moved, [nudge.id]: [Math.round(nudge.ox + dx), Math.round(nudge.oy + dy)] };
        } else if (pan) {
            if (panFrom) {
                if (Math.hypot(e.clientX - panFrom[0], e.clientY - panFrom[1]) < 3) return;
                viewport?.setPointerCapture(e.pointerId);
                panFrom = null;
            }
            tx = e.clientX - pan[0];
            ty = e.clientY - pan[1];
        }
    }
    function up(e: PointerEvent): void {
        pointers = pointers.filter((q) => q[0] !== e.pointerId);
        if (nudge?.moved) {
            save();
            swallowClick = true;
        }
        if (pointers.length < 2) pinch = null;
        pan = null;
        nudge = null;
    }
    function wheel(e: WheelEvent): void {
        if (!viewport) return;
        e.preventDefault();
        const r = viewport.getBoundingClientRect();
        zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
    }

    function keys(e: KeyboardEvent): void {
        if (e.target !== viewport) return;
        const step = 60;
        const actions: Readonly<Record<string, () => void>> = {
            ArrowLeft: () => (tx += step),
            ArrowRight: () => (tx -= step),
            ArrowUp: () => (ty += step),
            ArrowDown: () => (ty -= step),
            '+': () => {
                zoomAt(1.2);
            },
            '=': () => {
                zoomAt(1.2);
            },
            '-': () => {
                zoomAt(1 / 1.2);
            },
            '0': () => {
                fit();
            },
            Escape: () => (picked = null),
        };
        const action = actions[e.key];
        if (action) {
            e.preventDefault();
            action();
        }
    }
    const sides: Readonly<Record<string, Side>> = {
        ArrowLeft: 'left',
        ArrowRight: 'right',
        ArrowUp: 'top',
        ArrowDown: 'bottom',
    };
    function nodeKeys(e: KeyboardEvent, n: Node): void {
        const side = sides[e.key];
        if (side) {
            e.preventDefault();
            const placed = scene.nodes.map((m) => ({ ...m, x: m.x + offset(m.id)[0], y: m.y + offset(m.id)[1] }));
            const here = placed.find((m) => m.id === n.id);
            const next = here ? nearest(placed, here, side) : null;
            if (next) {
                centre(next);
                // drawn once it is on screen
                void tick().then(() =>
                    viewport?.querySelector<HTMLElement>(`[data-node="${CSS.escape(next.id)}"]`)?.focus(),
                );
            }
        } else if (e.key === ' ') {
            e.preventDefault();
            picked = n.id;
        } else if (e.key === 'Escape') {
            picked = null;
        }
    }
    function nodeClick(e: MouseEvent, n: Node): void {
        // Enter on the link (detail 0) opens its page; a click picks the node, a double click opens it
        if (e.detail === 0) return;
        e.preventDefault();
        if (swallowClick) {
            swallowClick = false;
            return;
        }
        if (e.detail >= 2 && n.href) {
            location.hash = n.href.replace(/^#/, '');
            return;
        }
        picked = picked === n.id ? null : n.id;
    }

    // an edge is picked by a click on its line (a wide invisible stroke) or on its label
    $effect(() => {
        const layer = edgeLayer;
        if (!layer) return;
        const click = (e: MouseEvent): void => {
            const id = (e.target as Element).closest('[data-edge]')?.getAttribute('data-edge');
            if (id) picked = picked === id ? null : id;
        };
        layer.addEventListener('click', click);
        return () => {
            layer.removeEventListener('click', click);
        };
    });

    function find(): void {
        const q = search.trim().toLowerCase();
        if (!q) return;
        const n =
            scene.nodes.find((m) => m.title.toLowerCase() === q) ??
            scene.nodes.find((m) => m.title.toLowerCase().includes(q));
        if (!n) return;
        picked = n.id;
        centre(n);
        void tick().then(() => viewport?.querySelector<HTMLElement>(`[data-node="${CSS.escape(n.id)}"]`)?.focus());
    }
    function toggleType(type: string): void {
        hidden = new Set(hidden.has(type) ? [...hidden].filter((x) => x !== type) : [...hidden, type]);
    }

    // the minimap: the whole scene in 200 × 120, the visible part framed; a click centres the canvas there
    const mm = $derived.by(() => {
        const [x0, y0, x1, y1] = bounds(scene);
        const s = Math.min(200 / (x1 - x0), 120 / (y1 - y0));
        return { s, x0, y0, w: (x1 - x0) * s, h: (y1 - y0) * s };
    });
    function jump(e: MouseEvent): void {
        const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
        const wx = (e.clientX - r.left - 4) / mm.s + mm.x0,
            wy = (e.clientY - r.top - 4) / mm.s + mm.y0;
        tx = vw / 2 - wx * k;
        ty = vh / 2 - wy * k;
    }
    const colour = (type: string): string =>
        type.startsWith('#') ? type : `var(--graph-${type}, var(--t-color-fg-muted))`;
</script>

<div class="graph">
    <div class="bar" role="toolbar" aria-label={t('graph.tools')}>
        <form
            class="find"
            onsubmit={(e) => {
                e.preventDefault();
                find();
            }}
        >
            <label>
                <span class="visually-hidden">{t('graph.find')}</span>
                <input
                    type="search"
                    list="{storageKey}-names"
                    placeholder={t('graph.find')}
                    bind:value={search}
                    onchange={find}
                />
            </label>
            <datalist id="{storageKey}-names">
                {#each scene.nodes as n (n.id)}<option value={n.title}></option>{/each}
            </datalist>
        </form>
        <span class="legend">
            {#each scene.legend as l (l.type + l.label)}
                <button
                    type="button"
                    class="chip"
                    aria-pressed={!hidden.has(l.type)}
                    onclick={() => {
                        toggleType(l.type);
                    }}
                >
                    <i
                        class:dashed={styleOf(l.type) === 'dashed' || (styleOf(l.type) === 'auto' && l.dashed === true)}
                        class:dotted={styleOf(l.type) === 'dotted'}
                        style="--c:{lines.colourBy === 'kind' ? colour(l.type) : 'var(--t-color-fg-muted)'}"
                    ></i>{l.label}
                </button>
            {/each}
        </span>
        <details class="lines">
            <summary>{t('graph.lines')}</summary>
            <div class="panel">
                <fieldset>
                    <legend>{t('graph.lines.shape')}</legend>
                    {#each ['metro', 'round', 'curve'] as const as sh (sh)}
                        <label>
                            <input
                                type="radio"
                                name="{storageKey}-shape"
                                checked={lines.shape === sh}
                                onchange={() => {
                                    setLines({ ...lines, shape: sh });
                                }}
                            />
                            {t(`graph.lines.shape.${sh}`)}
                        </label>
                    {/each}
                </fieldset>
                <fieldset>
                    <legend>{t('graph.lines.colourBy')}</legend>
                    {#each ['kind', 'belongs'] as const as by (by)}
                        <label>
                            <input
                                type="radio"
                                name="{storageKey}-colour"
                                checked={lines.colourBy === by}
                                onchange={() => {
                                    setLines({ ...lines, colourBy: by });
                                }}
                            />
                            {t(`graph.lines.by.${by}`)}
                        </label>
                    {/each}
                </fieldset>
                <fieldset>
                    <legend>{t('graph.lines.style')}</legend>
                    {#each scene.legend as l (l.type + l.label)}
                        <label class="kind">
                            <span>{l.label}</span>
                            <select
                                value={styleOf(l.type)}
                                onchange={(ev) => {
                                    setLines({
                                        ...lines,
                                        styles: { ...lines.styles, [l.type]: ev.currentTarget.value as LineStyle },
                                    });
                                }}
                            >
                                {#each ['auto', 'solid', 'dashed', 'dotted'] as const as st (st)}
                                    <option value={st}>{t(`graph.lines.${st}`)}</option>
                                {/each}
                            </select>
                        </label>
                    {/each}
                </fieldset>
            </div>
        </details>
        <span class="gap"></span>
        <button
            type="button"
            aria-pressed={how === 'chain'}
            onclick={() => (how = how === 'chain' ? 'neighbours' : 'chain')}
        >
            {t('graph.chain')}
        </button>
        <button
            type="button"
            aria-label={t('graph.zoomOut')}
            onclick={() => {
                zoomAt(1 / 1.2);
            }}
        >
            −
        </button>
        <button
            type="button"
            aria-label={t('graph.zoomIn')}
            onclick={() => {
                zoomAt(1.2);
            }}
        >
            +
        </button>
        <button
            type="button"
            onclick={() => {
                fit();
            }}
        >
            {t('graph.fit')}
        </button>
        <button type="button" onclick={resetLayout} disabled={Object.keys(moved).length === 0}>
            {t('graph.reset')}
        </button>
    </div>
    {#if lines.colourBy === 'belongs' && belongs.colours.size > 0}
        <p class="belongs">
            <span class="muted">{t('graph.lines.belongsTo')}</span>
            {#each [...belongs.colours] as [name, c] (name)}
                <span class="owner"><i style="--c:{c}"></i>{name}</span>
            {/each}
        </p>
    {/if}
    <!--
        The canvas is a pointer and keyboard surface (role application, WAI-ARIA's role for exactly that): it takes focus to
        pan and zoom with the keys. Svelte's a11y lint counts application as non-interactive, hence the two ignores.
    -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
    <div
        class="viewport"
        bind:this={viewport}
        role="application"
        aria-label={label}
        aria-describedby="{storageKey}-help"
        tabindex="0"
        data-zoom={k.toFixed(3)}
        onpointerdown={down}
        onpointermove={move}
        onpointerup={up}
        onpointercancel={up}
        onwheel={wheel}
        onkeydown={keys}
    >
        <p id="{storageKey}-help" class="visually-hidden">{t('graph.help')}</p>
        <div class="world" style="transform: translate({tx}px, {ty}px) scale({k})">
            {#each groupsOnScreen as g (g.id)}
                <div
                    class="group"
                    class:band={g.band}
                    style="left:{g.x}px;top:{g.y}px;width:{g.w}px;height:{g.h}px;--c:{colour(g.tone)}"
                >
                    {#if g.collapsible}
                        <button type="button" class="gt" aria-expanded={!g.collapsed} onclick={() => ontoggle?.(g.id)}>
                            <span aria-hidden="true">{g.collapsed ? '▸' : '▾'}</span>
                            {g.title}
                        </button>
                    {:else}
                        <span class="gt">{g.title}</span>
                    {/if}
                    {#if g.sub}<span class="gs">{g.sub}</span>{/if}
                </div>
            {/each}
            <svg class="edges" width="1" height="1" bind:this={edgeLayer} aria-hidden="true">
                <defs>
                    <marker
                        id="{storageKey}-arrow"
                        viewBox="0 0 10 10"
                        refX="16"
                        refY="5"
                        markerWidth="10"
                        markerHeight="10"
                        markerUnits="userSpaceOnUse"
                        orient="auto-start-reverse"
                    >
                        <path d="M0,1 L10,5 L0,9 z" fill="context-stroke" />
                    </marker>
                </defs>
                {#each drawn as { e, p } (e.id)}
                    {@const dim = lit !== null && !lit.edges.has(e.id)}
                    <g data-edge={e.id} class="edge" class:dim class:on={picked === e.id}>
                        <path d={p.d} class="hit" />
                        <!-- a band of the background under the line: where edges cross, the later one cuts a gap (D-113) -->
                        <path d={p.d} class="casing" />
                        <path
                            d={p.d}
                            class="line"
                            style="stroke:{edgeColour(e)}"
                            stroke-dasharray={dash(styleOf(e.type), e)}
                            stroke-linecap={styleOf(e.type) === 'dotted' ? 'round' : undefined}
                            marker-end="url(#{storageKey}-arrow)"
                        />
                    </g>
                {/each}
            </svg>
            {#each drawn as { e, p } (e.id)}
                {#if e.label}
                    <button
                        type="button"
                        tabindex="-1"
                        class="label"
                        class:dim={lit !== null && !lit.edges.has(e.id)}
                        class:on={picked === e.id}
                        style="left:{p.mid[0]}px;top:{p.mid[1]}px;--c:{edgeColour(e)}"
                        onclick={() => (picked = picked === e.id ? null : e.id)}
                    >
                        {e.label}
                    </button>
                {/if}
            {/each}
            {#each onScreen as n (n.id)}
                {@const [dx, dy] = offset(n.id)}
                <a
                    class="node {n.shape ?? 'card'}"
                    class:dim={lit !== null && !lit.nodes.has(n.id)}
                    class:on={picked === n.id}
                    href={n.href ?? '#/'}
                    data-node={n.id}
                    draggable="false"
                    style="left:{n.x + dx}px;top:{n.y + dy}px;width:{n.w}px;height:{n.h}px;--c:{colour(n.tone)}{n.padTop
                        ? `;padding-top:${n.padTop}px`
                        : ''}"
                    onclick={(e) => {
                        nodeClick(e, n);
                    }}
                    onkeydown={(e) => {
                        nodeKeys(e, n);
                    }}
                >
                    {#if detail}<span class="kind">{n.kind}</span>{/if}
                    <span class="title">{n.title}</span>
                    {#if detail && n.sub}<span class="sub">{n.sub}</span>{/if}
                    {#if detail}{#each n.lines ?? [] as l (l)}<span class="line" aria-hidden="true">
                                {l}
                            </span>{/each}{/if}
                    <!-- the pins from the node's outer corner, so a thicker border never moves them off their edge's end -->
                    <span class="pins" aria-hidden="true">
                        {#each n.pins as p (p.id)}
                            {@const [px, py] = pinPoint(n, p)}
                            <span
                                class="pin"
                                class:hollow={p.hollow}
                                aria-hidden="true"
                                class:pill={(degree[`${n.id}|${p.id}`] ?? 1) > 1}
                                style="left:{px - n.x}px;top:{py - n.y}px;--p:{colour(p.type)}{pill(
                                    n.id,
                                    p.id,
                                    p.side,
                                )}"
                            ></span>
                            {#each dots[`${n.id}|${p.id}`] ?? [] as d, i (i)}
                                <span
                                    class="dot"
                                    aria-hidden="true"
                                    style="left:{d.x - n.x - dx}px;top:{d.y - n.y - dy}px;--p:{d.c}"
                                ></span>
                            {/each}
                            {#if detail && p.label}<span
                                    class="pl {p.side}"
                                    aria-hidden="true"
                                    style="left:{px - n.x}px;top:{py - n.y}px"
                                >
                                    {p.label}
                                </span>{/if}
                        {/each}
                    </span>
                </a>
            {/each}
        </div>
        {#if pickedItem?.details}
            {@const d = pickedItem.details}
            <section class="details" aria-label={t('graph.details')}>
                <button type="button" class="close" aria-label={t('graph.close')} onclick={() => (picked = null)}>
                    ×
                </button>
                <span class="kind">{d.kind}</span>
                <h2>{d.title}</h2>
                <dl>
                    {#each d.rows as [dk, dv] (dk)}<dt>{dk}</dt>
                        <dd>{dv}</dd>{/each}
                </dl>
                <p class="links">
                    {#each d.links as l (l.href + l.label)}<a href={l.href}>{l.label}</a>{/each}
                </p>
            </section>
        {/if}
        <button
            type="button"
            class="minimap"
            aria-label={t('graph.minimap')}
            onclick={jump}
            style="width:{mm.w + 8}px;height:{mm.h + 8}px"
        >
            <svg width={mm.w + 8} height={mm.h + 8} aria-hidden="true">
                <g transform="translate(4,4)">
                    {#each scene.groups as g (g.id)}
                        <rect
                            x={(g.x - mm.x0) * mm.s}
                            y={(g.y - mm.y0) * mm.s}
                            width={g.w * mm.s}
                            height={g.h * mm.s}
                            class="mg"
                        />
                    {/each}
                    {#each scene.nodes as n (n.id)}
                        <rect
                            x={(n.x + offset(n.id)[0] - mm.x0) * mm.s}
                            y={(n.y + offset(n.id)[1] - mm.y0) * mm.s}
                            width={Math.max(2, n.w * mm.s)}
                            height={Math.max(2, n.h * mm.s)}
                            class="mn"
                        />
                    {/each}
                    <rect
                        x={(-tx / k - mm.x0) * mm.s}
                        y={(-ty / k - mm.y0) * mm.s}
                        width={(vw / k) * mm.s}
                        height={(vh / k) * mm.s}
                        class="mv"
                    />
                </g>
            </svg>
        </button>
    </div>
</div>

<style>
    .graph {
        display: flex;
        flex-direction: column;
        height: 100%;
        min-height: 420px;
        border: 1px solid var(--t-color-border);
        border-radius: 6px;
        overflow: hidden;
        background: var(--t-color-bg);
        /* the edge and pin colours by type; a view adds its own */
        --graph-flow: #1d4ed8;
        --graph-party: #7c3aed;
        --graph-vendor: #b45309;
        --graph-handover: #5b6577;
        --graph-core: #1d4ed8;
        --graph-management: #7c3aed;
        --graph-supporting: #5b6577;
        --graph-outside: #b45309;
        --graph-trunk: #1d4ed8;
        --graph-access: #15803d;
        --graph-routed: #0f766e;
        --graph-wan: #b45309;
        --graph-vpn: #7c3aed;
        --graph-firewall: #dc2626;
        --graph-switch: #1d4ed8;
        --graph-router: #0f766e;
        --graph-server: #475569;
        --graph-equipment: #64748b;
        --graph-storage: #0f766e;
        --graph-compute: #475569;
        --graph-member: #8b95a5;
        --graph-network: #1d4ed8;
        --graph-power: #dc2626;
        --graph-peer: #0f766e;
        --graph-covered: #15803d;
        --graph-norule: #dc2626;
        --graph-inside: #8b95a5;
        /* the data categories, in the order they are listed (dataflowgraph.ts) */
        --graph-cat0: #1d4ed8;
        --graph-cat1: #b45309;
        --graph-cat2: #7c3aed;
        --graph-cat3: #0f766e;
        --graph-cat4: #be185d;
        --graph-cat5: #4d7c0f;
        --graph-cat6: #0369a1;
        --graph-cat7: #a16207;
    }
    .bar {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 6px;
        padding: 6px 8px;
        border-bottom: 1px solid var(--t-color-border);
        font-size: var(--t-text-sm);
    }
    .bar button {
        font: inherit;
        border: 1px solid var(--t-color-border-strong, #7b8291);
        background: var(--t-color-bg);
        color: var(--t-color-fg);
        border-radius: 4px;
        padding: 2px 9px;
        cursor: pointer;
    }
    .bar button[aria-pressed='true'] {
        background: #eff6ff;
        border-color: var(--t-color-accent);
    }
    .bar button:disabled {
        color: var(--t-color-fg-muted);
        cursor: default;
    }
    .find input {
        font: inherit;
        border: 1px solid var(--t-color-border-strong, #7b8291);
        border-radius: 4px;
        padding: 2px 6px;
        width: 13rem;
    }
    .legend {
        display: flex;
        flex-wrap: wrap;
        gap: 4px;
    }
    .chip {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        border-radius: 12px !important;
    }
    .chip i {
        width: 16px;
        border-top: 2px solid var(--c);
    }
    .chip i.dashed {
        border-top-style: dashed;
    }
    .chip i.dotted {
        border-top-style: dotted;
        border-top-width: 3px;
    }
    .lines {
        position: relative;
    }
    .lines summary {
        cursor: pointer;
        border: 1px solid var(--t-color-border-strong, #7b8291);
        border-radius: 4px;
        padding: 2px 10px;
        list-style: none;
    }
    .lines summary::-webkit-details-marker {
        display: none;
    }
    .lines[open] summary {
        background: #eff6ff;
        border-color: var(--t-color-accent);
    }
    .lines .panel {
        position: absolute;
        z-index: 5;
        top: calc(100% + 4px);
        left: 0;
        min-width: 260px;
        background: var(--t-color-bg);
        border: 1px solid var(--t-color-border-strong, #7b8291);
        border-radius: 8px;
        box-shadow: 0 8px 24px rgb(15 23 42 / 0.16);
        padding: 8px 12px;
        font-size: 13px;
    }
    .lines fieldset {
        border: 0;
        margin: 0 0 8px;
        padding: 0;
        display: grid;
        gap: 4px;
    }
    .lines legend {
        font-weight: 600;
        padding: 0;
        margin-bottom: 2px;
    }
    .lines .kind {
        display: flex;
        justify-content: space-between;
        gap: 12px;
        align-items: center;
    }
    .belongs {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 14px;
        margin: 4px 0;
        font-size: 12px;
    }
    .belongs .owner {
        display: inline-flex;
        align-items: center;
        gap: 6px;
    }
    .belongs i {
        width: 16px;
        border-top: 3px solid var(--c);
    }
    .muted {
        color: var(--t-color-fg-muted);
    }
    .chip[aria-pressed='false'] {
        color: var(--t-color-fg-muted);
        text-decoration: line-through;
    }
    .gap {
        flex: 1;
    }
    .viewport {
        position: relative;
        flex: 1;
        overflow: hidden;
        touch-action: none;
        background: var(--t-color-bg-subtle);
        background-image: radial-gradient(var(--t-color-border) 1px, transparent 1px);
        background-size: 20px 20px;
        cursor: grab;
    }
    .viewport:focus-visible {
        outline: 2px solid var(--t-color-focus);
        outline-offset: -2px;
    }
    .world {
        position: absolute;
        left: 0;
        top: 0;
        transform-origin: 0 0;
        will-change: transform;
    }
    .group {
        position: absolute;
        box-sizing: border-box;
        border: 1px solid color-mix(in srgb, var(--c) 30%, white);
        background: color-mix(in srgb, var(--c) 5%, transparent);
        border-radius: 8px;
    }
    .group.band {
        border-radius: 0;
        border-left: 0;
        border-right: 0;
    }
    .gt {
        position: absolute;
        left: 10px;
        top: 6px;
        font: inherit;
        font-size: 12px;
        font-weight: 650;
        letter-spacing: 0.04em;
        text-transform: uppercase;
        color: color-mix(in srgb, var(--c) 75%, black);
        background: none;
        border: 0;
        padding: 0;
        cursor: pointer;
        text-align: left;
    }
    .gs {
        position: absolute;
        left: 10px;
        top: 24px;
        font-size: 11px;
        color: var(--t-color-fg-muted);
    }
    .edges {
        position: absolute;
        overflow: visible;
    }
    .edge .line {
        fill: none;
        stroke-width: 2.5;
        stroke-linejoin: round;
    }
    .edge .casing {
        fill: none;
        stroke: var(--t-color-bg-subtle);
        stroke-width: 6.5;
        stroke-linejoin: round;
    }
    .edge .hit {
        fill: none;
        stroke: transparent;
        stroke-width: 12;
        pointer-events: stroke;
        cursor: pointer;
    }
    .edge.on .line {
        stroke-width: 4;
    }
    .edge.on .casing {
        stroke-width: 8;
    }
    .edge.dim {
        opacity: 0.12;
    }
    .label {
        position: absolute;
        transform: translate(-50%, -50%);
        font: inherit;
        font-size: 11px;
        white-space: nowrap;
        background: var(--t-color-bg);
        border: 1px solid color-mix(in srgb, var(--c) 45%, white);
        border-radius: 4px;
        padding: 0 5px;
        color: var(--t-color-fg);
        cursor: pointer;
    }
    .label.on {
        border-color: var(--c);
        font-weight: 650;
    }
    .label.dim {
        opacity: 0.2;
    }
    .node {
        position: absolute;
        box-sizing: border-box;
        display: flex;
        flex-direction: column;
        padding: 5px 10px;
        background: var(--t-color-bg);
        /* one width of border on every node, so the pins sit where the edges end (D-110); the colour bar is a shadow */
        border: 1px solid #94a3b8;
        --bar: inset 0 4px 0 var(--c);
        padding-top: 8px;
        border-radius: 6px;
        color: var(--t-color-fg);
        text-decoration: none;
        font-size: 12px;
        text-align: left;
        align-items: flex-start;
        box-shadow:
            var(--bar),
            0 1px 2px rgb(15 23 42 / 0.08);
        cursor: pointer;
        user-select: none;
    }
    .node:focus-visible {
        outline: 2px solid var(--t-color-focus);
        outline-offset: 2px;
    }
    .node.on {
        box-shadow:
            var(--bar),
            0 0 0 3px color-mix(in srgb, var(--c) 35%, white);
    }
    .node.dim {
        opacity: 0.25;
    }
    .node.chip {
        --bar: inset 4px 0 0 var(--c);
        padding: 5px 10px 5px 13px;
    }
    .node.focus {
        --bar: inset 0 6px 0 var(--c);
        padding-top: 10px;
        box-shadow:
            var(--bar),
            0 0 0 4px color-mix(in srgb, var(--c) 18%, white),
            0 4px 14px rgb(15 23 42 / 0.12);
    }
    .pins {
        position: absolute;
        left: -1px;
        top: -1px;
        width: 0;
        height: 0;
    }
    .node .kind {
        font-size: 10px;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        color: var(--t-color-fg-muted);
    }
    .node .title {
        font-weight: 650;
        font-size: 13px;
        line-height: 1.2;
    }
    .node .sub,
    .node .line {
        font-size: 11px;
        color: var(--t-color-fg-muted);
    }
    .node > span:not(.pins) {
        flex-shrink: 0;
    }
    .node .sub,
    .node .title {
        max-width: 100%;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .pin {
        position: absolute;
        width: 10px;
        height: 10px;
        margin: -5px 0 0 -5px;
        box-sizing: border-box;
        border-radius: 50%;
        background: var(--p);
        border: 2px solid var(--t-color-bg);
        box-shadow: 0 0 0 1px var(--p);
    }
    .pin.hollow {
        background: var(--t-color-bg);
    }
    /* a pin several edges meet: an interchange, white with a dark rim, a dot in each edge's colour on its lane (D-114) */
    .pin.pill {
        background: var(--t-color-bg);
        border: 2px solid #334155;
        box-shadow: none;
    }
    .dot {
        position: absolute;
        width: 5px;
        height: 5px;
        margin: -2.5px 0 0 -2.5px;
        border-radius: 50%;
        background: var(--p);
    }
    .pl {
        position: absolute;
        transform: translateY(-50%);
        font-size: 11px;
        white-space: nowrap;
        color: var(--t-color-fg);
    }
    .pl.left {
        margin-left: 9px;
    }
    .pl.right {
        transform: translate(-100%, -50%);
        margin-left: -9px;
    }
    .pl.top {
        transform: translate(-50%, 0);
        margin-top: 7px;
        font-size: 10px;
    }
    .pl.bottom {
        transform: translate(-50%, -100%);
        margin-top: -7px;
        font-size: 10px;
    }
    .node.faceplate {
        background: #1e293b;
        border-color: #0f172a;
        --bar: inset 5px 0 0 var(--c);
        padding: 5px 10px 5px 14px;
        color: #f8fafc;
    }
    .node.faceplate .kind,
    .node.faceplate .sub,
    .node.faceplate .pl {
        color: #e2e8f0;
    }
    .node.faceplate .pin {
        border-color: #1e293b;
    }
    .details {
        position: absolute;
        right: 12px;
        top: 12px;
        width: 320px;
        max-height: calc(100% - 170px);
        overflow: auto;
        background: var(--t-color-bg);
        border: 1px solid var(--t-color-border-strong, #7b8291);
        border-radius: 8px;
        box-shadow: 0 8px 24px rgb(15 23 42 / 0.16);
        padding: 10px 12px;
        font-size: 12px;
        cursor: auto;
    }
    .details .kind {
        font-size: 10px;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        color: var(--t-color-fg-muted);
    }
    .details h2 {
        font-size: 14px;
        margin: 2px 24px 8px 0;
    }
    .details dl {
        display: grid;
        grid-template-columns: 90px 1fr;
        gap: 3px 8px;
        margin: 0;
    }
    .details dt {
        color: var(--t-color-fg-muted);
    }
    .details dd {
        margin: 0;
    }
    .details .links {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 12px;
        margin: 8px 0 0;
    }
    .details .links a {
        color: var(--t-color-accent);
    }
    .close {
        position: absolute;
        right: 6px;
        top: 4px;
        font-size: 16px;
        border: 0;
        background: none;
        cursor: pointer;
        color: var(--t-color-fg-muted);
    }
    .minimap {
        position: absolute;
        right: 12px;
        bottom: 12px;
        padding: 0;
        background: var(--t-color-bg);
        border: 1px solid var(--t-color-border-strong, #7b8291);
        border-radius: 6px;
        cursor: pointer;
    }
    .mg {
        fill: var(--t-color-bg-muted);
    }
    .mn {
        fill: #94a3b8;
    }
    .mv {
        fill: none;
        stroke: var(--t-color-accent);
        stroke-width: 1.5;
    }
    .visually-hidden {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
    }
    @media (prefers-reduced-motion: no-preference) {
        .node,
        .edge {
            transition: opacity 0.12s;
        }
    }
</style>
