import { describe, expect, it } from 'vitest';
import {
    component,
    device,
    emptySnapshot,
    host,
    hostId,
    identityProvider,
    segment,
    site,
    system,
    vendor,
    wireless,
} from './fixture';
import type { Snapshot } from './landscape';
import { wirelessRows } from './wireless';

const on = (c: ReturnType<typeof component>, h: string): ReturnType<typeof component> => ({ ...c, host: hostId(h) });
// the ERP is very high on confidentiality; the warehouse is normal
const s: Snapshot = {
    ...emptySnapshot,
    systems: [{ ...system('erp', 'ERP'), confidentiality: 'VeryHigh' }, system('wms', 'Warehouse')],
    components: [
        on(component('erp-db', 'erp', 'Database'), 'db-01'),
        on(component('wms-app', 'wms', 'Service'), 'app-01'),
        on(component('wms-old', 'wms', 'Service', [], 'Decommissioned'), 'app-01'),
    ],
    frameworks: [],
    interfaces: [],
    links: [],
    accounts: [],
    certificates: [],
    vendors: [vendor('cisco', ['Maker'], { name: 'Cisco' })],
    hosts: [
        { ...host('db-01'), segment: 'data' },
        { ...host('app-01'), segment: 'app' },
    ],
    sites: [site('fra', 'DataCentre', { name: 'Frankfurt' }), site('ham', 'Office', { name: 'Hamburg' })],
    siteConnections: [],
    segments: [
        segment('data', 'Restricted', { name: 'Data' }),
        segment('app', 'Internal', { name: 'App' }),
        segment('wlan', 'Internal', { name: 'Corporate WLAN' }),
        segment('guest', 'Untrusted', { name: 'Guest WLAN' }),
    ],
    clientNetworks: [],
    identityProviders: [identityProvider('entra', 'EntraId', { name: 'Entra ID' })],
    signIns: [],
    maintenanceWindows: [],
    regimes: [],
    networkDevices: [device('wlc-1', 'WirelessController')],
    deviceConnections: [],
    wirelessNetworks: [
        wireless(
            'Corp',
            'Wpa3Enterprise',
            'wlan',
            { segments: ['data'], systems: ['wms'] },
            { identityProvider: 'entra', sites: ['ham', 'fra'], controller: 'wlc-1' },
        ),
        wireless('Guest', 'OpenCaptivePortal', 'guest', {}, { purpose: 'Guest', cloudController: 'cisco' }),
        wireless('IoT', 'Wpa2Personal', 'wlan', { systems: ['wms'] }, { purpose: 'Iot' }),
        wireless('Old', 'Wpa2Personal', 'wlan', { systems: ['erp'] }, { state: 'Retired' }),
    ],
    haGroups: [],
    devices: [],
    retentions: [],
    teams: [],
    people: [],
    notes: [],
    backups: [],
    subsystems: [],
};

describe('wireless networks (D-41)', () => {
    const rows = new Map(wirelessRows(s).map((r) => [r.ssid, r]));

    it('names its identity provider, segment, sites and controller', () => {
        expect(rows.get('Corp')).toMatchObject({
            access: 'enterprise',
            identityProvider: 'Entra ID',
            identityProviderId: 'entra',
            segment: 'Corporate WLAN',
            sites: ['Frankfurt', 'Hamburg'],
            controller: 'wlc-1',
        });
        // a cloud vendor controls it
        expect(rows.get('Guest')?.controller).toBe('Cisco');
        expect(rows.get('IoT')?.controller).toBe('');
    });

    it('marks a shared password and an open network', () => {
        expect(rows.get('IoT')?.access).toBe('shared');
        expect(rows.get('Guest')?.access).toBe('open');
    });

    it('reaches what a client network would, with the highest need there', () => {
        expect(rows.get('Corp')).toMatchObject({
            reachesSegments: ['Data'],
            reachesSystems: ['Warehouse'],
            systems: ['ERP', 'Warehouse'],
            highest: 'VeryHigh',
            veryHigh: ['ERP/erp-db'],
        });
        expect(rows.get('IoT')).toMatchObject({ systems: ['Warehouse'], highest: 'Normal', veryHigh: [] });
        // the guest network reaches nothing inside
        expect(rows.get('Guest')).toMatchObject({ systems: [], highest: null });
        // a retired one reaches nothing
        expect(rows.get('Old')).toMatchObject({ systems: [], highest: null });
    });
});
