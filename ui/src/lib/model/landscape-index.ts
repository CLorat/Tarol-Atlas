// Lookups over a landscape (the prototype's `Index` in check.ts, the part the viewer uses).
import type { Element, Landscape, Trust, Zone } from './types';

export class LandscapeIndex {
    readonly zone = new Map<string, Zone>();
    readonly el = new Map<string, Element>();
    /** Elements by the element they run on ('' for top level). */
    readonly children = new Map<string, Element[]>();

    constructor(readonly l: Landscape) {
        for (const z of l.zones) this.zone.set(z.id, z);
        for (const e of l.elements) {
            this.el.set(e.id, e);
            const k = e.parent ?? '';
            const list = this.children.get(k);
            if (list) list.push(e);
            else this.children.set(k, [e]);
        }
    }

    /** The zone and its parents, innermost first. */
    zoneChain(id: string | undefined): string[] {
        const out: string[] = [];
        let z = id ? this.zone.get(id) : undefined;
        while (z && out.length < 64) {
            out.push(z.id);
            z = z.parent ? this.zone.get(z.parent) : undefined;
        }
        return out;
    }

    /** The element and what it runs on, innermost first. */
    elementChain(id: string): string[] {
        const out: string[] = [];
        let e = this.el.get(id);
        while (e && out.length < 64) {
            out.push(e.id);
            e = e.parent ? this.el.get(e.parent) : undefined;
        }
        return out;
    }

    trustOf(el: Element): Trust | undefined {
        return el.zone ? this.zone.get(el.zone)?.trust : undefined;
    }

    /** A display name for an element or zone id. */
    name(id: string): string {
        return this.el.get(id)?.name ?? this.zone.get(id)?.name ?? id;
    }
}
