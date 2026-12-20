// The process landscape as a graph (D-103, graph-views.md §2.1, options A and C): processes hand their results to processes
// (D-89) and receive or deliver flows (D-90). Laid out for this graph alone: one swimlane per business area (management on
// top, the core areas in the business domains' order, supporting below), columns along the handovers, the parties and
// vendors outside on the left (what comes in) and right (what goes out). A process's flows are its pins; a handover without
// a flow runs between its hollow *takes over* and *hands over* pins. Pins and edges line up: a process sits where the pin it
// receives on is level with the pin it comes from, and an outside party level with the pin it feeds, so most edges are
// straight. Pure, so it is tested without a server.
import type {
    ApplicationsRow,
    BusinessAreasRow,
    BusinessDomainsRow,
    BusinessProcessesRow,
    DataCategoriesRow,
    InterestedPartiesRow,
    ProcessFlowsRow,
    VendorsRow,
} from './api';
import type { Details, Edge, Group, LegendEntry, Node, Pin, Scene } from './graph/scene';

type Process = Pick<
    BusinessProcessesRow,
    'id' | 'name' | 'kind' | 'domains' | 'area' | 'deliversTo' | 'state' | 'sites'
> & {
    ownerName?: string | undefined;
};
type Flow = Pick<
    ProcessFlowsRow,
    | 'id'
    | 'subject'
    | 'process'
    | 'direction'
    | 'party'
    | 'vendor'
    | 'counterpart'
    | 'categories'
    | 'applications'
    | 'state'
>;
interface Named {
    readonly id: string;
    readonly name: string;
}

export interface ProcessGraphInput {
    readonly processes: readonly Process[];
    readonly flows: readonly Flow[];
    readonly domains: readonly Pick<BusinessDomainsRow, 'id' | 'name' | 'parent' | 'state'>[];
    readonly areas: readonly Pick<BusinessAreasRow, 'id' | 'name'>[];
    readonly parties: readonly Pick<InterestedPartiesRow, 'id' | 'name'>[];
    readonly vendors: readonly Pick<VendorsRow, 'id' | 'name'>[];
    readonly categories: readonly Pick<DataCategoriesRow, 'id' | 'name'>[];
    readonly applications: readonly Pick<ApplicationsRow, 'id' | 'name'>[];
}

/** The app's texts (the page passes its translator; tests pass the keys back). */
export type Texts = (key: string, params?: Readonly<Record<string, string | number>>) => string;

export const W = 230;
const HEAD = 52,
    ROW = 18,
    GAP = 90,
    OUTSIDE = 200,
    LANE_HEAD = 130,
    CHIP_H = 44,
    LANE_PAD = 14;
const pinAt = (row: number): number => HEAD + row * ROW + 9;

/** A handover from one process to another, as recorded on the giving process (D-89). */
type Handover = readonly [string, string];

function handovers(input: ProcessGraphInput, live: ReadonlySet<string>): Handover[] {
    return input.processes
        .filter((p) => live.has(p.id))
        .flatMap((p) => p.deliversTo.filter((to) => live.has(to) && to !== p.id).map((to): Handover => [p.id, to]));
}

/**
 * The handovers without their cycles, so they can be laid out from left to right. In each cycle the handover most against
 * the grain goes: into an earlier business domain first (returns from Transport back to Warehousing), then from a core or
 * management process into a supporting one.
 */
export function acyclic(input: ProcessGraphInput, edges: readonly Handover[]): Handover[] {
    const processes = new Map(input.processes.map((p) => [p.id, p]));
    const order = domainOrder(input);
    const domainOf = (id: string): number => {
        const p = processes.get(id);
        return p ? Math.min(99, ...p.domains.map((d) => order.get(d) ?? 99)) : 99;
    };
    const against = ([a, b]: Handover): number =>
        (domainOf(b) < domainOf(a) ? 2 : 0) +
        (processes.get(a)?.kind !== 'Supporting' && processes.get(b)?.kind === 'Supporting' ? 1 : 0);
    let kept = [...edges];
    for (;;) {
        const cycle = findCycle(kept);
        if (!cycle) return kept;
        const worst = cycle.reduce((w, e) => (against(e) > against(w) ? e : w));
        kept = kept.filter((e) => e !== worst);
    }
}

function findCycle(edges: readonly Handover[]): Handover[] | null {
    const out = new Map<string, Handover[]>();
    for (const e of edges) out.set(e[0], [...(out.get(e[0]) ?? []), e]);
    const state = new Map<string, 'open' | 'done'>();
    const stack: Handover[] = [];
    const visit = (n: string): Handover[] | null => {
        state.set(n, 'open');
        for (const e of out.get(n) ?? []) {
            if (state.get(e[1]) === 'open') return [...stack.slice(stack.findIndex((s) => s[0] === e[1])), e];
            if (!state.has(e[1])) {
                stack.push(e);
                const found = visit(e[1]);
                if (found) return found;
                stack.pop();
            }
        }
        state.set(n, 'done');
        return null;
    };
    for (const n of new Set(edges.map((e) => e[0]))) {
        if (state.has(n)) continue;
        const found = visit(n);
        if (found) return found;
    }
    return null;
}

/** A domain's place in the order of the top-level domains (a subdomain takes its parent's): along the handovers, then by name. */
function domainOrder(input: ProcessGraphInput): Map<string, number> {
    // the goods' way: a domain whose processes hand more to another domain's than they take back from it comes first
    const topOf = new Map(input.domains.map((d) => [d.id, d.parent ?? d.id]));
    const net = new Map<string, number>();
    const processes = new Map(input.processes.map((p) => [p.id, p]));
    for (const p of input.processes) {
        for (const to of p.deliversTo) {
            const q = processes.get(to);
            if (!q) continue;
            const from = new Set(p.domains.map((d) => topOf.get(d) ?? d)),
                into = new Set(q.domains.map((d) => topOf.get(d) ?? d));
            if (from.size !== 1 || into.size !== 1) continue;
            const [a] = from,
                [b] = into;
            if (a === undefined || b === undefined || a === b) continue;
            net.set(a, (net.get(a) ?? 0) + 1);
            net.set(b, (net.get(b) ?? 0) - 1);
        }
    }
    const top = input.domains
        .filter((d) => d.parent === null)
        .sort((a, b) => (net.get(b.id) ?? 0) - (net.get(a.id) ?? 0) || a.name.localeCompare(b.name));
    const order = new Map(top.map((d, i) => [d.id, i]));
    for (const d of input.domains) if (d.parent !== null) order.set(d.id, order.get(d.parent) ?? 99);
    return order;
}

/** Each process's column: the longest way to it along the handovers, then pulled right to just before the first it hands to. */
export function columns(processes: readonly Pick<Process, 'id'>[], dag: readonly Handover[]): Map<string, number> {
    const col = new Map(processes.map((p) => [p.id, 0]));
    const next = new Map<string, string[]>();
    const indegree = new Map(processes.map((p) => [p.id, 0]));
    for (const [a, b] of dag) {
        next.set(a, [...(next.get(a) ?? []), b]);
        indegree.set(b, (indegree.get(b) ?? 0) + 1);
    }
    // one pass in topological order (the handovers have no cycle): the longest way to each process (D-110: was a pass per
    // process over every handover)
    const order: string[] = [];
    const ready = processes.filter((p) => (indegree.get(p.id) ?? 0) === 0).map((p) => p.id);
    // the list grows while it is walked: a process is ready once everything handing to it is placed
    for (const a of ready) {
        order.push(a);
        for (const b of next.get(a) ?? []) {
            col.set(b, Math.max(col.get(b) ?? 0, (col.get(a) ?? 0) + 1));
            const left = (indegree.get(b) ?? 0) - 1;
            indegree.set(b, left);
            if (left === 0) ready.push(b);
        }
    }
    // then, backwards, each process as far right as the first it hands to allows, so a handover spans one column where it can
    for (let i = order.length - 1; i >= 0; i--) {
        const a = order[i] ?? '';
        const to = next.get(a);
        if (to) col.set(a, Math.max(col.get(a) ?? 0, Math.min(...to.map((b) => col.get(b) ?? 0)) - 1));
    }
    return col;
}

/** Where a flow goes: the pin it runs from or into on its own process, the other end, and whether both sides record it. */
interface Wire {
    readonly flow: Flow;
    readonly from: readonly [string, string];
    readonly to: readonly [string, string];
    readonly type: 'flow' | 'party' | 'vendor';
    /** Both processes record it (a *Delivers* on one, a matching *Receives* on the other). */
    readonly paired: boolean;
}

const same = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * The flows as wires. A *Delivers* flow of P naming process Q is wired to Q's *Receives* flow naming P with the same subject
 * (case ignored); without one it ends at Q's *takes over* pin and is drawn dashed (recorded on one side only). A *Receives*
 * flow naming P that P doesn't record as delivered starts at P's *hands over*. A flow with a party or a vendor runs from or
 * to that outside node.
 */
export function wires(flows: readonly Flow[], live: ReadonlySet<string>): Wire[] {
    const active = flows.filter((f) => f.state === 'Active' && live.has(f.process));
    const out: Wire[] = [];
    for (const f of active) {
        const pin = `${f.direction === 'Input' ? 'in' : 'out'}:${f.id}`;
        if (f.counterpart !== null) {
            if (!live.has(f.counterpart)) continue;
            const other = active.find(
                (g) =>
                    g.process === f.counterpart &&
                    g.counterpart === f.process &&
                    g.direction !== f.direction &&
                    same(g.subject, f.subject),
            );
            if (f.direction === 'Output') {
                out.push({
                    flow: f,
                    from: [f.process, pin],
                    to: [f.counterpart, other ? `in:${other.id}` : 'takes'],
                    type: 'flow',
                    paired: !!other,
                });
            } else if (!other) {
                out.push({
                    flow: f,
                    from: [f.counterpart, 'hands'],
                    to: [f.process, pin],
                    type: 'flow',
                    paired: false,
                });
            }
        } else {
            const who = f.party ?? f.vendor;
            if (who === null) continue;
            const type = f.party !== null ? 'party' : 'vendor';
            out.push(
                f.direction === 'Input'
                    ? { flow: f, from: [`from:${who}`, 'out'], to: [f.process, pin], type, paired: true }
                    : { flow: f, from: [f.process, pin], to: [`to:${who}`, 'in'], type, paired: true },
            );
        }
    }
    return out;
}

const names = (rows: readonly Named[]): Map<string, string> => new Map(rows.map((r) => [r.id, r.name]));

interface Ctx {
    readonly input: ProcessGraphInput;
    readonly t: Texts;
    readonly live: ReadonlySet<string>;
    readonly process: Map<string, Process>;
    readonly area: Map<string, string>;
    readonly party: Map<string, string>;
    readonly vendor: Map<string, string>;
    readonly category: Map<string, string>;
    readonly application: Map<string, string>;
    /** Each process's active flows, and who hands over to it (looked up per card, D-110). */
    readonly flowsOf: Map<string, Flow[]>;
    readonly takesFrom: Map<string, string[]>;
}

function context(input: ProcessGraphInput, t: Texts): Ctx {
    const live = new Set(input.processes.filter((p) => p.state === 'Active').map((p) => p.id));
    return {
        input,
        t,
        live,
        process: new Map(input.processes.map((p) => [p.id, p])),
        area: names(input.areas),
        party: names(input.parties),
        vendor: names(input.vendors),
        category: names(input.categories),
        application: names(input.applications),
        flowsOf: input.flows.reduce(
            (m, f) => (f.state === 'Active' ? m.set(f.process, [...(m.get(f.process) ?? []), f]) : m),
            new Map<string, Flow[]>(),
        ),
        takesFrom: input.processes.reduce((m, p) => {
            for (const d of p.deliversTo) m.set(d, [...(m.get(d) ?? []), p.name]);
            return m;
        }, new Map<string, string[]>()),
    };
}

const tone = (p: Process): string =>
    p.kind === 'ValueCreating' ? 'core' : p.kind === 'Management' ? 'management' : 'supporting';
const nameOf = (c: Ctx, id: string): string => c.process.get(id)?.name ?? c.party.get(id) ?? c.vendor.get(id) ?? id;

function processDetails(c: Ctx, p: Process): Details {
    const t = c.t;
    return {
        kind: t(`enum.ProcessKind.${p.kind}`),
        title: p.name,
        rows: [
            [t('graph.process.area'), c.area.get(p.area) ?? '–'],
            [t('graph.process.owner'), p.ownerName ?? '–'],
            [t('graph.process.handsTo'), p.deliversTo.map((d) => nameOf(c, d)).join(', ') || '–'],
            [t('graph.process.takesFrom'), (c.takesFrom.get(p.id) ?? []).join(', ') || '–'],
        ],
        links: [
            { label: t('graph.open', { name: p.name }), href: `#/processes/${p.id}` },
            { label: t('graph.process.focus'), href: `#/diagrams/processes/${p.id}` },
        ],
    };
}

function flowDetails(c: Ctx, w: Wire): Details {
    const t = c.t,
        f = w.flow;
    const fromName = nameOf(c, w.from[0].replace(/^from:/, '')),
        toName = nameOf(c, w.to[0].replace(/^to:/, ''));
    const rows: [string, string][] = [
        [t('graph.flow.from'), fromName],
        [t('graph.flow.to'), toName],
        [t('graph.flow.data'), f.categories.map((x) => c.category.get(x) ?? x).join(', ') || '–'],
        [t('graph.flow.through'), f.applications.map((x) => c.application.get(x) ?? x).join(', ') || '–'],
    ];
    if (!w.paired) rows.push([t('graph.flow.recorded'), t('graph.flow.oneSide', { process: nameOf(c, f.process) })]);
    return {
        kind: t(`enum.FlowDirection.${f.direction}`),
        title: f.subject,
        rows,
        links: [{ label: t('graph.flow.open'), href: `#/process-flows/${f.id}` }],
    };
}

function card(c: Ctx, p: Process, x: number, y: number): Node {
    const t = c.t;
    const flows = c.flowsOf.get(p.id) ?? [];
    const pins: Pin[] = [
        { id: 'takes', label: t('graph.process.takes'), side: 'left', at: pinAt(0), type: 'handover', hollow: true },
        {
            id: 'hands',
            // a supporting process's handovers are quiet (drawn when picked): its pin says to how many
            label:
                p.kind === 'Supporting' && p.deliversTo.length > 0
                    ? t('graph.process.handsMany', { count: p.deliversTo.length })
                    : t('graph.process.hands'),
            side: 'right',
            at: pinAt(0),
            type: 'handover',
            hollow: true,
        },
    ];
    let row = 1;
    const typeOf = (f: Flow): string => (f.party !== null ? 'party' : f.vendor !== null ? 'vendor' : 'flow');
    for (const f of flows.filter((x) => x.direction === 'Input'))
        pins.push({ id: `in:${f.id}`, label: f.subject, side: 'left', at: pinAt(row++), type: typeOf(f) });
    for (const f of flows.filter((x) => x.direction === 'Output'))
        pins.push({ id: `out:${f.id}`, label: f.subject, side: 'right', at: pinAt(row++), type: typeOf(f) });
    return {
        id: p.id,
        x,
        y,
        w: W,
        h: pinAt(row - 1) + 13,
        kind: t(`enum.ProcessKind.${p.kind}`),
        title: p.name,
        sub: c.area.get(p.area) ?? '',
        href: `#/processes/${p.id}`,
        pins,
        tone: tone(p),
        details: processDetails(c, p),
    };
}

function outsideNode(c: Ctx, who: string, side: 'from' | 'to', x: number, y: number): Node {
    const isParty = c.party.has(who);
    const t = c.t;
    return {
        id: `${side}:${who}`,
        x,
        y,
        w: OUTSIDE - 20,
        h: CHIP_H,
        kind: t(isParty ? 'graph.party' : 'graph.vendor'),
        title: nameOf(c, who),
        href: isParty ? `#/interested-parties/${who}` : `#/vendors/${who}`,
        pins: [
            side === 'from'
                ? { id: 'out', label: '', side: 'right', at: CHIP_H / 2, type: isParty ? 'party' : 'vendor' }
                : { id: 'in', label: '', side: 'left', at: CHIP_H / 2, type: isParty ? 'party' : 'vendor' },
        ],
        shape: 'chip',
        tone: isParty ? 'party' : 'vendor',
    };
}

/** Places outside nodes level with the pins they feed (or are fed from), pushing down where two would overlap. */
function stackLevel(wanted: readonly (readonly [string, number])[], top: number): Map<string, number> {
    const placed = new Map<string, number>();
    let next = top;
    for (const [id, y] of [...wanted].sort((a, b) => a[1] - b[1])) {
        if (placed.has(id)) continue;
        const at = Math.max(y, next);
        placed.set(id, at);
        next = at + CHIP_H + 12;
    }
    return placed;
}

export function legend(t: Texts): LegendEntry[] {
    return [
        { type: 'flow', label: t('graph.legend.flow') },
        { type: 'party', label: t('graph.legend.party') },
        { type: 'vendor', label: t('graph.legend.vendor') },
        { type: 'handover', label: t('graph.legend.handover') },
    ];
}

/**
 * Option A: the whole landscape in swimlanes. A collapsed lane shows as one node for its area with one pin each side; the
 * handovers and flows of its processes end there.
 */
export function processLandscape(input: ProcessGraphInput, collapsed: ReadonlySet<string>, t: Texts): Scene {
    const c = context(input, t);
    const processes = input.processes.filter((p) => c.live.has(p.id));
    const all = handovers(input, c.live);
    const dag = acyclic(input, all);
    const col = columns(processes, dag);
    const order = domainOrder(input);
    const laneRank = (area: string): number => {
        const ps = processes.filter((p) => p.area === area);
        return ps.some((p) => p.kind === 'ValueCreating') ? 1 : ps.every((p) => p.kind === 'Management') ? 0 : 2;
    };
    const laneDomain = (area: string): number =>
        Math.min(
            99,
            ...processes.filter((p) => p.area === area).flatMap((p) => p.domains.map((d) => order.get(d) ?? 99)),
        );
    const lanes = [...new Set(processes.map((p) => p.area))].sort(
        (a, b) =>
            laneRank(a) - laneRank(b) ||
            laneDomain(a) - laneDomain(b) ||
            (c.area.get(a) ?? a).localeCompare(c.area.get(b) ?? b),
    );
    const linked = new Set(all.flat());
    const areaOf = new Map(processes.map((p) => [p.id, p.area]));
    const maxCol = Math.max(0, ...col.values());
    const laneX = OUTSIDE + 10;
    const colX = (k: number): number => laneX + LANE_HEAD + k * (W + GAP);
    const laneRight = colX(maxCol) + W + 30;
    const ws = wires(input.flows, c.live);
    // looked up per process instead of scanned (D-110)
    const wired = new Set(ws.flatMap((w) => [w.from[0], w.to[0]]));
    const wsTo = ws.reduce((m, w) => m.set(w.to[0], [...(m.get(w.to[0]) ?? []), w]), new Map<string, Wire[]>());
    const wsPair = new Set(ws.map((w) => `${w.from[0]}>${w.to[0]}`));
    const detailed = new Set(
        ws.flatMap((w) => (w.flow.counterpart === null ? [] : [`${w.flow.counterpart}>${w.flow.process}`])),
    );
    const dagTo = dag.reduce((m, [a, b]) => m.set(b, [...(m.get(b) ?? []), a]), new Map<string, string[]>());

    const nodes: Node[] = [],
        groups: Group[] = [];
    const at = new Map<string, Node>();
    // where a node is drawn for a process: itself, or its collapsed lane
    const holder = new Map<string, string>();
    let y = 0;
    for (const area of lanes) {
        // in a column, the processes on the lane's main line (taking over from one in this lane) before the others
        const lineIds = new Set(all.filter(([a]) => areaOf.get(a) === area).map(([, b]) => b));
        const onLine = (p: Process): number => (lineIds.has(p.id) ? 0 : 1);
        const members = processes
            .filter((p) => p.area === area)
            .sort(
                (a, b) =>
                    (col.get(a.id) ?? 0) - (col.get(b.id) ?? 0) ||
                    onLine(a) - onLine(b) ||
                    a.name.localeCompare(b.name),
            );
        const laneId = `lane:${area}`;
        const kind = ['management', 'core', 'supporting'][laneRank(area)] ?? 'supporting';
        if (collapsed.has(laneId)) {
            const n: Node = {
                id: laneId,
                x: colX(0),
                y: y + LANE_PAD,
                w: W,
                h: pinAt(0) + 13,
                kind: t('graph.process.lane'),
                title: t('graph.process.count', { count: members.length }),
                href: `#/business-areas/${area}`,
                pins: [
                    {
                        id: 'takes',
                        label: t('graph.process.takes'),
                        side: 'left',
                        at: pinAt(0),
                        type: 'handover',
                        hollow: true,
                    },
                    {
                        id: 'hands',
                        label: t('graph.process.hands'),
                        side: 'right',
                        at: pinAt(0),
                        type: 'handover',
                        hollow: true,
                    },
                ],
                tone: kind,
            };
            nodes.push(n);
            at.set(laneId, n);
            for (const p of members) holder.set(p.id, laneId);
            groups.push({
                id: laneId,
                x: laneX,
                y,
                w: laneRight - laneX,
                h: n.h + 2 * LANE_PAD,
                title: c.area.get(area) ?? area,
                sub: t(`graph.lane.${kind}`),
                tone: kind,
                band: true,
                collapsible: true,
                collapsed: true,
            });
            y += n.h + 2 * LANE_PAD + 6;
            continue;
        }
        const bottomOf = new Map<number, number>();
        let free = 0,
            bottom = y + LANE_PAD;
        for (const p of members) {
            let k = col.get(p.id) ?? 0;
            if (!linked.has(p.id) && !wired.has(p.id)) {
                while (bottomOf.has(free)) free++;
                k = free++;
            }
            // level with what it takes over from in this lane: the pin it receives on at the height of the pin it comes from
            const draft = card(c, p, colX(k), 0);
            let want = y + LANE_PAD;
            for (const w of wsTo.get(p.id) ?? []) {
                const from = at.get(w.from[0]);
                const fp = from?.pins.find((q) => q.id === w.from[1]);
                const tp = draft.pins.find((q) => q.id === w.to[1]);
                if (from && fp && tp && from.y >= y) want = Math.max(want, from.y + fp.at - tp.at);
            }
            for (const a of dagTo.get(p.id) ?? []) {
                if (wsPair.has(`${a}>${p.id}`)) continue;
                const from = at.get(a);
                if (from && from.y >= y) want = Math.max(want, from.y);
            }
            const top = Math.max(want, bottomOf.get(k) ?? y + LANE_PAD);
            const n = { ...draft, y: top };
            nodes.push(n);
            at.set(p.id, n);
            holder.set(p.id, p.id);
            bottomOf.set(k, top + n.h + 16);
            bottom = Math.max(bottom, top + n.h);
        }
        groups.push({
            id: laneId,
            x: laneX,
            y,
            w: laneRight - laneX,
            h: bottom - y + LANE_PAD,
            title: c.area.get(area) ?? area,
            sub: t(`graph.lane.${kind}`),
            tone: kind,
            band: true,
            collapsible: true,
            collapsed: false,
        });
        y = bottom + LANE_PAD + 6;
    }

    // the outside, level with the pins it feeds and is fed from
    const pinY = (end: readonly [string, string]): number => {
        const n = at.get(holder.get(end[0]) ?? end[0]);
        const p =
            n?.pins.find((q) => q.id === end[1]) ??
            n?.pins.find((q) => q.id === (end[1].startsWith('in:') ? 'takes' : 'hands'));
        return n && p ? n.y + p.at : 0;
    };
    const wantFrom = ws
        .filter((w) => w.from[0].startsWith('from:'))
        .map((w): [string, number] => [w.from[0], pinY(w.to) - CHIP_H / 2]);
    const wantTo = ws
        .filter((w) => w.to[0].startsWith('to:'))
        .map((w): [string, number] => [w.to[0], pinY(w.from) - CHIP_H / 2]);
    for (const [id, yy] of stackLevel(wantFrom, 34)) nodes.push(outsideNode(c, id.slice(5), 'from', 10, yy));
    for (const [id, yy] of stackLevel(wantTo, 34)) nodes.push(outsideNode(c, id.slice(3), 'to', laneRight + 20, yy));
    const height = Math.max(y - 6, ...nodes.map((n) => n.y + n.h + 12));
    groups.unshift({
        id: 'outside:from',
        x: 0,
        y: 0,
        w: OUTSIDE,
        h: height,
        title: t('graph.outside.from'),
        tone: 'outside',
    });
    groups.push({
        id: 'outside:to',
        x: laneRight + 10,
        y: 0,
        w: OUTSIDE,
        h: height,
        title: t('graph.outside.to'),
        tone: 'outside',
    });

    // the edges, redirected to a collapsed lane where their process is in one
    const edges: Edge[] = [];
    const seen = new Set<string>();
    const end = (e: readonly [string, string], side: 'from' | 'to'): readonly [string, string] => {
        const h = holder.get(e[0]);
        return h && h !== e[0] ? [h, side === 'from' ? 'hands' : 'takes'] : e;
    };
    const colOf = (id: string): number => at.get(id)?.x ?? 0;
    for (const w of ws) {
        const from = end(w.from, 'from'),
            to = end(w.to, 'to');
        if (from[0] === to[0]) continue;
        const id = `flow:${w.flow.id}`;
        edges.push({
            id,
            from,
            to,
            type: w.type,
            dashed: !w.paired,
            route:
                from[0].startsWith('from:') || to[0].startsWith('to:') || colOf(to[0]) > colOf(from[0])
                    ? 'track'
                    : 'loop',
            summary: w.flow.subject,
            details: flowDetails(c, w),
        });
    }
    for (const [a, b] of all) {
        if (wsPair.has(`${a}>${b}`) || detailed.has(`${a}>${b}`)) continue;
        const from = end([a, 'hands'], 'from'),
            to = end([b, 'takes'], 'to');
        const key = `${from[0]}>${to[0]}`;
        if (from[0] === to[0] || seen.has(key)) continue;
        seen.add(key);
        edges.push({
            id: `handover:${a}>${b}`,
            from,
            to,
            type: 'handover',
            // a supporting process hands over to many: its edges show when it (or what it hands to) is picked
            quiet: c.process.get(a)?.kind === 'Supporting',
            route: colOf(to[0]) > colOf(from[0]) ? 'track' : 'loop',
            summary: t('graph.handover'),
            details: {
                kind: t('graph.handover'),
                title: `${nameOf(c, a)} → ${nameOf(c, b)}`,
                rows: [[t('graph.flow.recorded'), t('graph.handover.noFlow')]],
                links: [{ label: t('graph.open', { name: nameOf(c, a) }), href: `#/processes/${a}` }],
            },
        });
    }
    return { nodes, edges, groups, legend: legend(t) };
}

const SLOT = CHIP_H + 12;

/**
 * Option C: one process in focus, as a large node with all its pins; what it receives on the left, what it delivers on the
 * right. Its pins are spaced for what hangs on them, so each party, vendor or process sits level with its pin: a pin with
 * one neighbour gets a straight edge, a pin several processes hand over to gets them stacked around it.
 */
export function processFocus(input: ProcessGraphInput, id: string, t: Texts): Scene | null {
    const c = context(input, t);
    const p = c.process.get(id);
    if (!p) return null;
    const base = card(c, p, 560, 0);
    const ws = wires(input.flows, c.live).filter((w) => w.from[0] === id || w.to[0] === id);
    // per pin, in the card's order, the neighbours hanging on it
    const hang = new Map<string, { other: string; edge: Edge }[]>();
    const add = (pin: string, other: string, edge: Edge): void => {
        hang.set(pin, [...(hang.get(pin) ?? []), { other, edge }]);
    };
    for (const w of ws) {
        const inbound = w.to[0] === id;
        const other = (inbound ? w.from[0] : w.to[0]).replace(/^(from|to):/, '');
        const node = `${inbound ? 'l' : 'r'}:${other}`;
        add(inbound ? w.to[1] : w.from[1], other, {
            id: `flow:${w.flow.id}`,
            from: inbound ? [node, 'p'] : [id, w.from[1]],
            to: inbound ? [id, w.to[1]] : [node, 'p'],
            type: w.type,
            dashed: !w.paired,
            summary: w.flow.subject,
            details: flowDetails(c, w),
        });
    }
    const takesFrom = input.processes.filter(
        (q) => q.deliversTo.includes(id) && c.live.has(q.id) && !ws.some((w) => w.from[0] === q.id),
    );
    for (const q of takesFrom)
        add('takes', q.id, {
            id: `handover:${q.id}>${id}`,
            from: [`l:${q.id}`, 'p'],
            to: [id, 'takes'],
            type: 'handover',
            summary: t('graph.handover'),
        });
    for (const to of p.deliversTo.filter((d) => c.live.has(d) && !ws.some((w) => w.to[0] === d)))
        add('hands', to, {
            id: `handover:${id}>${to}`,
            from: [id, 'hands'],
            to: [`r:${to}`, 'p'],
            type: 'handover',
            summary: t('graph.handover'),
        });

    const top = HEAD + 16;
    const placed = new Map<string, number>();
    const nodes: Node[] = [];
    const lay = (side: 'left' | 'right'): number => {
        let cursor = top;
        for (const pin of base.pins.filter((q) => q.side === side)) {
            const list = hang.get(pin.id) ?? [];
            const block = Math.max(1, list.length) * SLOT;
            placed.set(pin.id, cursor + block / 2);
            list.forEach(({ other }, i) => {
                const proc = c.process.get(other);
                const isParty = c.party.has(other);
                const toneOf = proc ? tone(proc) : isParty ? 'party' : 'vendor';
                const prefix = side === 'left' ? 'l' : 'r';
                if (nodes.some((n) => n.id === `${prefix}:${other}`)) return;
                nodes.push({
                    id: `${prefix}:${other}`,
                    x: side === 'left' ? 140 : 1080,
                    y: cursor + i * SLOT + (SLOT - CHIP_H) / 2,
                    w: 220,
                    h: CHIP_H,
                    kind: proc ? t(`enum.ProcessKind.${proc.kind}`) : t(isParty ? 'graph.party' : 'graph.vendor'),
                    title: nameOf(c, other),
                    href: proc
                        ? `#/diagrams/processes/${other}`
                        : isParty
                          ? `#/interested-parties/${other}`
                          : `#/vendors/${other}`,
                    pins: [
                        { id: 'p', label: '', side: side === 'left' ? 'right' : 'left', at: CHIP_H / 2, type: toneOf },
                    ],
                    shape: 'chip',
                    tone: toneOf,
                    ...(proc ? { details: processDetails(c, proc) } : {}),
                });
            });
            cursor += block;
        }
        return cursor;
    };
    const bottom = Math.max(lay('left'), lay('right'));
    const centre: Node = {
        ...base,
        w: 320,
        h: bottom + 8,
        shape: 'focus',
        lines: [t('graph.process.sites', { count: p.sites.length })],
        pins: base.pins.map((q) => ({ ...q, at: placed.get(q.id) ?? q.at })),
    };
    return {
        nodes: [centre, ...nodes],
        edges: [...hang.values()].flat().map((h) => h.edge),
        groups: [],
        legend: legend(t),
    };
}
