<!--
  @component
  The diagram: draws the ELK layout as SVG, with pan (drag, trackpad), zoom (wheel, pinch, buttons) and fit. Ported from
  the prototype's Canvas.tsx; the parent calls `fit`, `focus`, `focusMany`, `zoom` and `svg` on the instance.
-->
<script lang="ts">
    import type { ElkNode } from 'elkjs/lib/elk-api';
    import { formatPorts } from '../model/net';
    import type { Analysis, Element as ModelElement, Zone } from '../model/types';
    import {
        clamp,
        edgeLabelBox,
        edgePath,
        worstSeverity,
        wrapText,
        type Emphasis,
        type LaidOutEdge,
        type Selection,
        type SeverityCount,
    } from './canvas';
    import type { Display } from './display';
    import {
        absoluteBoxes,
        BADGE_H,
        connectorKind,
        countDescendants,
        HEADER_H,
        ROOT,
        ROW_H,
        visibleInterfaces,
        ZONE_HEADER,
        type AspectBadge,
        type EdgeInfo,
        type TreeNode,
    } from './graph';
    import Icon from './Icon.svelte';
    import { KIND_ICON, TRUST_ICON } from './icons.svelte';
    import {
        CONNECTION_COLORS,
        CONNECTION_DASH,
        EXPOSURE_STYLE,
        KIND_COLOR,
        SEVERITY_COLOR,
        TRUST_STYLE,
    } from './theme';

    interface Props {
        analysis: Analysis;
        tree: Map<string, TreeNode>;
        layout: ElkNode | null;
        edges: EdgeInfo[];
        collapsed: Set<string>;
        selection: Selection;
        emphasis: Emphasis;
        severityByRef: Map<string, SeverityCount>;
        badges: Map<string, AspectBadge[]>;
        /** Optional colour per node (e.g. protection needs). */
        tint?: Map<string, string>;
        display: Pick<Display, 'interfaces' | 'aspectBadges' | 'findingBadges'>;
        /** Pixels on the left covered by the rail and open panels – fitting keeps clear of them. */
        insetLeft?: number;
        /** Width covered on the right (details sidebar). */
        insetRight?: number;
        /** Changing this re-fits the view (e.g. when switching between views). */
        fitKey?: string;
        onSelect: (sel: Selection) => void;
        onToggle: (id: string) => void;
    }

    let {
        analysis,
        tree,
        layout,
        edges,
        collapsed,
        selection,
        emphasis,
        severityByRef,
        badges,
        tint = new Map<string, string>(),
        display,
        insetLeft = 0,
        insetRight = 0,
        fitKey = '',
        onSelect,
        onToggle,
    }: Props = $props();

    let wrap: HTMLDivElement | undefined = $state();
    let svgEl: SVGSVGElement | undefined = $state();
    let t = $state({ x: 0, y: 0, k: 1 });
    let drag: { x: number; y: number; tx: number; ty: number; moved: boolean } | null = null;

    const boxes = $derived(
        layout ? absoluteBoxes(layout) : new Map<string, { x: number; y: number; w: number; h: number }>(),
    );
    const edgeById = $derived(new Map(edges.map((e) => [e.id, e])));
    const systemsById = $derived(new Map(analysis.landscape.systems.map((s) => [s.id, s])));
    const detail = $derived(t.k > 0.45);

    export function fit(): void {
        if (!layout || !wrap) return;
        const full = wrap.clientWidth;
        const left = Math.min(insetLeft, full * 0.4);
        const W = full - left - Math.min(insetRight, full * 0.35);
        const H = wrap.clientHeight;
        const k = clamp(Math.min(W / (layout.width ?? 1), H / (layout.height ?? 1)) * 0.95, 0.05, 2);
        t = { k, x: left + (W - (layout.width ?? 0) * k) / 2, y: (H - (layout.height ?? 0) * k) / 2 };
    }

    export function focus(id: string): void {
        const b = boxes.get(id);
        if (!b || !wrap) return;
        // keep clear of the details sidebar on the right
        const W = wrap.clientWidth - (wrap.clientWidth > 900 ? 400 : 0);
        const H = wrap.clientHeight;
        const k = clamp(Math.min(W / (b.w + 200), H / (b.h + 200), 1.4), 0.1, 2);
        t = { k, x: W / 2 - (b.x + b.w / 2) * k, y: H / 2 - (b.y + b.h / 2) * k };
    }

    /** Zoom to the bounding box of several nodes, keeping clear of the left panels. */
    export function focusMany(ids: string[]): void {
        const bs = ids.map((i) => boxes.get(i)).filter((b) => b !== undefined);
        if (!bs.length || !wrap) return;
        const x0 = Math.min(...bs.map((b) => b.x));
        const y0 = Math.min(...bs.map((b) => b.y));
        const x1 = Math.max(...bs.map((b) => b.x + b.w));
        const y1 = Math.max(...bs.map((b) => b.y + b.h));
        const left = Math.min(insetLeft, wrap.clientWidth * 0.4);
        const W = wrap.clientWidth - left - Math.min(insetRight, wrap.clientWidth * 0.35);
        const H = wrap.clientHeight;
        const k = clamp(Math.min(W / (x1 - x0 + 120), H / (y1 - y0 + 120), 1.4), 0.1, 2);
        t = { k, x: left + W / 2 - ((x0 + x1) / 2) * k, y: H / 2 - ((y0 + y1) / 2) * k };
    }

    export function zoom(f: number, cx?: number, cy?: number): void {
        if (!wrap) return;
        const { x, y, k } = t;
        const mx = cx ?? wrap.clientWidth / 2;
        const my = cy ?? wrap.clientHeight / 2;
        const k2 = clamp(k * f, 0.05, 4);
        t = { k: k2, x: mx - ((mx - x) * k2) / k, y: my - ((my - y) * k2) / k };
    }

    /** Move the view by pixels (keyboard panning). */
    export function pan(dx: number, dy: number): void {
        t = { ...t, x: t.x + dx, y: t.y + dy };
    }

    export function svg(): SVGSVGElement | undefined {
        return svgEl;
    }

    /** The current zoom factor (tests, the zoom indicator). */
    export function scale(): number {
        return t.k;
    }

    // fit once per layout key (first layout, a view switch)
    let fitted: string | null = null;
    $effect(() => {
        if (layout && fitted !== fitKey) {
            fitted = fitKey;
            fit();
        }
    });

    $effect(() => {
        const el = wrap;
        if (!el) return;
        const onWheel = (ev: WheelEvent) => {
            ev.preventDefault();
            const r = el.getBoundingClientRect();
            // mouse wheel / pinch → zoom at the cursor; two-finger trackpad scroll or shift+wheel → pan
            const panning = !ev.ctrlKey && (Math.abs(ev.deltaX) > 0 || ev.shiftKey);
            if (panning) {
                t = {
                    ...t,
                    x: t.x - (ev.shiftKey && !ev.deltaX ? ev.deltaY : ev.deltaX),
                    y: t.y - (ev.shiftKey ? 0 : ev.deltaY),
                };
            } else {
                const unit = ev.deltaMode === 1 ? 16 : 1;
                zoom(
                    Math.exp(-ev.deltaY * unit * (ev.ctrlKey ? 0.01 : 0.0015)),
                    ev.clientX - r.left,
                    ev.clientY - r.top,
                );
            }
        };
        el.addEventListener('wheel', onWheel, { passive: false });
        return () => {
            el.removeEventListener('wheel', onWheel);
        };
    });

    function onPointerDown(ev: PointerEvent): void {
        if (ev.button !== 0 && ev.button !== 1) return;
        drag = { x: ev.clientX, y: ev.clientY, tx: t.x, ty: t.y, moved: false };
    }
    function onPointerMove(ev: PointerEvent): void {
        const d = drag;
        if (!d) return;
        const dx = ev.clientX - d.x;
        const dy = ev.clientY - d.y;
        if (!d.moved && Math.abs(dx) + Math.abs(dy) > 3) {
            d.moved = true;
            // capture only once a drag really starts, so plain clicks still reach nodes
            (ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId);
        }
        if (d.moved) t = { ...t, x: d.tx + dx, y: d.ty + dy };
    }
    function onPointerUp(): void {
        setTimeout(() => {
            drag = null;
        }, 0);
    }
    const click = (fn: () => void) => (ev: MouseEvent) => {
        ev.stopPropagation();
        if (drag?.moved) return;
        fn();
    };
    /** Enter or space on a focused node or edge acts like a click. */
    const key = (fn: () => void) => (ev: KeyboardEvent) => {
        if (ev.key !== 'Enter' && ev.key !== ' ') return;
        ev.preventDefault();
        ev.stopPropagation();
        fn();
    };
    const dblclick = (id: string, info: TreeNode) => (ev: MouseEvent) => {
        ev.stopPropagation();
        if (info.children.length) onToggle(id);
    };

    const dimNode = (id: string) => !!emphasis.nodes && !emphasis.nodes.has(id);
    const dimEdge = (id: string) => !!emphasis.edges && !emphasis.edges.has(id);
    const isSelected = (kind: 'node' | 'edge', id: string) => selection?.kind === kind && selection.id === id;
    const nodeClass = (id: string, extra: string) =>
        `node${dimNode(id) ? ' dim' : ''}${isSelected('node', id) ? ' selected' : ''}${emphasis.hot?.has(id) ? ' hot' : ''} ${extra}`;
    const zoneStyle = (z: Zone) =>
        z.display
            ? { stroke: z.display.color, fill: z.display.color + '0f', label: z.display.subtitle }
            : TRUST_STYLE[z.trust];
    const kindColor = (e: ModelElement) => KIND_COLOR[e.kind] ?? '#475569';
    const nodeLabel = (info: TreeNode) =>
        info.zone
            ? `${info.zone.display ? 'System' : 'Zone'} ${info.zone.name}`
            : `${info.element?.kind ?? ''} ${info.element?.name ?? info.id}`;

    const offset = (cid: string | undefined) => {
        if (!cid || cid === ROOT) return { x: 0, y: 0 };
        const b = boxes.get(cid);
        return b ? { x: b.x, y: b.y } : { x: 0, y: 0 };
    };

    interface DrawnEdge {
        info: EdgeInfo;
        d: string;
        color: string;
        width: number;
        dash: string | undefined;
        label: { x: number; y: number; w: number; h: number; text: string } | undefined;
        show: boolean;
        worst: string | undefined;
        prefix: string;
        dim: boolean;
        selected: boolean;
    }

    const drawn = $derived.by(() => {
        const out: DrawnEdge[] = [];
        for (const le of (layout?.edges ?? []) as LaidOutEdge[]) {
            const info = edgeById.get(le.id);
            if (!info) continue;
            const off = offset(le.container);
            const worst = worstSeverity(info, severityByRef);
            const unencrypted = info.connections.some((c) => c.encrypted === false);
            const encrypted = info.connections.every((c) => c.encrypted === true);
            const single = info.types.length === 1 ? info.types[0] : undefined;
            const selected = isSelected('edge', info.id);
            const color =
                worst === 'error'
                    ? SEVERITY_COLOR.error
                    : selected
                      ? '#0f172a'
                      : single
                        ? CONNECTION_COLORS[single]
                        : '#475569';
            const lbl = edgeLabelBox(le, info.label);
            const filteredByFw = info.connections.some((c) => analysis.connectionFiltered[c.id]);
            const prefix = (unencrypted ? '🔓 ' : !encrypted ? '❔ ' : '') + (filteredByFw ? '🧱 ' : '');
            out.push({
                info,
                d: edgePath(le, off),
                color,
                width: selected ? 3 : worst === 'error' ? 2.5 : info.connections.length > 1 ? 2 : 1.5,
                dash: single ? CONNECTION_DASH[single] : undefined,
                label: lbl
                    ? {
                          x: (lbl.x ?? 0) + off.x,
                          y: (lbl.y ?? 0) + off.y,
                          w: (lbl.width ?? 0) + 4 + (filteredByFw ? 14 : 0) + (unencrypted || !encrypted ? 14 : 0),
                          h: (lbl.height ?? 0) + 2,
                          text: lbl.text ?? info.label,
                      }
                    : undefined,
                show: (detail && !!le.labels?.length) || selected || (emphasis.edges?.has(info.id) ?? false),
                worst,
                prefix,
                dim: dimEdge(info.id),
                selected,
            });
        }
        return out;
    });
    const markerColors = $derived([
        ...new Set([
            '#475569',
            SEVERITY_COLOR.error,
            '#0f172a',
            ...Object.values(CONNECTION_COLORS),
            ...drawn.map((e) => e.color),
        ]),
    ]);
</script>

{#snippet toggle(x: number, y: number, expanded: boolean, id: string)}
    <g
        class="toggle"
        transform="translate({x - 10}, {y - 10})"
        role="button"
        tabindex="-1"
        aria-label={expanded ? 'Collapse' : 'Expand'}
        onclick={click(() => {
            onToggle(id);
        })}
        onkeydown={key(() => {
            onToggle(id);
        })}
    >
        <title>{expanded ? 'Collapse (double-click works too)' : 'Expand'}</title>
        <rect width={20} height={20} rx={5} fill="#fff" stroke="#94a3b8" />
        <text x={10} y={15} text-anchor="middle" class="toggle-text">{expanded ? '−' : '+'}</text>
    </g>
{/snippet}

{#snippet stripes(systems: string[], w: number)}
    {@const seg = (w - 28) / systems.length}
    {#each systems as s, i (s)}
        <rect x={14 + i * seg} y={-3} width={seg} height={6} rx={3} fill={systemsById.get(s)?.color ?? '#94a3b8'} />
    {/each}
{/snippet}

{#snippet tile(name: string | undefined, fallback: string, x: number, y: number, size: number, color: string)}
    {@const image = name !== undefined && /^(data:|https?:)|\.(svg|png|jpe?g|gif|webp)$/i.test(name)}
    <g class="icon-tile">
        <rect
            {x}
            {y}
            width={size}
            height={size}
            rx={size * 0.24}
            fill={image ? '#fff' : color}
            stroke={image ? color : 'none'}
        />
        <Icon {name} {fallback} x={x + size * 0.18} y={y + size * 0.18} size={size * 0.64} color="#fff" svg />
    </g>
{/snippet}

{#snippet node(n: ElkNode)}
    {@const info = tree.get(n.id)}
    {#if info}
        {@const w = n.width ?? 0}
        {@const h = n.height ?? 0}
        {@const sel = isSelected('node', n.id)}
        {@const expanded = info.children.length > 0 && !collapsed.has(n.id)}
        {@const select = () => {
            onSelect({ kind: 'node', id: n.id });
        }}
        {#if info.zone}
            {@const z = info.zone}
            {@const st = zoneStyle(z)}
            {@const dash = z.display ? undefined : '8 5'}
            {#if expanded}
                <g
                    class={nodeClass(n.id, 'zone')}
                    style="transform: translate({n.x ?? 0}px, {n.y ?? 0}px)"
                    data-id={n.id}
                >
                    <g
                        class="face"
                        role="button"
                        tabindex="0"
                        aria-expanded="true"
                        onclick={click(select)}
                        onkeydown={key(select)}
                        ondblclick={dblclick(n.id, info)}
                    >
                        <title>{nodeLabel(info)}</title>
                        <rect
                            width={w}
                            height={h}
                            rx={14}
                            fill={st.fill}
                            stroke={st.stroke}
                            stroke-width={sel ? 3 : z.display ? 2 : 1.5}
                            stroke-dasharray={dash}
                        />
                        {#if z.display && z.display.systems.length > 1}
                            {@render stripes(z.display.systems, w)}
                        {/if}
                        <g class="zone-header">
                            <Icon
                                name={z.icon}
                                fallback={TRUST_ICON[z.trust]}
                                x={14}
                                y={10}
                                size={18}
                                color={st.stroke}
                                svg
                            />
                            <text x={38} y={24} class="zone-title" fill={st.stroke}>
                                {z.name}{z.vlan ? ` · VLAN ${z.vlan}` : ''}
                            </text>
                            <text x={w - 14} y={24} text-anchor="end" class="zone-sub" fill={st.stroke}>
                                {st.label}{z.microsegmented ? ' · micro-segmented' : ''}{z.cidrs.length &&
                                z.trust !== 'untrusted'
                                    ? ` · ${z.cidrs.join(', ')}`
                                    : ''}
                            </text>
                        </g>
                    </g>
                    {@render toggle(w - 14, 36, true, n.id)}
                    {#each n.children ?? [] as c (c.id)}
                        {@render node(c)}
                    {/each}
                </g>
            {:else if z.display}
                <!-- systems view: a closed system is one C4-style box – click opens it -->
                {@const lines = wrapText(z.description ?? '', 40, 2)}
                {@const n0 = countDescendants(tree, n.id)}
                <g
                    class={nodeClass(n.id, 'system-box')}
                    style="transform: translate({n.x ?? 0}px, {n.y ?? 0}px)"
                    data-id={n.id}
                >
                    <g
                        class="face"
                        role="button"
                        tabindex="0"
                        onclick={click(select)}
                        onkeydown={key(select)}
                        ondblclick={dblclick(n.id, info)}
                    >
                        <title>{`${nodeLabel(info)}, ${n0} ${n0 === 1 ? 'part' : 'parts'} – click to open`}</title>
                        <rect
                            width={w}
                            height={h}
                            rx={12}
                            fill={st.stroke}
                            fill-opacity={0.1}
                            stroke={st.stroke}
                            stroke-width={sel ? 3.5 : 2}
                        />
                        {#if z.display.systems.length > 1}
                            {@render stripes(z.display.systems, w)}
                        {/if}
                        <Icon name={z.icon} fallback="layout-grid" x={14} y={14} size={22} color={st.stroke} svg />
                        <text x={44} y={30} class="system-box-title" fill={st.stroke}>
                            {z.name.length > 24 ? z.name.slice(0, 23) + '…' : z.name}
                        </text>
                        <text x={44} y={44} class="zone-sub" fill={st.stroke}>{st.label}</text>
                        {#each lines as l, i (i)}
                            <text x={16} y={66 + i * 14} class="system-box-desc">{l}</text>
                        {/each}
                        <text x={16} y={h - 12} class="zone-sub" fill={st.stroke}>
                            {n0}
                            {n0 === 1 ? 'part' : 'parts'}
                        </text>
                        <text x={w - 14} y={h - 12} text-anchor="end" class="system-box-open" fill={st.stroke}>
                            open ›
                        </text>
                    </g>
                </g>
            {:else}
                <g
                    class={nodeClass(n.id, 'zone-closed')}
                    style="transform: translate({n.x ?? 0}px, {n.y ?? 0}px)"
                    data-id={n.id}
                >
                    <g
                        class="face"
                        role="button"
                        tabindex="0"
                        aria-expanded={info.children.length ? false : undefined}
                        onclick={click(select)}
                        onkeydown={key(select)}
                        ondblclick={dblclick(n.id, info)}
                    >
                        <title>{nodeLabel(info)}</title>
                        <rect
                            width={w}
                            height={h}
                            rx={14}
                            fill={st.fill}
                            stroke={st.stroke}
                            stroke-width={sel ? 3 : 2}
                            stroke-dasharray={dash}
                        />
                        <Icon
                            name={z.icon}
                            fallback={TRUST_ICON[z.trust]}
                            x={14}
                            y={14}
                            size={18}
                            color={st.stroke}
                            svg
                        />
                        <text x={38} y={28} class="zone-title" fill={st.stroke}>
                            {z.name}{z.vlan ? ` · VLAN ${z.vlan}` : ''}
                        </text>
                        <text x={16} y={50} class="zone-sub" fill={st.stroke}>
                            {countDescendants(tree, n.id)} elements · {st.label}
                        </text>
                    </g>
                    {@render toggle(w - 14, 14, false, n.id)}
                </g>
            {/if}
        {:else if info.element}
            {@const e = info.element}
            {@const color = kindColor(e)}
            {@const tintC = tint.get(e.id)}
            {@const ifaceY0 = expanded ? ZONE_HEADER + 4 : HEADER_H}
            {@const sev = severityByRef.get(n.id)}
            {@const hop = emphasis.hops?.get(n.id)}
            {@const exposed = analysis.exposed[e.id]}
            {@const aspectRow = display.aspectBadges ? (badges.get(e.id) ?? []) : []}
            {@const hidden = info.children.length ? countDescendants(tree, n.id) : 0}
            <g
                class={nodeClass(n.id, expanded ? 'container' : 'leaf')}
                style="transform: translate({n.x ?? 0}px, {n.y ?? 0}px)"
                data-id={n.id}
            >
                <g
                    class="face"
                    role="button"
                    tabindex="0"
                    aria-expanded={info.children.length ? expanded : undefined}
                    onclick={click(select)}
                    onkeydown={key(select)}
                    ondblclick={dblclick(n.id, info)}
                >
                    <title>{nodeLabel(info)}</title>
                    {#if expanded}
                        <rect
                            width={w}
                            height={h}
                            rx={10}
                            fill="rgba(255,255,255,0.72)"
                            stroke={tintC ?? color}
                            stroke-width={sel ? 3 : tintC ? 2.5 : 1.2}
                        />
                        {@render tile(e.icon, KIND_ICON[e.kind], 10, 6, 22, color)}
                        <text x={40} y={22} class="container-title">{e.name}</text>
                        <text x={w - 34} y={22} text-anchor="end" class="node-sub">
                            {[e.kind, e.tech].filter(Boolean).join(' · ')}
                        </text>
                    {:else}
                        <rect
                            width={w}
                            height={h}
                            rx={8}
                            class="leaf-bg"
                            stroke={sel ? '#0f172a' : (tintC ?? color)}
                            stroke-width={sel ? 2.5 : tintC ? 2.5 : 1.2}
                            style={tintC ? `fill: ${tintC}1c` : undefined}
                        />
                        <rect width={tintC ? 8 : 5} height={h} rx={2} fill={tintC ?? color} />
                        {@render tile(e.icon, KIND_ICON[e.kind], 11, 8, 30, color)}
                        <text x={50} y={21} class="node-title">{e.name}</text>
                        <text x={50} y={37} class="node-sub">
                            {[e.tech ?? e.kind, e.owner].filter(Boolean).join(' · ')}
                        </text>
                    {/if}
                    {#each visibleInterfaces(e, display.interfaces) as i, idx (i.id)}
                        {@const ex = EXPOSURE_STYLE[i.exposure]}
                        {@const y = ifaceY0 + idx * ROW_H}
                        <g class="iface">
                            <rect
                                x={-4}
                                y={y + ROW_H / 2 - 4}
                                width={8}
                                height={8}
                                rx={2}
                                fill={ex.color}
                                stroke="#fff"
                                stroke-width={1}
                            />
                            <text x={12} y={y + 13} class="iface-text">
                                <tspan class="iface-port">{formatPorts(i.ports)}</tspan><tspan dx={6}>
                                    {i.app ?? i.protocol}
                                </tspan><tspan dx={6} fill={ex.color} class="iface-exp">
                                    {exposed?.interfaces.includes(i.id) ? '🌐 ' : ''}{ex.label}
                                </tspan>
                            </text>
                        </g>
                    {/each}
                    {#each (n.ports ?? []).filter((p) => p.id.includes('#')) as p (p.id)}
                        {@const kind = connectorKind(p.id)}
                        {@const iface =
                            kind === 'iface' ? e.interfaces.find((i) => p.id === `${e.id}::${i.id}#e`) : undefined}
                        <rect
                            class="connector {kind}"
                            x={p.x ?? 0}
                            y={p.y ?? 0}
                            width={8}
                            height={8}
                            rx={kind === 'out' ? 4 : 2}
                            fill={iface ? EXPOSURE_STYLE[iface.exposure].color : kind === 'out' ? color : '#fff'}
                            stroke={kind === 'in' ? color : '#fff'}
                            stroke-width={kind === 'in' ? 1.5 : 1}
                        >
                            <title>
                                {kind === 'out'
                                    ? 'outgoing connections'
                                    : kind === 'in'
                                      ? 'incoming connections without an interface'
                                      : (iface?.name ?? 'interface')}
                            </title>
                        </rect>
                    {/each}
                    {#each aspectRow as b, i (b.aspect.id)}
                        <g
                            transform="translate({14 + i * 22}, {h - BADGE_H / 2 - 3})"
                            class="aspect-badge"
                            class:gap={b.gap}
                        >
                            <title>
                                {b.gap ? `Gap: should be covered by “${b.aspect.name}” but is not` : b.aspect.name}
                            </title>
                            <circle
                                r={9}
                                fill={b.gap ? '#fff' : b.aspect.color}
                                stroke={b.gap ? SEVERITY_COLOR.error : 'none'}
                                stroke-width={1.5}
                                stroke-dasharray={b.gap ? '3 2' : undefined}
                            />
                            <Icon
                                name={b.aspect.icon}
                                fallback="layers"
                                x={-6}
                                y={-6}
                                size={12}
                                color={b.gap ? SEVERITY_COLOR.error : '#fff'}
                                svg
                            />
                        </g>
                    {/each}
                    {#if display.findingBadges}
                        <g transform="translate({w - 8}, -8)">
                            {#if sev && (sev.error || sev.warning)}
                                <g class="finding-badge">
                                    <title>{sev.error} errors, {sev.warning} warnings</title>
                                    <circle r={10} fill={sev.error ? SEVERITY_COLOR.error : SEVERITY_COLOR.warning} />
                                    <text text-anchor="middle" y={4} class="badge-text">
                                        {sev.error || sev.warning}
                                    </text>
                                </g>
                            {/if}
                            {#if exposed}
                                <g transform="translate(-24,0)">
                                    <title>Reachable from the internet</title>
                                    <circle r={10} fill="#fff" stroke={SEVERITY_COLOR.error} stroke-width={1.5} />
                                    <text text-anchor="middle" y={4} font-size={12}>🌐</text>
                                </g>
                            {/if}
                            {#if hop !== undefined && hop > 0}
                                <g transform="translate(-48,0)">
                                    <title>{hop} hops from the internet</title>
                                    <rect x={-14} y={-9} width={28} height={18} rx={9} fill="#7f1d1d" />
                                    <text text-anchor="middle" y={4} class="badge-text">+{hop}</text>
                                </g>
                            {/if}
                        </g>
                    {/if}
                </g>
                {#if expanded}
                    {@render toggle(w - 14, 16, true, n.id)}
                {/if}
                {#if !expanded && hidden > 0}
                    <g
                        class="expander"
                        role="button"
                        tabindex="-1"
                        aria-label="Expand {hidden} inside"
                        onclick={click(() => {
                            onToggle(n.id);
                        })}
                        onkeydown={key(() => {
                            onToggle(n.id);
                        })}
                    >
                        <rect x={w - 46} y={h - 22} width={40} height={16} rx={8} fill="#e2e8f0" />
                        <text x={w - 26} y={h - 10} text-anchor="middle" class="node-sub">+{hidden}</text>
                    </g>
                {/if}
                {#if expanded}
                    {#each n.children ?? [] as c (c.id)}
                        {@render node(c)}
                    {/each}
                {/if}
            </g>
        {/if}
    {/if}
{/snippet}

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
    bind:this={wrap}
    class="canvas"
    onpointerdown={onPointerDown}
    onpointermove={onPointerMove}
    onpointerup={onPointerUp}
    onclick={() => {
        if (!drag?.moved) onSelect(null);
    }}
    onkeydown={() => {
        /* nodes handle their own keys; the canvas shortcuts are global (App) */
    }}
>
    <svg
        bind:this={svgEl}
        width="100%"
        height="100%"
        xmlns="http://www.w3.org/2000/svg"
        role="group"
        aria-label="Landscape diagram"
    >
        <defs>
            {#each markerColors as c (c)}
                <marker
                    id="arrow-{c.slice(1)}"
                    viewBox="0 0 10 10"
                    refX="9"
                    refY="5"
                    markerWidth="7"
                    markerHeight="7"
                    orient="auto-start-reverse"
                >
                    <path d="M 0 0 L 10 5 L 0 10 z" fill={c} />
                </marker>
            {/each}
            <filter id="shadow" x="-10%" y="-10%" width="130%" height="140%">
                <feDropShadow dx="0" dy="1.5" stdDeviation="2" flood-color="#0f172a" flood-opacity="0.12" />
            </filter>
            <pattern id="grid" width="24" height="24" patternUnits="userSpaceOnUse">
                <circle cx="1" cy="1" r="1" fill="#d7dde6" />
            </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#grid)" class="bg" />
        <g transform="translate({t.x},{t.y}) scale({t.k})" class={detail ? 'world' : 'world lod-low'}>
            {#each layout?.children ?? [] as c (c.id)}
                {@render node(c)}
            {/each}
            <g class="edges">
                {#each drawn as e (e.info.id)}
                    {@const selectEdge = () => {
                        onSelect({ kind: 'edge', id: e.info.id });
                    }}
                    <g
                        class="edge"
                        class:dim={e.dim}
                        class:selected={e.selected}
                        data-id={e.info.id}
                        role="button"
                        tabindex="-1"
                        onclick={click(selectEdge)}
                        onkeydown={key(selectEdge)}
                    >
                        <title>Connection {e.info.label}</title>
                        <path d={e.d} class="edge-hit" />
                        <path
                            d={e.d}
                            fill="none"
                            stroke={e.color}
                            stroke-width={e.width}
                            stroke-dasharray={e.dash}
                            marker-end={e.info.reversed ? undefined : `url(#arrow-${e.color.slice(1)})`}
                            marker-start={e.info.reversed ? `url(#arrow-${e.color.slice(1)})` : undefined}
                        />
                        {#if e.label && e.show}
                            <g transform="translate({e.label.x}, {e.label.y})" class="edge-label">
                                <rect
                                    x={-2}
                                    y={-1}
                                    width={e.label.w}
                                    height={e.label.h}
                                    rx={4}
                                    fill={e.worst === 'error'
                                        ? '#fee2e2'
                                        : e.worst === 'warning'
                                          ? '#fef3c7'
                                          : '#ffffff'}
                                    stroke={e.worst === 'error'
                                        ? SEVERITY_COLOR.error
                                        : e.worst === 'warning'
                                          ? SEVERITY_COLOR.warning
                                          : '#cbd5e1'}
                                />
                                <text x={4} y={12} class="edge-text">{e.prefix}{e.label.text}</text>
                            </g>
                        {/if}
                    </g>
                {/each}
            </g>
        </g>
    </svg>
    <div class="zoom-indicator" aria-live="off">{Math.round(t.k * 100)}%</div>
</div>
