// The network plan as a graph (D-103, graph-views.md §2.5, option B with the owner's answer): the zones from left to right by
// trust (outside first, very high last), each zone's segments inside it, and in each segment its hosts as frames holding the
// applications and data stores that run on them, its devices beside them; each component says what it belongs to (its
// technical system and that system's owner team). The required flows (D-99, netplan.ts) run from component to component: a
// crossing green with the firewall rule that lets it through (D-100), red and dashed with "no rule"; a flow within a zone
// grey. A zone no flow crosses is folded to a narrow column with its segments' names. Pure, so it is tested without a server.
import type {
    ApplicationsRow,
    DataStoresRow,
    EquipmentListRow,
    NetworkZonesRow,
    RuleCoverageRow,
    SegmentDevicesRow,
    SegmentHostsRow,
    SegmentsRow,
    TechnicalSystemsRow,
} from './api';
import { coverage, crossingKey, networkPlan, outside, type FlowEnd, type PlanInput } from './netplan';
import type { Texts } from './processgraph';
import type { Edge, Group, LegendEntry, Node, Pin, Scene } from './graph/scene';

export interface PlanGraphInput extends PlanInput {
    readonly interfaces: PlanInput['interfaces'];
    readonly applications: readonly Pick<ApplicationsRow, 'id' | 'name' | 'hosts' | 'state' | 'system'>[];
    readonly dataStores: readonly Pick<DataStoresRow, 'id' | 'name' | 'hosts' | 'state' | 'system'>[];
    readonly devices: readonly Pick<SegmentDevicesRow, 'id' | 'name' | 'segments' | 'state'>[];
    readonly hosts: readonly Pick<SegmentHostsRow, 'id' | 'name' | 'segments' | 'state'>[];
    readonly segments: readonly Pick<SegmentsRow, 'id' | 'name' | 'zone' | 'state' | 'vlan' | 'subnet'>[];
    readonly zones: readonly Pick<NetworkZonesRow, 'id' | 'name' | 'trust'>[];
    readonly rules: readonly Pick<
        RuleCoverageRow,
        | 'id'
        | 'name'
        | 'firewall'
        | 'action'
        | 'sourceScope'
        | 'sourceZone'
        | 'sourceSegment'
        | 'destinationScope'
        | 'destinationZone'
        | 'destinationSegment'
        | 'ports'
        | 'serves'
        | 'state'
    >[];
    readonly equipment: readonly Pick<EquipmentListRow, 'id' | 'name'>[];
    readonly systems: readonly Pick<TechnicalSystemsRow, 'id' | 'name' | 'ownerName'>[];
    /** Each device's technical system (the segments' list of devices doesn't say). */
    readonly deviceSystems: readonly { readonly id: string; readonly system: string }[];
}

const ranks: Readonly<Record<string, number>> = { Untrusted: 1, Low: 2, Medium: 3, High: 4, VeryHigh: 5 };
const idOf = (end: FlowEnd): string =>
    end.href === null ? `ext:${end.name}` : (end.href.split('/').pop() ?? end.name);

const CW = 240,
    CH = 62,
    HOST_PAD = 10,
    HOST_HEAD = 24,
    SEG_HEAD = 40,
    ZONE_HEAD = 50,
    OPEN_W = CW + 2 * HOST_PAD + 2 * 16 + 24,
    FOLDED_W = 150,
    ZONE_GAP = 120;

export function legend(t: Texts): LegendEntry[] {
    return [
        { type: 'covered', label: t('graph.plan.covered') },
        { type: 'norule', label: t('graph.plan.norule'), dashed: true },
        { type: 'inside', label: t('graph.plan.inside') },
    ];
}

const zoneTones = ['#64748b', '#dc2626', '#ea580c', '#ca8a04', '#2563eb', '#1e3a8a'];

/** A required flow between two zones, drawn from one component to another. */
interface Wire {
    readonly id: string;
    readonly flow: ReturnType<typeof networkPlan>['flows'][number];
    readonly from: { readonly comp: string; readonly seg: string; readonly host: string | null };
    readonly to: { readonly comp: string; readonly seg: string; readonly host: string | null };
    readonly fromZone: string;
    readonly toZone: string;
    readonly kind: 'covered' | 'norule' | 'inside';
}

/** The zones by trust and the flows between them, each crossing with whether a rule lets it through. */
function prepare(input: PlanGraphInput, t: Texts) {
    const plan = networkPlan(input);
    const cover = coverage(plan, input.rules, input.segments);
    const live = <T extends { state: string }>(rows: readonly T[]): T[] => rows.filter((r) => r.state !== 'Retired');
    const segments = live(input.segments);
    const hosts = live(input.hosts);
    const zoneOfSegment = new Map(segments.map((s) => [s.id, s.zone]));
    const zones = [
        { id: outside, name: t('netplan.outside'), rank: 0 },
        ...input.zones.map((z) => ({ id: z.id, name: z.name, rank: ranks[z.trust] ?? 0 })),
    ].sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name));
    const where = (end: FlowEnd, zone: string): { comp: string; seg: string; host: string | null } => {
        const seg = zone === outside ? outside : (end.segments.find((s) => zoneOfSegment.get(s) === zone) ?? '');
        const host = end.hosts.find((h) => hosts.find((x) => x.id === h)?.segments.includes(seg)) ?? null;
        return { comp: idOf(end), seg, host };
    };
    const wires: Wire[] = [];
    for (const f of plan.flows) {
        if (f.reach === 'same-host') continue;
        const pairs =
            f.reach === 'crosses'
                ? f.crossings
                : f.from.zones.filter((z) => f.to.zones.includes(z)).map((z) => [z, z] as const);
        for (const [fz, tz] of pairs) {
            const kind =
                fz === tz
                    ? 'inside'
                    : (cover.rules.get(crossingKey(f.id, fz, tz)) ?? []).length > 0
                      ? 'covered'
                      : 'norule';
            wires.push({
                id: `${f.id}:${fz}>${tz}`,
                flow: f,
                from: where(f.from, fz),
                to: where(f.to, tz),
                fromZone: fz,
                toZone: tz,
                kind,
            });
        }
    }
    return { plan, cover, live, segments, hosts, zones, wires };
}

/** A cell of the zone matrix: the flows from one zone to another. */
export interface Cell {
    readonly from: string;
    readonly to: string;
    /** How many flows (interfaces) go this way. */
    readonly flows: number;
    /** How many of them no firewall rule lets through. */
    readonly norule: number;
    /** Within one zone: no firewall between. */
    readonly inside: boolean;
    /** Into a zone of higher trust. */
    readonly higher: boolean;
    /** The flows' names, for the cell's line. */
    readonly names: readonly string[];
}

export interface MatrixZone {
    readonly id: string;
    readonly name: string;
    readonly trust: string;
    readonly tone: string;
}

/**
 * Option A, as the owner chose it (D-112): the zones by trust as rows (from) and columns (to), each cell counting the flows
 * from one to the other and those no rule lets through; a cell opens its flows.
 */
export function zoneMatrix(
    input: PlanGraphInput,
    t: Texts,
): { readonly zones: readonly MatrixZone[]; readonly cells: ReadonlyMap<string, Cell> } {
    const { zones, wires } = prepare(input, t);
    const rank = new Map(zones.map((z) => [z.id, z.rank]));
    const acc = new Map<
        string,
        { from: string; to: string; flows: Set<string>; norule: Set<string>; names: string[] }
    >();
    for (const w of wires) {
        const key = cellKey(w.fromZone, w.toZone);
        const c = acc.get(key) ?? { from: w.fromZone, to: w.toZone, flows: new Set(), norule: new Set(), names: [] };
        acc.set(key, c);
        c.flows.add(w.flow.id);
        if (w.kind === 'norule') c.norule.add(w.flow.id);
        if (!c.names.includes(w.flow.name)) c.names.push(w.flow.name);
    }
    const cells = new Map<string, Cell>(
        [...acc].map(([key, c]) => [
            key,
            {
                from: c.from,
                to: c.to,
                flows: c.flows.size,
                norule: c.norule.size,
                inside: c.from === c.to,
                higher: (rank.get(c.to) ?? 0) > (rank.get(c.from) ?? 0),
                names: c.names,
            },
        ]),
    );
    return {
        zones: zones.map((z) => ({
            id: z.id,
            name: z.name,
            trust:
                z.id === outside
                    ? t('graph.plan.outsideSub')
                    : t(`enum.TrustLevel.${input.zones.find((q) => q.id === z.id)?.trust ?? 'Medium'}`),
            tone: zoneTones[z.rank] ?? '#64748b',
        })),
        cells,
    };
}

export const cellKey = (from: string, to: string): string => `${from}>${to}`;

/**
 * The plan; `toggled` are the zones the person opened (a folded one) or folded (an open one). With `cell` (a from and a to
 * zone), only those two zones and the flows between them: what a cell of the matrix opens (D-112).
 */
export function planGraph(
    input: PlanGraphInput,
    toggled: ReadonlySet<string>,
    t: Texts,
    cell?: readonly [string, string],
): Scene {
    const prepared = prepare(input, t);
    const { cover, live, segments, hosts } = prepared;
    const firewall = new Map(input.equipment.map((e) => [e.id, e.name]));
    const system = new Map(input.systems.map((s) => [s.id, s]));
    const zones = cell ? prepared.zones.filter((z) => cell.includes(z.id)) : prepared.zones;
    const wires = cell ? prepared.wires.filter((w) => w.fromZone === cell[0] && w.toZone === cell[1]) : prepared.wires;
    const rank = new Map(zones.map((z) => [z.id, z.rank]));
    const crossed = new Set(prepared.plan.flows.flatMap((f) => f.crossings.flat()));
    const open = (z: string): boolean => cell !== undefined || crossed.has(z) !== toggled.has(`zone:${z}`);

    const instance = (w: Wire['from']): string => `c:${w.seg}:${w.host ?? '-'}:${w.comp}`;

    // pins per instance: towards the zone the flow goes to (right into higher trust, left into lower), within a zone on the right
    const pins = new Map<string, { id: string; side: 'left' | 'right'; type: string }[]>();
    const pin = (inst: string, id: string, side: 'left' | 'right', type: string): void => {
        pins.set(inst, [...(pins.get(inst) ?? []), { id, side, type }]);
    };
    for (const w of wires) {
        const up = (rank.get(w.toZone) ?? 0) >= (rank.get(w.fromZone) ?? 0);
        pin(instance(w.from), `out:${w.id}`, w.kind === 'inside' || up ? 'right' : 'left', w.kind);
        pin(instance(w.to), `in:${w.id}`, w.kind === 'inside' ? 'right' : up ? 'left' : 'right', w.kind);
    }

    const belongs = (sys: string | undefined): string => {
        const s = sys === undefined ? undefined : system.get(sys);
        return s ? [s.name, s.ownerName].filter((v) => v).join(' · ') : '';
    };
    const component = (id: string): { name: string; sub: string; kind: string; href: string | null } => {
        const a = input.applications.find((x) => x.id === id);
        if (a)
            return {
                name: a.name,
                sub: belongs(a.system),
                kind: t('graph.data.application'),
                href: `#/applications/${a.id}`,
            };
        const s = input.dataStores.find((x) => x.id === id);
        if (s)
            return {
                name: s.name,
                sub: belongs(s.system),
                kind: t('graph.infra.store'),
                href: `#/data-stores/${s.id}`,
            };
        const d = input.devices.find((x) => x.id === id);
        if (d)
            return {
                name: d.name,
                sub: belongs(input.deviceSystems.find((x) => x.id === d.id)?.system),
                kind: t('graph.plan.device'),
                href: `#/devices/${d.id}`,
            };
        return {
            name: id.replace(/^ext:/, ''),
            sub: t('graph.data.outside'),
            kind: t('graph.data.external'),
            href: null,
        };
    };
    const nodeFor = (inst: string, comp: string, x: number, y: number): Node => {
        const c = component(comp);
        const ps = pins.get(inst) ?? [];
        const h = Math.max(
            CH,
            14 +
                Math.max(ps.filter((p) => p.side === 'left').length, ps.filter((p) => p.side === 'right').length) * 12 +
                8,
        );
        const sidePins = (side: 'left' | 'right'): Pin[] => {
            const list = ps.filter((p) => p.side === side);
            return list.map((p, i) => ({
                id: p.id,
                label: '',
                side,
                at: (h * (i + 1)) / (list.length + 1),
                type: p.type,
            }));
        };
        return {
            id: inst,
            x,
            y,
            w: CW,
            h,
            kind: c.kind,
            title: c.name,
            sub: c.sub,
            href: c.href,
            pins: [...sidePins('left'), ...sidePins('right')],
            shape: 'chip',
            tone: comp.startsWith('ext:') ? 'party' : 'flow',
            details: {
                kind: c.kind,
                title: c.name,
                rows: [[t('graph.plan.belongs'), c.sub || '–']],
                links: c.href ? [{ label: t('graph.open', { name: c.name }), href: c.href }] : [],
            },
        };
    };

    const nodes: Node[] = [],
        groups: Group[] = [];
    let x = 0;
    const appsOn = (h: string): string[] => [
        ...live(input.applications)
            .filter((a) => a.hosts.includes(h))
            .map((a) => a.id),
        ...live(input.dataStores)
            .filter((s) => s.hosts.includes(h))
            .map((s) => s.id),
    ];
    for (const z of zones) {
        const isOpen = open(z.id);
        const zw = isOpen ? OPEN_W : FOLDED_W;
        let y = ZONE_HEAD;
        const segs =
            z.id === outside
                ? [{ id: outside, name: t('graph.plan.external'), vlan: null, subnet: null }]
                : segments.filter((s) => s.zone === z.id);
        for (const s of segs) {
            const top = y;
            if (!isOpen) {
                groups.push({ id: `seg:${s.id}`, x: x + 10, y, w: zw - 20, h: 36, title: s.name, tone: '#334155' });
                y += 46;
                continue;
            }
            y += SEG_HEAD;
            if (z.id === outside) {
                const exts = [
                    ...new Set(
                        wires
                            .flatMap((w) => [w.from, w.to])
                            .filter((e) => e.seg === outside)
                            .map((e) => e.comp),
                    ),
                ];
                for (const e of exts) {
                    const n = nodeFor(instance({ comp: e, seg: outside, host: null }), e, x + 16 + HOST_PAD, y);
                    nodes.push(n);
                    y += n.h + 10;
                }
            } else {
                for (const h of hosts
                    .filter((hh) => hh.segments.includes(s.id))
                    .sort((a, b) => a.name.localeCompare(b.name))) {
                    const hostTop = y;
                    y += HOST_HEAD;
                    const comps = appsOn(h.id);
                    for (const c of comps) {
                        const n = nodeFor(instance({ comp: c, seg: s.id, host: h.id }), c, x + 16 + HOST_PAD, y);
                        nodes.push(n);
                        y += n.h + 8;
                    }
                    if (comps.length === 0) y += 4;
                    groups.push({
                        id: `host:${s.id}:${h.id}`,
                        x: x + 16,
                        y: hostTop,
                        w: CW + 2 * HOST_PAD,
                        h: y - hostTop + 2,
                        title: h.name,
                        tone: 'server',
                    });
                    y += 12;
                }
                for (const d of live(input.devices)
                    .filter((dd) => dd.segments.includes(s.id))
                    .sort((a, b) => a.name.localeCompare(b.name))) {
                    const n = nodeFor(instance({ comp: d.id, seg: s.id, host: null }), d.id, x + 16 + HOST_PAD, y);
                    nodes.push(n);
                    y += n.h + 8;
                }
            }
            const head =
                s.id === outside
                    ? s.name
                    : [s.name, s.vlan === null ? '' : `VLAN ${s.vlan}`, s.subnet ?? ''].filter((v) => v).join(' · ');
            groups.push({
                id: `seg:${s.id}`,
                x: x + 8,
                y: top,
                w: zw - 16,
                h: y - top + 6,
                title: head,
                tone: '#334155',
            });
            y += 18;
        }
        groups.unshift({
            id: `zone:${z.id}`,
            x,
            y: 0,
            w: zw,
            h: Math.max(y, 160),
            title: z.name,
            sub:
                z.id === outside
                    ? t('graph.plan.outsideSub')
                    : t('graph.plan.trust', {
                          trust: t(`enum.TrustLevel.${input.zones.find((q) => q.id === z.id)?.trust ?? 'Medium'}`),
                      }),
            tone: zoneTones[z.rank] ?? '#64748b',
            collapsible: cell === undefined,
            collapsed: !isOpen,
        });
        x += zw + ZONE_GAP;
    }
    // the zone frames go first (behind), then the segments, then the hosts
    groups.sort(
        (a, b) =>
            (a.id.startsWith('zone:') ? 0 : a.id.startsWith('seg:') ? 1 : 2) -
            (b.id.startsWith('zone:') ? 0 : b.id.startsWith('seg:') ? 1 : 2),
    );

    const drawn = new Set(nodes.map((n) => n.id));
    const edges: Edge[] = wires
        .filter((w) => drawn.has(instance(w.from)) && drawn.has(instance(w.to)))
        .map((w) => {
            const rules = cover.rules.get(crossingKey(w.flow.id, w.fromZone, w.toZone)) ?? [];
            const ports = w.flow.ports ?? w.flow.protocol ?? '';
            return {
                id: `flow:${w.id}`,
                from: [instance(w.from), `out:${w.id}`] as const,
                to: [instance(w.to), `in:${w.id}`] as const,
                type: w.kind,
                dashed: w.kind === 'norule',
                ...(w.kind === 'inside'
                    ? {}
                    : { label: w.kind === 'norule' ? t('graph.plan.labelNoRule', { ports }) : ports }),
                summary: [
                    w.flow.name,
                    ports,
                    w.kind === 'norule' ? t('graph.plan.norule') : rules.map((r) => r.name).join(', '),
                ]
                    .filter((v) => v)
                    .join(' · '),
                details: {
                    kind: t(`graph.plan.kind.${w.kind}`),
                    title: w.flow.name,
                    rows: [
                        [
                            t('graph.flow.from'),
                            `${w.flow.from.name} · ${segments.find((s) => s.id === w.from.seg)?.name ?? t('graph.plan.external')}`,
                        ],
                        [
                            t('graph.flow.to'),
                            `${w.flow.to.name} · ${segments.find((s) => s.id === w.to.seg)?.name ?? t('graph.plan.external')}`,
                        ],
                        [t('graph.data.protocol'), [w.flow.protocol, w.flow.ports].filter((v) => v).join(' · ') || '–'],
                        ...(w.kind === 'inside'
                            ? []
                            : [
                                  [
                                      t('graph.plan.rule'),
                                      rules.length
                                          ? rules
                                                .map((r) => `${r.name} (${firewall.get(r.firewall) ?? r.firewall})`)
                                                .join(', ')
                                          : t('graph.plan.none'),
                                  ] as [string, string],
                              ]),
                        ...(w.flow.intoHigherTrust && w.kind !== 'inside'
                            ? [[t('graph.plan.direction'), t('graph.plan.higher')] as [string, string]]
                            : []),
                    ],
                    links: [{ label: t('graph.data.open'), href: `#/interfaces/${w.flow.id}` }],
                },
            } satisfies Edge;
        });
    return { nodes, edges, groups, legend: legend(t) };
}
