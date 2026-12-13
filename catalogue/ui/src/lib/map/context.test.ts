import ELK from 'elkjs/lib/elk.bundled.js';
import { describe, expect, it } from 'vitest';
import { component, link, offered, system } from '../fixture';
import type { Snapshot } from '../landscape';
import { offers, systemContext } from './context';
import { layOut, PORT_SIZE, portId } from './elk-layout';

// Webshop: web → api (https), api → db (sql), api → Payments/pay (https); Warehouse/wms → api (https)
const s: Snapshot = {
    teams: [],
    people: [],
    reviewCampaigns: [],
    interfaces: [
        offered('api', 'https'),
        offered('api', 'metrics'),
        { ...offered('db', 'sql'), protocol: 'PostgreSQL', port: 5432 },
        offered('pay', 'https'),
        offered('pay', 'admin'),
        offered('wms', 'https'),
    ],
    accounts: [],
    certificates: [],
    vendors: [],
    sites: [],
    siteConnections: [],
    clientNetworks: [],
    identityProviders: [],
    signIns: [],
    maintenanceWindows: [],
    notes: [],
    backups: [],
    regimes: [],
    networkDevices: [],
    deviceConnections: [],
    wirelessNetworks: [],
    haGroups: [],
    devices: [],
    subsystems: [],
    retentions: [],
    segments: [],
    hosts: [],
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

describe("a system's context (V2)", () => {
    const c = systemContext(s, 'shop');
    const boxes = c.graph.systems.flatMap((x) => x.components);
    const box = (id: string) => boxes.find((b) => b.id === id);

    it('draws the system first with its active components, then the other systems with the components involved', () => {
        expect(c.graph.systems.map((x) => [x.id, x.components.map((m) => m.id)])).toEqual([
            ['shop', ['api', 'db', 'web']],
            ['pays', ['pay']],
            ['wh', ['wms']],
        ]);
    });

    it("shows every active interface of its own components as a port, only the reached ones of another system's", () => {
        expect(box('api')?.ports?.map((p) => [p.name, p.offers, p.used])).toEqual([
            ['https', 'HTTPS 443/TCP', true],
            ['metrics', 'HTTPS 443/TCP', false],
        ]);
        expect(box('pay')?.ports?.map((p) => p.name)).toEqual(['https']);
        expect(box('wms')?.ports).toEqual([]);
    });

    it('draws each active link between active components as an arrow to its interface, nothing else', () => {
        expect(c.graph.arrows.map((a) => `${a.source}>${a.target}:${a.port ?? ''}`).sort()).toEqual([
            'api>db:db:sql',
            'api>pay:pay:https',
            'web>api:api:https',
            'wms>api:api:https',
        ]);
    });

    it("lets ELK end an arrow at the target's port, on the box's left edge", async () => {
        const p = await layOut(c.graph, new ELK());
        const api = p.boxes.get('api');
        const port = p.boxes.get(portId('api:https'));
        expect(api && port).toBeTruthy();
        // the port sits on the left edge, below the name and kind
        expect(port?.x).toBe((api?.x ?? 0) - PORT_SIZE / 2);
        expect(port?.y).toBeGreaterThan((api?.y ?? 0) + 40);
        // the arrow from web ends at the port's left side, at its middle
        const d = p.paths.get(c.graph.arrows.find((a) => a.source === 'web')?.id ?? '') ?? '';
        const end = /L\s*([\d.-]+)[ ,]([\d.-]+)\s*$/.exec(d);
        expect(Number(end?.[1])).toBeCloseTo(port?.x ?? 0, 0);
        expect(Number(end?.[2])).toBeCloseTo((port?.y ?? 0) + PORT_SIZE / 2, 0);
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
