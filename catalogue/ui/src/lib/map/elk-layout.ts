// The landscape map's layout with ELK (ADR-005 §3): layered, left to right, systems as containers (INCLUDE_CHILDREN), edges
// routed orthogonally. Above LARGE_ARROWS the fast settings Atlas uses above 600 edges (ui/src/lib/view/graph.ts): measured
// in Chromium on nested systems (docs/adr/005-one-app.md §3, step M4). Pure: the engine is passed in (a worker in the app,
// elk.bundled in the tests).
import type { ElkEdgeSection, ElkExtendedEdge, ElkNode, ElkPoint } from 'elkjs/lib/elk-api';
import type { CanvasBox, CanvasGraph } from './canvas';

export const COMPONENT_W = 180;
export const COMPONENT_H = 52;
export const SYSTEM_HEADER = 44;
export const COLLAPSED_W = 200;
export const COLLAPSED_H = 76;
/** A subsystem's header inside its system (D-69): its name above its boxes. */
export const GROUP_HEADER = 30;
/** A port's row in a component's box: the ports start below the name and kind (the system context, V2). */
export const PORT_TOP = 52;
export const PORT_ROW = 18;
export const PORT_SIZE = 8;
/** A port's id in the layout: the interface's id, kept apart from the boxes'. */
export const portId = (iface: string): string => `port:${iface}`;
/** Above this many arrows the layout takes ELK's fast settings (measured: ADR-005 §3, M4). */
export const LARGE_ARROWS = 150;

export interface LayoutEngine {
    layout(graph: ElkNode): Promise<ElkNode>;
}

export interface Box {
    readonly x: number;
    readonly y: number;
    readonly w: number;
    readonly h: number;
}

export interface Placed {
    readonly width: number;
    readonly height: number;
    /** Every system, component and port (`portId`) box, in the picture's coordinates. */
    readonly boxes: ReadonlyMap<string, Box>;
    /** An arrow's route as SVG path data, by the arrow's id. */
    readonly paths: ReadonlyMap<string, string>;
}

export const ROOT = 'landscape';

/** What the map page calls on its canvas (`bind:this`). */
export interface CanvasApi {
    fit(): void;
    zoom(factor: number): void;
    svg(): SVGSVGElement | undefined;
}

// a box: its ports fixed on its left edge, in the order it lists them (Atlas: FIXED_POS)
function boxNode(c: CanvasBox): ElkNode {
    return c.ports
        ? {
              id: c.id,
              width: COMPONENT_W,
              height: Math.max(COMPONENT_H, PORT_TOP + c.ports.length * PORT_ROW + 4),
              layoutOptions: { 'elk.portConstraints': 'FIXED_POS' },
              ports: c.ports.map((p, i) => ({
                  id: portId(p.id),
                  x: -PORT_SIZE / 2,
                  y: PORT_TOP + i * PORT_ROW + (PORT_ROW - PORT_SIZE) / 2,
                  width: PORT_SIZE,
                  height: PORT_SIZE,
                  // half inside the box: ELK puts a west port's right edge on the border, a negative offset moves it in
                  layoutOptions: {
                      'elk.port.side': 'WEST',
                      'elk.port.borderOffset': String(-PORT_SIZE / 2),
                  },
              })),
          }
        : { id: c.id, width: COMPONENT_W, height: COMPONENT_H };
}

/** The graph ELK lays out. */
export function toElk(graph: CanvasGraph): ElkNode {
    const large = graph.arrows.length > LARGE_ARROWS;
    return {
        id: ROOT,
        layoutOptions: {
            'elk.algorithm': 'layered',
            'elk.direction': 'RIGHT',
            'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
            'elk.layered.spacing.nodeNodeBetweenLayers': '60',
            'elk.spacing.nodeNode': '24',
            'elk.layered.spacing.edgeNodeBetweenLayers': '20',
            'elk.spacing.edgeEdge': '10',
            'elk.edgeRouting': 'ORTHOGONAL',
            'elk.padding': '[top=24,left=24,bottom=24,right=24]',
            ...(large
                ? {
                      'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF',
                      'elk.layered.considerModelOrder.strategy': 'NONE',
                      'elk.layered.cycleBreaking.strategy': 'GREEDY',
                      'elk.layered.thoroughness': '1',
                  }
                : {
                      'elk.layered.nodePlacement.strategy': 'NETWORK_SIMPLEX',
                      'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
                  }),
        },
        children: graph.systems.map((x) =>
            x.collapsed || x.components.length === 0
                ? { id: x.id, width: COLLAPSED_W, height: COLLAPSED_H }
                : {
                      id: x.id,
                      layoutOptions: {
                          'elk.padding': `[top=${String(SYSTEM_HEADER)},left=14,bottom=14,right=14]`,
                          'elk.nodeSize.minimum': `(${String(COLLAPSED_W)}, ${String(COLLAPSED_H)})`,
                          'elk.nodeSize.constraints': 'MINIMUM_SIZE',
                      },
                      // a split system's subsystems and core, each a container of its own or one box (D-69)
                      children: x.groups
                          ? x.groups.map((g) =>
                                g.collapsed
                                    ? { id: g.id, width: COLLAPSED_W, height: COLLAPSED_H }
                                    : {
                                          id: g.id,
                                          layoutOptions: {
                                              'elk.padding': `[top=${String(GROUP_HEADER)},left=10,bottom=10,right=10]`,
                                          },
                                          children: g.components.map(boxNode),
                                      },
                            )
                          : x.components.map(boxNode),
                  },
        ),
        edges: graph.arrows.map((a) => ({
            id: a.id,
            sources: [a.source],
            targets: [a.port ? portId(a.port) : a.target],
        })),
    };
}

const points = (sections: readonly ElkEdgeSection[] | undefined): ElkPoint[][] =>
    (sections ?? []).map((s) => [s.startPoint, ...(s.bendPoints ?? []), s.endPoint]);

/** The boxes and routes of a laid-out graph, in the picture's coordinates (ELK's are relative to the parent). */
export function placed(root: ElkNode): Placed {
    const boxes = new Map<string, Box>();
    const walk = (n: ElkNode, ox: number, oy: number): void => {
        for (const c of n.children ?? []) {
            const x = ox + (c.x ?? 0);
            const y = oy + (c.y ?? 0);
            boxes.set(c.id, { x, y, w: c.width ?? 0, h: c.height ?? 0 });
            for (const p of c.ports ?? [])
                boxes.set(p.id, { x: x + (p.x ?? 0), y: y + (p.y ?? 0), w: p.width ?? 0, h: p.height ?? 0 });
            walk(c, x, y);
        }
    };
    walk(root, 0, 0);
    const paths = new Map<string, string>();
    const edges = (n: ElkNode): void => {
        for (const e of (n.edges ?? []) as (ElkExtendedEdge & { container?: string })[]) {
            // ELK writes an edge's points relative to the node it is contained in
            const off = e.container && e.container !== ROOT ? boxes.get(e.container) : undefined;
            const dx = off?.x ?? 0;
            const dy = off?.y ?? 0;
            paths.set(
                e.id,
                points(e.sections)
                    .map((ps) => ps.map((p, i) => `${i ? 'L' : 'M'}${String(p.x + dx)},${String(p.y + dy)}`).join(' '))
                    .join(' '),
            );
        }
        for (const c of n.children ?? []) edges(c);
    };
    edges(root);
    return { width: root.width ?? 0, height: root.height ?? 0, boxes, paths };
}

/** Lays the graph out. */
export async function layOut(graph: CanvasGraph, engine: LayoutEngine): Promise<Placed> {
    return placed(await engine.layout(toElk(graph)));
}
