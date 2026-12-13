import { describe, expect, it } from 'vitest';
import {
    component,
    deviceLink,
    deviceOffered,
    framework,
    host,
    segment,
    site,
    subsystem,
    system,
    thing,
} from './fixture';
import { deviceItemRows } from './device-items';
import { componentRows, type Snapshot } from './landscape';
import { openingRows } from './openings';
import { impactOf } from './impact';
import { networkGraph } from './map/network-graph';
import { landscapeGraph } from './map/landscape-graph';
import { windowImpacts } from './windows';
import { segmentRows } from './network';

const today = '2026-12-13';
// line 3: the SCADA server on a host in the OT segment polls the PLCs; the loggers write to it; the printers are elsewhere
const s: Snapshot = {
    teams: [],
    people: [],
    subsystems: [],
    reviewCampaigns: [],
    notes: [],
    backups: [],
    systems: [
        system('line', 'Production line 3', 'Live', {
            availability: 'VeryHigh',
            recoveryTime: 'Hour1',
            dataCategories: ['TradeSecrets'],
        }),
        system('printing', 'Printing'),
    ],
    components: [
        { ...component('scada', 'line', 'Service'), host: 'ham' },
        component('spooler', 'printing', 'Service'),
    ],
    frameworks: [
        {
            ...framework('lx', 'Messwerk LX', [
                ['1', '2024-06-30'],
                ['4', '2029-12-31'],
            ]),
            category: 'OperatingSystem',
        },
    ],
    interfaces: [
        { ...deviceOffered('plcs'), id: 'plcs:modbus' },
        { ...deviceOffered('scada', 'opcua', 4840), component: 'scada', device: null, id: 'scada:opcua' },
        { ...deviceOffered('printer', 'ipp', 631), id: 'printer:ipp' },
    ],
    links: [
        deviceLink('scada', 'plcs', 'ReadsWrites', ['plcs']),
        deviceLink('loggers', 'scada', 'Writes', ['loggers'], 'opcua'),
        deviceLink('spooler', 'printer', 'Calls', ['printer'], 'ipp'),
    ],
    accounts: [],
    certificates: [],
    vendors: [],
    hosts: [host('ham', null, 'Active', { site: 'hamburg', segment: 'ot' })],
    sites: [site('hamburg', 'Office'), site('munich', 'Office')],
    siteConnections: [],
    segments: [
        segment('ot', 'Restricted', { name: 'OT line 3', cidrs: ['10.20.40.0/24'] }),
        segment('lan', 'Internal', { name: 'Office LAN', cidrs: ['10.30.30.0/23'] }),
    ],
    clientNetworks: [],
    identityProviders: [],
    signIns: [],
    maintenanceWindows: [],
    regimes: [],
    networkDevices: [],
    haGroups: [],
    deviceConnections: [],
    wirelessNetworks: [],
    devices: [
        thing('plcs', 'Plc', 6, { system: 'line', segment: 'ot', site: 'hamburg' }),
        thing('loggers', 'Sensor', 120, {
            system: 'line',
            segment: 'ot',
            site: 'hamburg',
            firmware: 'lx',
            firmwareVersion: '1',
            patchWindow: 'sat',
        }),
        thing('printer', 'Printer', 1, {
            system: 'printing',
            segment: 'lan',
            site: 'munich',
            siteName: 'Munich office',
            location: 'Floor 2',
        }),
    ],
    retentions: [],
};
const rows = new Map(deviceItemRows(s, today).map((r) => [r.id, r]));

describe('devices (D-62)', () => {
    it('is a single device or a group, with its area', () => {
        expect(rows.get('loggers')).toMatchObject({ quantity: 120, grouped: true, area: 'Ot' });
        expect(rows.get('printer')).toMatchObject({ quantity: 1, grouped: false, area: 'Printing' });
    });

    it("shows its firmware's support, as a host's operating system", () => {
        expect(rows.get('loggers')).toMatchObject({
            firmware: 'Messwerk LX 1',
            support: 'ended',
            endOfSupport: '2024-06-30',
        });
        expect(rows.get('plcs')?.support).toBeNull();
    });

    it('says where it is: site, floor or room, segment and its trust', () => {
        expect(rows.get('printer')).toMatchObject({ site: 'Munich office', location: 'Floor 2', trust: 'Internal' });
    });

    it('lists what reaches it, from which segment, and what it needs', () => {
        expect(rows.get('plcs')?.neededBy).toEqual([
            { label: 'Production line 3/scada', kind: 'ReadsWrites', segment: 'OT line 3' },
        ]);
        expect(rows.get('loggers')?.needs.map((n) => n.label)).toEqual(['Production line 3/scada']);
    });
});

describe('devices as ends of links (D-63)', () => {
    it('inherit protection needs and recovery objectives from what uses them', () => {
        // the printer serves Printing only; the PLCs serve line 3, very highly available, back in an hour
        expect(rows.get('plcs')?.protection.availability.need).toBe('VeryHigh');
        expect(rows.get('plcs')?.recovery.rto?.objective).toBe('Hour1');
        expect(rows.get('printer')?.protection.availability.need).toBe('Normal');
    });

    it('carry data along the links: the SCADA server holds what the loggers write', () => {
        const scada = componentRows(s).find((c) => c.id === 'scada');
        expect(scada?.neededBy.map((n) => n.label)).toEqual(['loggers']);
        expect(rows.get('loggers')?.data.map((d) => d.category)).toEqual(['TradeSecrets']);
    });

    it('are endpoints of the required openings, in their own segment', () => {
        const o = openingRows(s).find((r) => r.to === 'plcs');
        expect(o).toMatchObject({ from: 'ham', toSegment: 'OT line 3', firewall: 'no', port: 502 });
        expect(openingRows(s).find((r) => r.from === 'Printing/spooler' && r.to === 'printer')?.firewall).toBe(
            'unknown',
        );
    });

    it('stop with what they need: the SCADA server down takes the loggers and the PLCs with it', () => {
        const impact = impactOf(s, [{ kind: 'component', id: 'scada' }]);
        expect(impact.components.has('loggers')).toBe(true);
        expect(impact.systems.map((x) => x.name)).toEqual(['Production line 3']);
        // a device of its own: the printer down stops Printing
        expect(impactOf(s, [{ kind: 'device', id: 'printer' }]).systems.map((x) => [x.name, x.how])).toEqual([
            ['Printing', 'down'],
        ]);
        // a segment takes its devices down
        expect(impactOf(s, [{ kind: 'segment', id: 'lan' }]).systems.map((x) => x.name)).toEqual(['Printing']);
    });

    it('go down in the patch window their firmware is updated in', () => {
        expect(windowImpacts({ ...s, maintenanceWindows: [] }).size).toBe(0);
        const w = windowImpacts({
            ...s,
            maintenanceWindows: [{ id: 'sat', name: 'Saturday' } as Snapshot['maintenanceWindows'][number]],
        }).get('sat');
        expect(w?.devices).toEqual(['loggers']);
        expect([...(w?.down ?? [])]).toEqual(['line']);
    });

    it("are drawn in their segment on the network view, a group as one box with its count, and in their system's box", () => {
        const net = networkGraph(s);
        const ot = net.systems.find((x) => x.id === 'ot');
        expect(ot?.components.map((h) => [h.name, h.endDevice?.quantity ?? null])).toEqual([
            ['ham', null],
            ['loggers', 120],
            ['plcs', 6],
        ]);
        expect(net.arrows.map((a) => a.id)).toContain('ham>plcs');
        const line = landscapeGraph(s).systems.find((x) => x.id === 'line');
        expect(line?.components.map((c) => c.name)).toEqual(['loggers', 'plcs', 'scada']);
    });

    it("count in a segment's devices", () => {
        expect(segmentRows(s).find((x) => x.id === 'ot')?.devices).toEqual(['loggers ×120', 'plcs ×6']);
    });
});

describe('devices in subsystems (D-68)', () => {
    const split: Snapshot = {
        ...s,
        subsystems: [subsystem('control', 'line', 'Control')],
        devices: s.devices.map((d) => (d.id === 'plcs' ? { ...d, subsystem: 'control' } : d)),
    };

    it("names its subsystem; one of no subsystem is in its system's core", () => {
        const rows = new Map(deviceItemRows(split, today).map((r) => [r.id, r]));
        expect(rows.get('plcs')).toMatchObject({ subsystem: 'Control', subsystemId: 'control' });
        expect(rows.get('loggers')?.subsystem).toBe('');
    });

    it("is drawn in its subsystem's box on a split system, the rest in the core", () => {
        const line = landscapeGraph(split).systems.find((x) => x.id === 'line');
        const groups = new Map((line?.groups ?? []).map((g) => [g.name, g.components.map((c) => c.name)]));
        expect(groups.get('Control')).toEqual(['plcs']);
        expect(groups.get('(core)')).toEqual(['loggers', 'scada']);
    });
});
