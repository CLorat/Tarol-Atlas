import { describe, expect, it } from 'vitest';
import { account, certificate, component, link, system, vendor, vendorId } from './fixture';
import type { Snapshot } from './landscape';
import { accountRows, certificateRows, noticeBy, partyFindings, vendorRows } from './parties';

const today = '2026-12-05';
const base: Snapshot = {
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
};
const clean: Snapshot = {
    ...base,
    components: base.components.map((c) => (c.id === 'pay' ? { ...c, vendor: vendorId('payco') } : c)),
};
const codes = (s: Snapshot): string[] =>
    partyFindings(s, today).map(
        (f) =>
            `${f.code} ${f.values['component'] ?? f.values['account'] ?? f.values['certificate'] ?? f.values['vendor'] ?? ''}`,
    );
const with_ = (more: Partial<Snapshot>): Snapshot => ({ ...clean, ...more });

describe('accounts', () => {
    it('has no findings for a clean landscape', () => {
        expect(codes(clean)).toEqual([]);
    });

    it('reports an overdue rotation, an unused account, one shared by systems, a disabled one still used', () => {
        expect(
            codes(
                with_({
                    accounts: [
                        account('svc-api', 'shop', 'Service', { rotationDays: 365, rotatedOn: '2025-10-01' }),
                        account('erp-key', 'erp', 'Api', { state: 'Disabled' }),
                        account('pay-key', 'shop', 'Api', { rotationDays: 365, rotatedOn: '2026-01-01' }),
                        account('spare', null),
                    ],
                }),
            ),
        ).toEqual(['account-rotation-overdue svc-api', 'account-unused spare', 'link-with-disabled-account ERP/core']);
        const shared = with_({
            links: [
                ...clean.links,
                { ...link('core', 'db', 'Reads'), authentication: 'ServiceAccount', account: 'svc-api' },
            ],
        });
        expect(partyFindings(shared, today).map((f) => [f.code, f.values['systems']])).toEqual([
            ['shared-account', 'ERP, Webshop'],
        ]);
    });

    it('reports a link whose authentication does not match its account', () => {
        const mismatch = with_({
            links: clean.links.map((l) =>
                l.account === 'erp-key' ? { ...l, authentication: 'ServiceAccount' as const } : l,
            ),
        });
        expect(codes(mismatch)).toEqual(['account-kind-mismatch ERP/core']);
    });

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
    it('reports expired, expiring (manual: warning, automatic: info) and unused certificates, per system', () => {
        const s = with_({
            certificates: [
                certificate('gone', '2026-11-30', ['web', 'core']),
                certificate('soon', '2026-12-20', ['api']),
                certificate('auto', '2026-12-20', ['db'], { renewal: 'Automatic' }),
                certificate('spare', '2027-12-01', []),
                certificate('ca', '2031-01-01', [], { kind: 'Authority' }),
                certificate('client', '2026-12-10', [], { kind: 'Client' }),
            ],
            accounts: [
                ...clean.accounts,
                account('batch', 'erp', 'Service', { credential: 'Certificate', certificate: 'client' }),
            ],
        });
        expect(
            partyFindings(s, today).map(
                (f) => `${f.code} ${f.severity} ${f.values['certificate'] ?? f.values['account']} ${f.system ?? '-'}`,
            ),
        ).toEqual([
            'account-unused info batch erp',
            'certificate-expired error gone shop',
            'certificate-expired error gone erp',
            'certificate-expiring warning soon shop',
            'certificate-expiring info auto shop',
            'certificate-unused info spare -',
            'certificate-expiring warning client -',
        ]);
    });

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

    it('reports a contract to give notice on within 90 days, and an expired one', () => {
        const s = with_({
            vendors: [
                vendor('payco', ['SaasProvider'], { dpa: true, contractEnds: '2027-06-30', notice: '4m' }),
                vendor('far', ['Maker'], { contractEnds: '2028-12-31', notice: '6m' }),
                vendor('ended', ['Maker'], { contractEnds: '2026-09-30' }),
                vendor('missed', ['Maker'], { contractEnds: '2027-01-31', notice: '3m' }),
            ],
        });
        expect(partyFindings(s, today).map((f) => `${f.code} ${f.values['vendor']} ${f.values['date']}`)).toEqual([
            'contract-notice payco 2027-02-28',
            'contract-expired ended 2026-09-30',
        ]);
    });

    it('reports a vendor that sees confidential data without a DPA, not a maker, not of a normal system', () => {
        const s = with_({
            systems: clean.systems.map((x) =>
                x.id === 'shop'
                    ? { ...x, supportBy: [vendorId('ops'), vendorId('maker')] }
                    : x.id === 'erp'
                      ? { ...x, supportBy: [vendorId('erp-ops')] }
                      : x,
            ),
            vendors: [...clean.vendors, vendor('ops', ['Support']), vendor('maker', ['Maker']), vendor('erp-ops', [])],
        });
        expect(partyFindings(s, today).map((f) => `${f.code} ${f.values['vendor']} ${f.values['items']}`)).toEqual([
            'vendor-without-dpa ops Webshop',
        ]);
    });

    it('reports a former vendor still named and an external component without a vendor', () => {
        const s = with_({
            systems: clean.systems.map((x) =>
                x.id === 'erp'
                    ? { ...x, vendor: vendorId('gone') }
                    : x.id === 'old'
                      ? { ...x, vendor: vendorId('gone') }
                      : x,
            ),
            vendors: [...clean.vendors, vendor('gone', ['Maker'], { state: 'Former' })],
            components: base.components,
        });
        expect(codes(s)).toEqual(['vendor-former gone', 'saas-without-vendor Webshop/pay']);
    });

    it('lists what a vendor makes and supports, retired systems left out', () => {
        const s = with_({
            systems: clean.systems.map((x) => (x.id === 'old' ? { ...x, vendor: vendorId('payco') } : x)),
        });
        expect(vendorRows(s).map((v) => [v.name, v.makes, v.supports])).toEqual([['payco', ['Webshop/pay'], []]]);
    });
});
