// A system's context (ADR-005 §3 V2, D-18): its active components with the interfaces they offer as ports, and the other
// systems' components that reach it or that it reaches, in their systems, each link ending at the interface it reaches;
// and the same per component as a list under the picture. Pure and deterministic; ELK lays it out (elk-layout.ts).
// Replaces connections.ts, whose own column layout is gone (M5).
import type { InterfacesRow, LinkKind } from '../api';
import { componentRows, type Snapshot } from '../landscape';
import type { LandscapeGraph, MapComponent, MapPort, MapSystem } from './landscape-graph';

/** One connection as the list names it. */
export interface Connection {
    readonly link: string;
    readonly kind: LinkKind;
    /** The other end. */
    readonly other: { readonly id: string; readonly label: string; readonly systemId: string; readonly own: boolean };
    /** The interface it attaches to (on the target) and what it offers. */
    readonly point: string;
    readonly offers: string;
}

export interface ComponentConnections {
    readonly id: string;
    readonly name: string;
    readonly points: readonly MapPort[];
    /** What reaches it, at which of its interfaces. */
    readonly incoming: readonly Connection[];
    /** What it reaches, at which interface. */
    readonly outgoing: readonly Connection[];
}

export interface SystemContext {
    /** The picture: this system first, then the others by name. */
    readonly graph: LandscapeGraph;
    /** This system's components by name, with their connections. */
    readonly components: readonly ComponentConnections[];
}

const byText = (a: string, b: string): number => a.localeCompare(b, 'en');

/** `HTTPS 443/TCP`, `AMQP`. */
export function offers(i: Pick<InterfacesRow, 'protocol' | 'port' | 'transport'>): string {
    if (i.port == null) return i.protocol;
    return `${i.protocol} ${String(i.port)}${i.transport ? `/${i.transport.toUpperCase()}` : ''}`;
}

/** The context of system `id` in the snapshot. */
export function systemContext(s: Snapshot, id: string): SystemContext {
    const components = new Map(s.components.map((c) => [c.id, c]));
    const rows = new Map(componentRows(s).map((c) => [c.id, c]));
    const systems = new Map(s.systems.map((x) => [x.id, x]));
    const interfaces = new Map(s.interfaces.map((i) => [i.id, i]));
    const own = s.components.filter((c) => c.system === id);
    const mine = new Set(own.map((c) => c.id));
    // active links between active components, with an end in this system
    const links = s.links.filter(
        (l) =>
            l.state === 'Active' &&
            components.get(l.source)?.state === 'Active' &&
            components.get(l.target)?.state === 'Active' &&
            (mine.has(l.source) || mine.has(l.target)),
    );
    const reached = new Set(links.map((l) => l.interface));
    const port = (i: InterfacesRow): MapPort => ({
        id: i.id,
        name: i.name,
        offers: offers(i),
        used: reached.has(i.id),
    });
    const portsOf = (component: string, all: boolean): MapPort[] =>
        s.interfaces
            .filter((i) => i.component === component && i.state === 'Active' && (all || reached.has(i.id)))
            .sort((a, b) => byText(a.name, b.name))
            .map(port);
    const label = (c: string): string => {
        const x = components.get(c);
        return x ? `${systems.get(x.system)?.name ?? x.system}/${x.name}` : c;
    };

    // the picture: this system's active components with every active interface, the others' with the reached ones
    const box = (c: string, all: boolean): MapComponent | undefined => {
        const r = rows.get(c);
        return r
            ? {
                  id: r.id,
                  name: r.name,
                  kind: r.kind,
                  system: r.systemId,
                  confidentiality: r.protection.confidentiality.need,
                  integrity: r.protection.integrity.need,
                  availability: r.protection.availability.need,
                  ports: portsOf(r.id, all),
              }
            : undefined;
    };
    const others = new Set(links.flatMap((l) => [l.source, l.target]).filter((c) => !mine.has(c)));
    const container = (systemId: string, members: readonly MapComponent[]): MapSystem | undefined => {
        const x = systems.get(systemId);
        return x
            ? {
                  id: x.id,
                  name: x.name,
                  state: x.state,
                  confidentiality: x.confidentiality,
                  integrity: x.integrity,
                  availability: x.availability,
                  total: s.components.filter((c) => c.system === x.id && c.state === 'Active').length,
                  collapsed: false,
                  components: [...members].sort((a, b) => byText(a.name, b.name)),
              }
            : undefined;
    };
    const ownBoxes = own.filter((c) => c.state === 'Active').flatMap((c) => box(c.id, true) ?? []);
    const otherBoxes = [...others].flatMap((c) => box(c, false) ?? []);
    const otherSystems = [...new Set(otherBoxes.map((c) => c.system))]
        .flatMap(
            (x) =>
                container(
                    x,
                    otherBoxes.filter((c) => c.system === x),
                ) ?? [],
        )
        .sort((a, b) => byText(a.name, b.name));
    const graph: LandscapeGraph = {
        systems: [container(id, ownBoxes) ?? [], otherSystems].flat(),
        arrows: links
            .map((l) => ({
                id: l.id,
                source: l.source,
                target: l.target,
                port: l.interface,
                links: [
                    {
                        id: l.id,
                        source: components.get(l.source)?.name ?? l.source,
                        target: components.get(l.target)?.name ?? l.target,
                        kind: l.kind,
                    },
                ],
            }))
            .sort((a, b) => byText(`${label(a.source)}>${label(a.target)}`, `${label(b.source)}>${label(b.target)}`)),
    };

    const connection = (l: (typeof links)[number], other: string): Connection => {
        const i = interfaces.get(l.interface);
        const o = components.get(other);
        return {
            link: l.id,
            kind: l.kind,
            other: { id: other, label: label(other), systemId: o?.system ?? '', own: mine.has(other) },
            point: i?.name ?? l.interfaceName ?? '',
            offers: i ? offers(i) : '',
        };
    };
    const byOther = (a: Connection, b: Connection): number =>
        byText(`${a.other.label} ${a.point}`, `${b.other.label} ${b.point}`);
    return {
        graph,
        components: [...own]
            .sort((a, b) => byText(a.name, b.name))
            .map((c) => ({
                id: c.id,
                name: c.name,
                points: portsOf(c.id, true),
                incoming: links
                    .filter((l) => l.target === c.id)
                    .map((l) => connection(l, l.source))
                    .sort(byOther),
                outgoing: links
                    .filter((l) => l.source === c.id)
                    .map((l) => connection(l, l.target))
                    .sort(byOther),
            })),
    };
}
