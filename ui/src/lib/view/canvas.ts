// The canvas's pure parts (ported from the prototype's Canvas.tsx): selection and emphasis types, edge geometry, text.
import type { ElkEdgeSection, ElkExtendedEdge, ElkLabel, ElkPoint } from 'elkjs/lib/elk-api';
import type { Severity } from '../model/types';
import type { EdgeInfo } from './graph';

export type Selection = { kind: 'node'; id: string } | { kind: 'edge'; id: string } | null;

export interface Emphasis {
    /** If set, everything not in these sets is dimmed. */
    nodes?: Set<string>;
    edges?: Set<string>;
    /** Extra highlight (e.g. internet-exposed). */
    hot?: Set<string>;
    /** Hop distance labels (attack surface). */
    hops?: Map<string, number>;
}

/** What the App calls on the canvas (`bind:this`). */
export interface CanvasApi {
    fit(): void;
    focus(id: string): void;
    focusMany(ids: string[]): void;
    zoom(f: number, cx?: number, cy?: number): void;
    pan(dx: number, dy: number): void;
    svg(): SVGSVGElement | undefined;
    scale(): number;
}

export interface SeverityCount {
    error: number;
    warning: number;
    info: number;
}

/** An ELK edge after layout: ELK adds the container the coordinates are relative to. */
export type LaidOutEdge = ElkExtendedEdge & { container?: string };

export const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

export function worstSeverity(e: EdgeInfo, sev: Map<string, SeverityCount>): Severity | undefined {
    let worst: Severity | undefined;
    for (const c of e.connections) {
        const s = sev.get(c.id);
        if (!s) continue;
        if (s.error) return 'error';
        if (s.warning) worst = 'warning';
    }
    return worst;
}

const points = (sections: ElkEdgeSection[] | undefined): ElkPoint[][] =>
    (sections ?? []).map((s) => [s.startPoint, ...(s.bendPoints ?? []), s.endPoint]);

/** SVG path data of a routed edge, shifted by its container's offset. */
export function edgePath(le: LaidOutEdge, off: ElkPoint): string {
    return points(le.sections)
        .map((ps) => ps.map((p, i) => `${i ? 'L' : 'M'}${p.x + off.x},${p.y + off.y}`).join(' '))
        .join(' ');
}

/** The label ELK placed, else one on the longest segment (labels off in the layout, but the edge is highlighted). */
export function edgeLabelBox(le: LaidOutEdge, text: string): ElkLabel | undefined {
    const placed = le.labels?.[0];
    if (placed) return placed;
    const pts = points(le.sections).flat();
    let best = -1;
    let a: ElkPoint | undefined;
    let b: ElkPoint | undefined;
    for (let i = 0; i < pts.length - 1; i++) {
        const p = pts[i];
        const q = pts[i + 1];
        if (!p || !q) continue;
        const len = Math.abs(q.x - p.x) + Math.abs(q.y - p.y);
        if (len > best) {
            best = len;
            a = p;
            b = q;
        }
    }
    if (!a || !b) return undefined;
    const width = Math.ceil(text.length * 6.4) + 8;
    return { text, width, height: 16, x: (a.x + b.x) / 2 - width / 2, y: (a.y + b.y) / 2 - 8 };
}

/** Word-wrap for SVG text: at most `max` lines of about `width` characters. */
export function wrapText(text: string, width: number, max: number): string[] {
    const lines: string[] = [];
    let cur = '';
    for (const word of text.split(/\s+/).filter(Boolean)) {
        if (cur && (cur + ' ' + word).length > width) {
            lines.push(cur);
            cur = word;
            if (lines.length === max) break;
        } else cur = cur ? cur + ' ' + word : word;
    }
    if (lines.length < max && cur) lines.push(cur);
    else if (lines.length === max && cur) lines[max - 1] = (lines[max - 1] ?? '').replace(/.?$/, '…');
    return lines;
}
