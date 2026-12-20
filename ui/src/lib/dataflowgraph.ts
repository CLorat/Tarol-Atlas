// Application and data flow as graphs (D-103, graph-views.md §2.3): the interfaces between applications, data stores,
// devices and external systems (D-27) with the data categories they carry. Two views of the same interfaces, as the owner
// chose both: A, every component in its technical system's frame, left to right along the interfaces, each interface a pin
// on both ends (the protocol where it comes in, the data where it goes out), edges in the colour of the data they carry;
// and B, one lane per data category, the way that data takes from component to component (easy to follow, but a component
// shows in each lane it handles and nothing else). Pure, so it is tested without a server.
import type {
    ApplicationsRow,
    DataCategoriesRow,
    DataStoresRow,
    DevicesRow,
    InterfacesRow,
    TechnicalSystemsRow,
} from './api';
import type { Texts } from './processgraph';
import type { Details, Edge, Group, LegendEntry, Node, Pin, Scene } from './graph/scene';

type Interface = Pick<
    InterfacesRow,
    | 'id'
    | 'name'
    | 'kind'
    | 'fromDevice'
    | 'fromApplication'
    | 'fromDataStore'
    | 'fromExternal'
    | 'toDevice'
    | 'toApplication'
    | 'toDataStore'
    | 'toExternal'
    | 'protocol'
    | 'ports'
    | 'data'
    | 'frequency'
    | 'state'
>;

export interface DataflowInput {
    readonly interfaces: readonly Interface[];
    readonly applications: readonly Pick<ApplicationsRow, 'id' | 'name' | 'system' | 'hosts' | 'state'>[];
    readonly stores: readonly Pick<DataStoresRow, 'id' | 'name' | 'system' | 'kind' | 'hosts' | 'state'>[];
    readonly devices: readonly Pick<DevicesRow, 'id' | 'name' | 'system' | 'kind' | 'state'>[];
    readonly categories: readonly Pick<DataCategoriesRow, 'id' | 'name' | 'personal' | 'subjects'>[];
    readonly systems: readonly Pick<TechnicalSystemsRow, 'id' | 'name' | 'parent'>[];
}

/** A component: an application, a data store, a device, or an external system (by its name, `ext:<name>`). */
interface Component {
    readonly id: string;
    readonly name: string;
    readonly what: 'application' | 'store' | 'device' | 'external';
    readonly kind: string;
    readonly system: string | null;
}

const src = (i: Interface): string =>
    i.fromApplication ?? i.fromDataStore ?? i.fromDevice ?? (i.fromExternal === null ? '' : `ext:${i.fromExternal}`);
const dst = (i: Interface): string =>
    i.toApplication ?? i.toDataStore ?? i.toDevice ?? (i.toExternal === null ? '' : `ext:${i.toExternal}`);
const manual = (i: Interface): boolean => i.kind !== 'Automatic';

/** The palette for the data categories, in the order they are listed; past eight, it starts over. */
export const categoryType = (index: number): string => `cat${index % 8}`;

function components(input: DataflowInput, live: readonly Interface[]): Map<string, Component> {
    const all = new Map<string, Component>();
    for (const a of input.applications)
        all.set(a.id, { id: a.id, name: a.name, what: 'application', kind: '', system: a.system });
    for (const s of input.stores)
        all.set(s.id, { id: s.id, name: s.name, what: 'store', kind: s.kind, system: s.system });
    for (const d of input.devices)
        all.set(d.id, { id: d.id, name: d.name, what: 'device', kind: d.kind, system: d.system });
    for (const i of live)
        for (const e of [src(i), dst(i)])
            if (e.startsWith('ext:') && !all.has(e))
                all.set(e, { id: e, name: e.slice(4), what: 'external', kind: '', system: null });
    return all;
}

/** A system's top-level system: a part belongs in its whole's frame. */
function topOf(input: DataflowInput): (system: string | null) => string | null {
    const parent = new Map(input.systems.map((s) => [s.id, s.parent]));
    return (system) => {
        let s = system;
        for (let i = 0; s !== null && i < 20; i++) {
            const p = parent.get(s) ?? null;
            if (p === null) return s;
            s = p;
        }
        return s;
    };
}

/** Each component's column: the longest way to it along the interfaces (a cycle is cut where the walk meets it again). */
export function columns(ids: readonly string[], live: readonly Interface[]): Map<string, number> {
    const col = new Map(ids.map((id) => [id, 0]));
    for (let changed = true, i = 0; changed && i <= ids.length; i++) {
        changed = false;
        for (const f of live) {
            const c = (col.get(src(f)) ?? 0) + 1;
            if (c > (col.get(dst(f)) ?? 0) && c <= ids.length) {
                col.set(dst(f), c);
                changed = true;
            }
        }
    }
    return col;
}

interface Ctx {
    readonly t: Texts;
    readonly live: readonly Interface[];
    readonly all: Map<string, Component>;
    readonly category: Map<string, DataflowInput['categories'][number]>;
    readonly typeOf: (i: Interface) => string;
    readonly systemName: Map<string, string>;
}

function context(input: DataflowInput, t: Texts): Ctx {
    const live = input.interfaces.filter((i) => i.state === 'Active' && src(i) !== '' && dst(i) !== '');
    const index = new Map(input.categories.map((c, k) => [c.id, k]));
    return {
        t,
        live,
        all: components(input, live),
        category: new Map(input.categories.map((c) => [c.id, c])),
        typeOf: (i) => {
            const first = i.data[0];
            return first === undefined ? 'handover' : categoryType(index.get(first) ?? 0);
        },
        systemName: new Map(input.systems.map((s) => [s.id, s.name])),
    };
}

const hrefOf = (c: Component): string | null =>
    c.what === 'application'
        ? `#/applications/${c.id}`
        : c.what === 'store'
          ? `#/data-stores/${c.id}`
          : c.what === 'device'
            ? `#/devices/${c.id}`
            : null;
const kindOf = (t: Texts, c: Component): string =>
    c.what === 'application'
        ? t('graph.data.application')
        : c.what === 'store'
          ? t(`enum.StoreKind.${c.kind}`)
          : c.what === 'device'
            ? t(`enum.DeviceKind.${c.kind}`)
            : t('graph.data.external');
const toneOf = (c: Component): string =>
    c.what === 'application' ? 'flow' : c.what === 'store' ? 'storage' : c.what === 'device' ? 'vendor' : 'party';

function interfaceDetails(c: Ctx, i: Interface): Details {
    const t = c.t;
    const data = i.data.map((d) => {
        const cat = c.category.get(d);
        if (!cat) return d;
        return cat.personal
            ? t('graph.data.personalOf', {
                  name: cat.name,
                  subjects: cat.subjects.map((s) => t(`enum.DataSubject.${s}`)).join(', '),
              })
            : cat.name;
    });
    return {
        kind: t(`enum.TransferKind.${i.kind}`),
        title: i.name,
        rows: [
            [t('graph.flow.from'), c.all.get(src(i))?.name ?? '–'],
            [t('graph.flow.to'), c.all.get(dst(i))?.name ?? '–'],
            [t('graph.data.protocol'), [i.protocol, i.ports].filter((v) => v).join(' · ') || '–'],
            [t('graph.data.data'), data.join('; ') || '–'],
            ...(i.frequency === null
                ? []
                : [[t('graph.data.often'), t(`enum.TransferFrequency.${i.frequency}`)] as [string, string]]),
        ],
        links: [{ label: t('graph.data.open'), href: `#/interfaces/${i.id}` }],
    };
}

function legend(c: Ctx, input: DataflowInput): LegendEntry[] {
    const used = new Set(c.live.flatMap((i) => i.data.slice(0, 1)));
    return input.categories
        .map((cat, k) => ({ cat, k }))
        .filter(({ cat }) => used.has(cat.id))
        .map(({ cat, k }) => ({
            type: categoryType(k),
            label: cat.personal ? c.t('graph.data.personal', { name: cat.name }) : cat.name,
        }));
}

const W = 240,
    HEAD = 50,
    ROW = 18,
    GAP = 120,
    FRAME_PAD = 40;
const pinAt = (row: number): number => HEAD + row * ROW + 9;

/** Option A: the components in their technical systems' frames, left to right along the interfaces. */
export function systemsView(input: DataflowInput, t: Texts): Scene {
    const c = context(input, t);
    const top = topOf(input);
    const ids = [...new Set(c.live.flatMap((i) => [src(i), dst(i)]))].filter((id) => c.all.has(id));
    const col = columns(ids, c.live);
    const maxCol = Math.max(0, ...col.values());
    const frameOf = (id: string): string => {
        const comp = c.all.get(id);
        return comp?.what === 'external' ? 'outside' : (top(comp?.system ?? null) ?? 'none');
    };
    // the frames: the busiest first, the outside last and at the right, beside the first frame
    const frames = [...new Set(ids.map(frameOf))].sort((a, b) =>
        a === 'outside'
            ? 1
            : b === 'outside'
              ? -1
              : ids.filter((i) => frameOf(i) === b).length - ids.filter((i) => frameOf(i) === a).length ||
                (c.systemName.get(a) ?? a).localeCompare(c.systemName.get(b) ?? b),
    );
    const colX = (k: number): number => k * (W + GAP);
    const nodes: Node[] = [],
        groups: Group[] = [];
    const at = new Map<string, Node>();
    let y = 0;
    for (const f of frames) {
        const outside = f === 'outside';
        const top0 = outside ? 0 : y;
        const members = ids
            .filter((i) => frameOf(i) === f)
            .sort(
                (a, b) =>
                    (col.get(a) ?? 0) - (col.get(b) ?? 0) ||
                    (c.all.get(a)?.name ?? a).localeCompare(c.all.get(b)?.name ?? b),
            );
        const bottomOf = new Map<number, number>();
        let bottom = top0 + FRAME_PAD;
        for (const id of members) {
            const comp = c.all.get(id);
            if (!comp) continue;
            const k = outside ? maxCol + 1 : (col.get(id) ?? 0);
            const ins = c.live.filter((i) => dst(i) === id),
                outs = c.live.filter((i) => src(i) === id);
            const pins: Pin[] = [];
            let row = 0;
            for (const i of ins)
                pins.push({
                    id: `in:${i.id}`,
                    label: manual(i)
                        ? t(`graph.data.manual.${i.kind}`)
                        : [i.protocol, i.ports].filter((v) => v).join(' · '),
                    side: 'left',
                    at: pinAt(row++),
                    type: c.typeOf(i),
                });
            for (const i of outs)
                pins.push({
                    id: `out:${i.id}`,
                    label: i.data.map((d) => c.category.get(d)?.name ?? d).join(', '),
                    side: 'right',
                    at: pinAt(row++),
                    type: c.typeOf(i),
                });
            // level with what feeds it in this frame: its first input at the height of that interface's output
            let want = top0 + FRAME_PAD;
            for (const i of ins) {
                const from = at.get(src(i));
                const fp = from?.pins.find((q) => q.id === `out:${i.id}`);
                const tp = pins.find((q) => q.id === `in:${i.id}`);
                if (from && fp && tp && frameOf(src(i)) === f) want = Math.max(want, from.y + fp.at - tp.at);
            }
            const ny = Math.max(want, bottomOf.get(k) ?? top0 + FRAME_PAD);
            const system = comp.system === null ? null : (c.systemName.get(comp.system) ?? null);
            const n: Node = {
                id,
                x: colX(k),
                y: ny,
                w: W,
                h: pinAt(Math.max(row, 1) - 1) + 13,
                kind: kindOf(t, comp),
                title: comp.name,
                sub: system ?? (comp.what === 'external' ? t('graph.data.outside') : ''),
                href: hrefOf(comp),
                pins,
                tone: toneOf(comp),
                details: {
                    kind: kindOf(t, comp),
                    title: comp.name,
                    rows: [
                        [t('graph.data.system'), system ?? '–'],
                        [t('graph.data.interfaces'), String(ins.length + outs.length)],
                    ],
                    links:
                        hrefOf(comp) === null
                            ? []
                            : [{ label: t('graph.open', { name: comp.name }), href: hrefOf(comp) ?? '' }],
                },
            };
            nodes.push(n);
            at.set(id, n);
            bottomOf.set(k, ny + n.h + 18);
            bottom = Math.max(bottom, ny + n.h);
        }
        const xs = members.flatMap((m) => {
            const n = at.get(m);
            return n ? [n.x] : [];
        });
        const x0 = Math.min(...xs) - 20,
            x1 = Math.max(...xs) + W + 20;
        groups.push({
            id: `frame:${f}`,
            x: x0,
            y: top0,
            w: x1 - x0,
            h: bottom - top0 + 20,
            title: outside
                ? t('graph.data.outsideFrame')
                : t('graph.data.frame', { name: c.systemName.get(f) ?? t('graph.data.noSystem') }),
            tone: outside ? 'party' : 'switch',
        });
        if (!outside) y = bottom + 20 + 40;
    }
    const edges: Edge[] = c.live
        .filter((i) => at.has(src(i)) && at.has(dst(i)))
        .map((i) => ({
            id: `if:${i.id}`,
            from: [src(i), `out:${i.id}`] as const,
            to: [dst(i), `in:${i.id}`] as const,
            type: c.typeOf(i),
            dashed: manual(i),
            route: (at.get(dst(i))?.x ?? 0) > (at.get(src(i))?.x ?? 0) ? ('curve' as const) : ('loop' as const),
            summary: [
                i.name,
                [i.protocol, i.ports].filter((v) => v).join(' · '),
                i.data.map((d) => c.category.get(d)?.name ?? d).join(', '),
            ]
                .filter((v) => v)
                .join(' · '),
            details: interfaceDetails(c, i),
        }));
    return { nodes, edges, groups, legend: legend(c, input) };
}

/** Option B: one lane per data category, the components that data passes from left to right, each interface an edge. */
export function categoryLanes(input: DataflowInput, t: Texts): Scene {
    const c = context(input, t);
    const ids = [...new Set(c.live.flatMap((i) => [src(i), dst(i)]))].filter((id) => c.all.has(id));
    const col = columns(ids, c.live);
    const nodes: Node[] = [],
        groups: Group[] = [],
        edges: Edge[] = [];
    const SW = 210,
        SH = 44,
        LANE_HEAD = 220,
        SGAP = 110;
    let y = 0;
    input.categories.forEach((cat, k) => {
        const its = c.live.filter((i) => i.data.includes(cat.id));
        if (its.length === 0) return;
        const members = [...new Set(its.flatMap((i) => [src(i), dst(i)]))].sort(
            (a, b) => (col.get(a) ?? 0) - (col.get(b) ?? 0),
        );
        const type = categoryType(k);
        const bottomOf = new Map<number, number>();
        let bottom = y + 14;
        for (const id of members) {
            const comp = c.all.get(id);
            if (!comp) continue;
            const kk = col.get(id) ?? 0;
            const ny = bottomOf.get(kk) ?? y + 14;
            nodes.push({
                id: `${cat.id}|${id}`,
                x: LANE_HEAD + kk * (SW + SGAP),
                y: ny,
                w: SW,
                h: SH,
                kind: kindOf(t, comp),
                title: comp.name,
                href: hrefOf(comp),
                pins: [
                    { id: 'in', label: '', side: 'left', at: SH / 2, type },
                    { id: 'out', label: '', side: 'right', at: SH / 2, type },
                ],
                shape: 'chip',
                tone: type,
            });
            bottomOf.set(kk, ny + SH + 12);
            bottom = Math.max(bottom, ny + SH);
        }
        for (const i of its)
            edges.push({
                id: `${cat.id}|${i.id}`,
                from: [`${cat.id}|${src(i)}`, 'out'],
                to: [`${cat.id}|${dst(i)}`, 'in'],
                type,
                dashed: manual(i),
                label: manual(i) ? t(`graph.data.manual.${i.kind}`) : (i.protocol ?? '').replace(/ \(.*\)$/, ''),
                summary: `${cat.name}: ${i.name}`,
                details: interfaceDetails(c, i),
            });
        const right = Math.max(...nodes.filter((n) => n.id.startsWith(`${cat.id}|`)).map((n) => n.x + n.w)) + 30;
        groups.push({
            id: `lane:${cat.id}`,
            x: 0,
            y,
            w: right,
            h: bottom - y + 14,
            title: cat.name,
            sub: cat.personal
                ? t('graph.data.personalLane', {
                      subjects: cat.subjects.map((s) => t(`enum.DataSubject.${s}`)).join(', '),
                  })
                : t('graph.data.notPersonal'),
            tone: type,
            band: true,
        });
        y = bottom + 14 + 6;
    });
    // the lanes as wide as the widest
    const width = Math.max(0, ...groups.map((g) => g.w));
    return { nodes, edges, groups: groups.map((g) => ({ ...g, w: width })), legend: legend(c, input) };
}
