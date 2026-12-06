import { describe, expect, it } from 'vitest';
import { layout, offers, systemConnections } from './connections';
import { component, link, offered, system } from './fixture';
import type { Snapshot } from './landscape';

// Webshop: web → api (https), api → db (sql), api → Payments/pay (https); Warehouse/wms → api (https)
const s: Snapshot = {
    interfaces: [
        offered('api', 'https'),
        offered('api', 'metrics'),
        { ...offered('db', 'sql'), protocol: 'PostgreSQL', port: 5432 },
        offered('pay', 'https'),
        offered('pay', 'admin'),
        offered('wms', 'https'),
    ],
    reported: [],
    accounts: [],
    certificates: [],
    vendors: [],
    systems: [system('shop', 'Webshop'), system('wh', 'Warehouse'), system('pays', 'Payments')],
    components: [
        component('web', 'shop', 'Webapp'),
        component('api', 'shop', 'Service'),
        component('db', 'shop', 'Database'),
        component('pay', 'pays', 'External'),
        component('wms', 'wh', 'Service'),
        component('old', 'shop', 'Service', [], 'Decommissioned'),
    ],
    frameworks: [],
    links: [
        link('web', 'api', 'Calls', 'Active', 'https'),
        link('api', 'db', 'ReadsWrites', 'Active', 'sql'),
        link('api', 'pay', 'Calls', 'Active', 'https'),
        link('wms', 'api', 'Calls', 'Active', 'https'),
        link('old', 'db', 'Reads', 'Active', 'sql'),
        { ...link('web', 'db', 'Reads', 'Removed', 'sql'), id: 'removed' },
    ],
};

describe("a system's connections", () => {
    const c = systemConnections(s, 'shop');
    const box = (id: string) => c.boxes.find((b) => b.id === id);

    it('places callers of other systems left, its own components in layers, the targets of other systems right', () => {
        expect(c.boxes.map((b) => [b.id, b.column, b.own])).toEqual([
            ['wms', 0, false],
            ['old', 1, true],
            ['web', 1, true],
            ['api', 2, true],
            ['db', 3, true],
            ['pay', 4, false],
        ]);
        expect(box('api')?.x).toBe(layout.padding + 2 * (layout.boxWidth + layout.columnGap));
    });

    it("shows every active interface of its own components, only the reached ones of another system's", () => {
        expect(box('api')?.points.map((p) => [p.name, p.offers, p.used])).toEqual([
            ['https', 'HTTPS 443/TCP', true],
            ['metrics', 'HTTPS 443/TCP', false],
        ]);
        expect(box('pay')?.points.map((p) => p.name)).toEqual(['https']);
        expect(box('wms')?.points).toEqual([]);
    });

    it('attaches each active link between active components to its interface, nothing else', () => {
        expect(c.wires.map((w) => `${w.source}>${w.target}:${w.point}`).sort()).toEqual([
            'api>db:db:sql',
            'api>pay:pay:https',
            'web>api:api:https',
            'wms>api:api:https',
        ]);
        const api = box('api');
        const toApi = c.wires.find((w) => w.source === 'web');
        // the line ends on the target's left edge, at the row of the interface
        expect(toApi?.to).toEqual({ x: api?.x, y: (api?.y ?? 0) + layout.header + 0.5 * layout.pointRow });
        expect(toApi?.from.x).toBe((box('web')?.x ?? 0) + layout.boxWidth);
    });

    it('runs a line that skips a column in a lane above the boxes, a line to the next column straight', () => {
        // wms (column 0) → api (2) skips web's column, api (2) → pay (4) db's; one lane each, by their names
        expect(c.wires.filter((w) => w.lane).map((w) => [`${w.source}>${w.target}`, w.lane?.y])).toEqual([
            ['wms>api', layout.padding],
            ['api>pay', layout.padding + layout.lane],
        ]);
        const toPay = c.wires.find((w) => w.target === 'pay');
        expect(toPay?.lane?.x1).toBe((box('api')?.x ?? 0) + layout.boxWidth + layout.columnGap / 2);
        expect(toPay?.lane?.x2).toBe((box('pay')?.x ?? 0) - layout.columnGap / 2);
        expect(c.wires.find((w) => w.source === 'web')?.lane).toBeUndefined();
        // the boxes start under the lanes
        expect(Math.min(...c.boxes.map((b) => b.y))).toBe(layout.padding + 2 * layout.lane);
    });

    it('lists per component what reaches it and what it reaches, at which interface', () => {
        const api = c.components.find((x) => x.id === 'api');
        expect(api?.incoming.map((x) => [x.other.label, x.kind, x.point, x.other.own])).toEqual([
            ['Warehouse/wms', 'Calls', 'https', false],
            ['Webshop/web', 'Calls', 'https', true],
        ]);
        expect(api?.outgoing.map((x) => [x.other.label, x.point, x.offers])).toEqual([
            ['Payments/pay', 'https', 'HTTPS 443/TCP'],
            ['Webshop/db', 'sql', 'PostgreSQL 5432/TCP'],
        ]);
        expect(c.components.map((x) => x.name)).toEqual(['api', 'db', 'old', 'web']);
    });

    it('names what an interface offers without a port too', () => {
        expect(offers({ protocol: 'AMQP', port: null, transport: null })).toBe('AMQP');
        expect(offers({ protocol: 'SMB', port: 445, transport: 'Tcp' })).toBe('SMB 445/TCP');
    });
});
