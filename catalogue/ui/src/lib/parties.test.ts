import { describe, expect, it } from 'vitest';
import { account, certificate, component, link, system, vendor, vendorId } from './fixture';
import type { Snapshot } from './landscape';
import { accountRows, certificateRows, noticeBy, vendorRows } from './parties';

const today = '2026-12-05';
const base: Snapshot = {
    teams: [],
    people: [],
    reviewCampaigns: [],
    interfaces: [],
    systems: [
        { ...system('shop', 'Webshop'), confidentiality: 'High' },
        system('erp', 'ERP'),
        system('old', 'Intranet', 'Retired'),
    ],
    components: [
        component('web', 'shop', 'Webapp'),
        component('api', 'shop', 'Service'),
        component('db', 'shop', 'Database'),
        component('core', 'erp', 'Service'),
        component('pay', 'shop', 'External'),
    ],
    frameworks: [],
    links: [
        { ...link('api', 'db', 'ReadsWrites'), authentication: 'ServiceAccount', account: 'svc-api' },
        { ...link('core', 'api', 'Calls'), authentication: 'ApiAccount', account: 'erp-key' },
        link('web', 'api', 'Calls'),
        { ...link('api', 'pay', 'Calls'), authentication: 'ApiAccount', account: 'pay-key' },
    ],
    accounts: [account('svc-api', 'shop'), account('erp-key', 'erp', 'Api'), account('pay-key', 'shop', 'Api')],
    certificates: [certificate('shop.example', '2027-06-01', ['web'])],
    vendors: [vendor('payco', ['SaasProvider'], { dpa: true })],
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
};
const clean: Snapshot = {
    ...base,
    components: base.components.map((c) => (c.id === 'pay' ? { ...c, vendor: vendorId('payco') } : c)),
};
const with_ = (more: Partial<Snapshot>): Snapshot => ({ ...clean, ...more });

describe('accounts', () => {
    it('lists what uses an account and when it is due', () => {
        const rows = accountRows(
            with_({ accounts: [account('svc-api', 'shop', 'Service', { rotationDays: 30, rotatedOn: '2026-11-20' })] }),
        );
        expect(rows.map((r) => [r.name, r.system, r.rotationDue, r.usedBy])).toEqual([
            ['svc-api', 'Webshop', '2026-12-20', ['Webshop/api → Webshop/db']],
        ]);
    });
});

describe('certificates', () => {
    it('lists where a certificate is installed and how many days are left', () => {
        const [row] = certificateRows(clean, today);
        expect([row?.installedOn, row?.systems, row?.daysLeft]).toEqual([['Webshop/web'], ['Webshop'], 178]);
    });
});

describe('vendors', () => {
    it('computes the notice date like the prototype: days, weeks, calendar months and years', () => {
        expect(['30d', '2w', '3m', '1y', 'soon'].map((n) => noticeBy('2027-05-31', n))).toEqual([
            '2027-05-01',
            '2027-05-17',
            '2027-02-28',
            '2026-05-31',
            null,
        ]);
        expect([noticeBy('2028-02-29', '1y'), noticeBy('2027-01-15', '2m'), noticeBy('2027-06-30', '4m')]).toEqual([
            '2027-02-28',
            '2026-11-15',
            '2027-02-28',
        ]);
    });

    it("lists what a vendor makes and supports from the list's rollups, components by system", () => {
        // the server collects the names of systems not retired and the ids of active components (model/vendor.tarol)
        const s = with_({
            vendors: [
                vendor('payco', ['SaasProvider'], { makesSystems: ['ERP'], makesComponents: ['pay'], supports: [] }),
            ],
        });
        expect(vendorRows(s).map((v) => [v.name, v.makes, v.supports])).toEqual([
            ['payco', ['ERP', 'Webshop/pay'], []],
        ]);
    });
});
