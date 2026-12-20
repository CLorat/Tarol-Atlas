// The prototype's drawing primitives. Each view computes its own positions (no shared layout): this file only says what a
// node, a pin, an edge and a group are once placed, and where a pin sits so an edge can start there.
export type Side = 'left' | 'right' | 'top' | 'bottom';
export interface Pin { id: string; label: string; side: Side; at: number; type: string; hollow?: boolean; hidden?: boolean }
export interface Node {
  id: string; x: number; y: number; w: number; h: number;
  kind: string; title: string; sub?: string; badges?: string[]; pins: Pin[];
  shape?: 'card' | 'chevron' | 'faceplate' | 'station' | 'chip' | 'focus' | 'unit';
  tone?: string; dim?: boolean; selected?: boolean; lines?: string[]; inset?: [number, number, number?];
}
export interface Edge {
  id: string; from: [string, string]; to: [string, string]; type: string;
  label?: string; sub?: string; route?: 'bezier' | 'ortho' | 'straight'; dashed?: boolean; width?: number;
  color?: string; dim?: boolean; selected?: boolean; double?: boolean; labelAt?: number;
}
export interface Group { id: string; x: number; y: number; w: number; h: number; title: string; sub?: string; tone?: string; band?: boolean }
export interface Details { title: string; kind: string; rows: [string, string][]; links: string[] }
export interface Scene {
  nodes: Node[]; edges: Edge[]; groups: Group[];
  legend: [string, string, ('line' | 'dash' | 'dot' | 'box')?][];
  details?: Details; chips?: [string, boolean][]; search?: string;
}

const dir: Record<Side, [number, number]> = { left: [-1, 0], right: [1, 0], top: [0, -1], bottom: [0, 1] };

export function pinPoint(n: Node, p: Pin): [number, number] {
  switch (p.side) {
    case 'left': return [n.x, n.y + p.at];
    case 'right': return [n.x + n.w, n.y + p.at];
    case 'top': return [n.x + p.at, n.y];
    case 'bottom': return [n.x + p.at, n.y + n.h];
  }
}

export interface Routed { d: string; mid: [number, number]; d2?: string }

export function route(nodes: Map<string, Node>, e: Edge): Routed | null {
  const a = nodes.get(e.from[0]), b = nodes.get(e.to[0]);
  if (!a || !b) return null;
  const pa = a.pins.find((p) => p.id === e.from[1]), pb = b.pins.find((p) => p.id === e.to[1]);
  if (!pa || !pb) return null;
  const [x1, y1] = pinPoint(a, pa), [x2, y2] = pinPoint(b, pb);
  const [dx1, dy1] = dir[pa.side], [dx2, dy2] = dir[pb.side];
  const t = e.labelAt ?? 0.5;
  if (e.route === 'straight') return { d: `M${x1},${y1} L${x2},${y2}`, mid: [x1 + (x2 - x1) * t, y1 + (y2 - y1) * t] };
  if (e.route === 'ortho') {
    const o = 18;
    const sx = x1 + dx1 * o, sy = y1 + dy1 * o, ex = x2 + dx2 * o, ey = y2 + dy2 * o;
    if (pa.side === 'top' || pa.side === 'bottom') {
      const my = sy + (ey - sy) * t;
      return { d: `M${x1},${y1} L${sx},${sy} L${sx},${my} L${ex},${my} L${ex},${ey} L${x2},${y2}`, mid: [(sx + ex) / 2, my] };
    }
    const mx = sx + (ex - sx) * t;
    return { d: `M${x1},${y1} L${sx},${sy} L${mx},${sy} L${mx},${ey} L${ex},${ey} L${x2},${y2}`, mid: [mx, (sy + ey) / 2] };
  }
  const k = Math.max(50, Math.hypot(x2 - x1, y2 - y1) / 2.5);
  const c1x = x1 + dx1 * k, c1y = y1 + dy1 * k, c2x = x2 + dx2 * k, c2y = y2 + dy2 * k;
  const u = 1 - t;
  const mx = u ** 3 * x1 + 3 * u * u * t * c1x + 3 * u * t * t * c2x + t ** 3 * x2;
  const my = u ** 3 * y1 + 3 * u * u * t * c1y + 3 * u * t * t * c2y + t ** 3 * y2;
  return { d: `M${x1},${y1} C${c1x},${c1y} ${c2x},${c2y} ${x2},${y2}`, mid: [mx, my] };
}

export function bounds(s: Scene): [number, number, number, number] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const r of [...s.nodes, ...s.groups]) { x0 = Math.min(x0, r.x); y0 = Math.min(y0, r.y); x1 = Math.max(x1, r.x + r.w); y1 = Math.max(y1, r.y + r.h); }
  return [x0, y0, x1, y1];
}

/** Pins spread evenly along a side, `first` px from the corner, `step` apart. */
export const along = (i: number, first: number, step: number) => first + i * step;

export const tones: Record<string, string> = {
  flow: '#1d4ed8', handover: '#64748b', party: '#7c3aed', vendor: '#b45309',
  power: '#dc2626', network: '#1d4ed8', storage: '#0f766e', compute: '#475569', member: '#94a3b8',
  trunk: '#1d4ed8', access: '#15803d', wan: '#b45309', vpn: '#7c3aed', peer: '#0f766e',
  covered: '#15803d', norule: '#dc2626', inside: '#94a3b8',
};
