<!--
  @component
  The landscape map's picture: the laid-out systems (containers) and components as SVG, the arrows routed by ELK, with pan
  (drag, shift+wheel, arrow keys), zoom (wheel, + and -, the buttons) and fit (0). A box is a button that selects it;
  `dimmed` boxes are faded (search, a list's rows). A component's ports (the system context) are circles on its left edge
  with the interface's name, an arrow ending at the one it reaches. The interaction follows Atlas's Canvas.svelte (ui/src/lib/view).
-->
<script lang="ts">
    import type { Translate } from '@clorat/tarol-design';
    import { componentColour, systemColour, type ColourBy } from './colour';
    import { COLLAPSED_H, portId, SYSTEM_HEADER, type Placed } from './elk-layout';
    import type { LandscapeGraph } from './landscape-graph';

    interface Props {
        graph: LandscapeGraph;
        placed: Placed;
        colourBy: ColourBy;
        /** The selected box's id. */
        selected: string | undefined;
        /** Faded boxes (not matching the search, not a list's row). */
        dimmed: (id: string) => boolean;
        onselect: (id: string | undefined) => void;
        t: Translate;
        /** The picture's name. */
        caption: string;
        /** The id of the text that names its keys. */
        keys: string;
    }
    const { graph, placed, colourBy, selected, dimmed, onselect, t, caption, keys }: Props = $props();
    const uid = $props.id();

    let wrap: HTMLDivElement | undefined = $state();
    let svgEl: SVGSVGElement | undefined = $state();
    let view = $state({ x: 0, y: 0, k: 1 });
    let drag: { x: number; y: number; vx: number; vy: number; moved: boolean } | null = null;
    const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

    export function fit(): void {
        if (!wrap) return;
        const w = wrap.clientWidth;
        const h = wrap.clientHeight;
        const k = clamp(Math.min(w / (placed.width || 1), h / (placed.height || 1)) * 0.96, 0.1, 1.5);
        view = { k, x: (w - placed.width * k) / 2, y: (h - placed.height * k) / 2 };
    }
    export function zoom(f: number, cx?: number, cy?: number): void {
        if (!wrap) return;
        const mx = cx ?? wrap.clientWidth / 2;
        const my = cy ?? wrap.clientHeight / 2;
        const k = clamp(view.k * f, 0.1, 3);
        view = { k, x: mx - ((mx - view.x) * k) / view.k, y: my - ((my - view.y) * k) / view.k };
    }
    /** The zoom factor, for the indicator. */
    export function scale(): number {
        return view.k;
    }
    export function svg(): SVGSVGElement | undefined {
        return svgEl;
    }

    // a new layout fits the picture
    $effect(() => {
        if (placed.width >= 0) fit();
    });

    $effect(() => {
        const el = wrap;
        if (!el) return;
        const wheel = (e: WheelEvent): void => {
            e.preventDefault();
            const r = el.getBoundingClientRect();
            if (!e.ctrlKey && (e.shiftKey || Math.abs(e.deltaX) > 0)) {
                view = {
                    ...view,
                    x: view.x - (e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX),
                    y: view.y - (e.shiftKey ? 0 : e.deltaY),
                };
            } else {
                const unit = e.deltaMode === 1 ? 16 : 1;
                zoom(Math.exp(-e.deltaY * unit * (e.ctrlKey ? 0.01 : 0.0015)), e.clientX - r.left, e.clientY - r.top);
            }
        };
        el.addEventListener('wheel', wheel, { passive: false });
        return () => {
            el.removeEventListener('wheel', wheel);
        };
    });

    function down(e: PointerEvent): void {
        if (e.button !== 0) return;
        drag = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, moved: false };
    }
    function move(e: PointerEvent): void {
        const d = drag;
        if (!d) return;
        const dx = e.clientX - d.x;
        const dy = e.clientY - d.y;
        if (!d.moved && Math.abs(dx) + Math.abs(dy) > 3) {
            d.moved = true;
            // captured only once a drag starts, so a click still reaches a box
            (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        }
        if (d.moved) view = { ...view, x: d.vx + dx, y: d.vy + dy };
    }
    function up(): void {
        // after the click a drag would otherwise make
        setTimeout(() => {
            drag = null;
        }, 0);
    }
    function key(e: KeyboardEvent): void {
        const step = 60;
        const act: Record<string, () => void> = {
            '+': () => {
                zoom(1.25);
            },
            '=': () => {
                zoom(1.25);
            },
            '-': () => {
                zoom(0.8);
            },
            '0': fit,
            ArrowLeft: () => {
                view = { ...view, x: view.x + step };
            },
            ArrowRight: () => {
                view = { ...view, x: view.x - step };
            },
            ArrowUp: () => {
                view = { ...view, y: view.y + step };
            },
            ArrowDown: () => {
                view = { ...view, y: view.y - step };
            },
            Escape: () => {
                onselect(undefined);
            },
        };
        const a = e.target === wrap ? act[e.key] : e.key === 'Escape' ? act['Escape'] : undefined;
        if (a) {
            e.preventDefault();
            a();
        }
    }
    const choose = (id: string) => (e: MouseEvent) => {
        e.stopPropagation();
        if (drag?.moved) return;
        onselect(selected === id ? undefined : id);
    };
    const press = (id: string) => (e: KeyboardEvent) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        e.stopPropagation();
        onselect(selected === id ? undefined : id);
    };
    const clear = (): void => {
        if (!drag?.moved) onselect(undefined);
    };

    const fit1 = (s: string, chars: number): string => (s.length > chars ? `${s.slice(0, chars - 1)}…` : s);
</script>

<!-- the picture takes keys (pan, zoom, fit) when focused, so it is an application (ARIA's interactive role for a widget with
     its own keys, which Svelte's checks don't count as interactive); its boxes are buttons -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<div
    class="canvas"
    bind:this={wrap}
    tabindex="0"
    role="application"
    aria-label={caption}
    aria-describedby={keys}
    onpointerdown={down}
    onpointermove={move}
    onpointerup={up}
    onkeydown={key}
    onclick={clear}
>
    <svg bind:this={svgEl} width="100%" height="100%" aria-label={caption} role="group">
        <defs>
            <marker
                id="{uid}-arrow"
                viewBox="0 0 10 10"
                refX="9"
                refY="5"
                markerWidth="7"
                markerHeight="7"
                orient="auto-start-reverse"
            >
                <path d="M0,0 L10,5 L0,10 z" class="arrow-head" />
            </marker>
        </defs>
        <g transform="translate({view.x},{view.y}) scale({view.k})">
            {#each graph.systems as x (x.id)}
                {@const b = placed.boxes.get(x.id)}
                {#if b}
                    {@const colour = systemColour(colourBy, x)}
                    <g
                        class="system"
                        class:dim={dimmed(x.id)}
                        class:selected={selected === x.id}
                        class:collapsed={x.collapsed || x.components.length === 0}
                        role="button"
                        tabindex="0"
                        aria-pressed={selected === x.id}
                        data-id={x.id}
                        onclick={choose(x.id)}
                        onkeydown={press(x.id)}
                    >
                        <rect class="frame" x={b.x} y={b.y} width={b.w} height={b.h} rx="8" />
                        {#if colour}<rect
                                class="stripe"
                                x={b.x}
                                y={b.y}
                                width={b.w}
                                height="5"
                                rx="2"
                                style:fill={colour}
                            />{/if}
                        <text class="title" x={b.x + 14} y={b.y + 24}>
                            {fit1(x.name, Math.floor(b.w / 8.5))}
                        </text>
                        <text
                            class="sub"
                            x={b.x + 14}
                            y={b.y + (x.collapsed || x.components.length === 0 ? 44 : SYSTEM_HEADER - 6)}
                        >
                            {t(`state.SoftwareSystem.${x.state}`)}{x.collapsed || x.components.length === 0
                                ? ` · ${t('map.components', { count: x.total })}`
                                : ''}
                        </text>
                        {#if x.collapsed}<text
                                class="more"
                                x={b.x + b.w - 14}
                                y={b.y + COLLAPSED_H - 14}
                                text-anchor="end"
                            >
                                +{x.total}
                            </text>{/if}
                    </g>
                {/if}
            {/each}
            {#each graph.arrows as a (a.id)}
                {@const d = placed.paths.get(a.id)}
                {#if d}
                    <path
                        class="arrow"
                        class:dim={dimmed(a.source) && dimmed(a.target)}
                        class:selected={selected === a.source || selected === a.target}
                        {d}
                        style:stroke-width={Math.min(1.2 + a.links.length * 0.4, 3)}
                        marker-end="url(#{uid}-arrow)"
                    >
                        <title>
                            {a.links
                                .map((l) => `${l.source} → ${l.target} (${t(`enum.LinkKind.${l.kind}`)})`)
                                .join(', ')}
                        </title>
                    </path>
                {/if}
            {/each}
            {#each graph.systems as x (x.id)}
                {#each x.components as c (c.id)}
                    {@const b = placed.boxes.get(c.id)}
                    {#if b}
                        <g
                            class="component"
                            class:dim={dimmed(c.id)}
                            class:selected={selected === c.id}
                            role="button"
                            tabindex="0"
                            aria-pressed={selected === c.id}
                            data-id={c.id}
                            onclick={choose(c.id)}
                            onkeydown={press(c.id)}
                        >
                            <rect class="box" x={b.x} y={b.y} width={b.w} height={b.h} rx="6" />
                            <rect
                                class="stripe"
                                x={b.x}
                                y={b.y}
                                width="6"
                                height={b.h}
                                rx="2"
                                style:fill={componentColour(colourBy, c, x)}
                            />
                            <text class="name" x={b.x + 16} y={b.y + 22}>{fit1(c.name, 20)}</text>
                            <text class="sub" x={b.x + 16} y={b.y + 40}>
                                {t(`enum.ComponentKind.${c.kind}`)}
                            </text>
                            {#each c.ports ?? [] as p (p.id)}
                                {@const q = placed.boxes.get(portId(p.id))}
                                {#if q}
                                    <g class="port" class:unused={!p.used} data-id={p.id}>
                                        <title>{p.name}: {p.offers}</title>
                                        <circle cx={q.x + q.w / 2} cy={q.y + q.h / 2} r={q.w / 2} />
                                        <text class="point" x={b.x + 12} y={q.y + q.h / 2 + 4}>{fit1(p.name, 22)}</text>
                                    </g>
                                {/if}
                            {/each}
                        </g>
                    {/if}
                {/each}
            {/each}
        </g>
    </svg>
</div>

<style>
    .canvas {
        position: relative;
        block-size: max(28rem, calc(100vh - 17rem));
        overflow: hidden;
        background: var(--atlas-canvas);
        border: 1px solid var(--t-color-border);
        border-radius: var(--t-radius-md, 6px);
        cursor: grab;
        touch-action: none;
    }
    .canvas:focus-visible {
        outline: 2px solid var(--t-color-focus);
        outline-offset: 2px;
    }
    svg {
        display: block;
        font-family: inherit;
    }
    .frame {
        fill: var(--t-color-bg);
        stroke: var(--t-color-border-strong);
        stroke-width: 1;
    }
    .collapsed .frame {
        fill: var(--t-color-bg-muted);
    }
    .box {
        fill: var(--t-color-bg);
        stroke: var(--t-color-border-strong);
        stroke-width: 1;
    }
    .system,
    .component {
        cursor: pointer;
        outline: none;
    }
    .system:focus-visible .frame,
    .component:focus-visible .box,
    .selected > .frame,
    .selected > .box {
        stroke: var(--t-color-focus);
        stroke-width: 2.5;
    }
    .title {
        font-size: 15px;
        font-weight: 600;
        fill: var(--t-color-fg);
    }
    .name {
        font-size: 13px;
        font-weight: 600;
        fill: var(--t-color-fg);
    }
    .sub,
    .more {
        font-size: 12px;
        fill: var(--t-color-fg-muted);
    }
    .port circle {
        fill: var(--t-color-bg);
        stroke: var(--t-color-fg-muted);
        stroke-width: 1.5;
    }
    .port.unused circle {
        stroke-dasharray: 2 2;
    }
    .point {
        font-size: 11px;
        fill: var(--t-color-fg-muted);
    }
    .arrow {
        fill: none;
        stroke: var(--t-color-fg-muted);
    }
    .arrow.selected {
        stroke: var(--t-color-accent);
    }
    .arrow-head {
        fill: var(--t-color-fg-muted);
    }
    .dim {
        opacity: 0.25;
    }
</style>
