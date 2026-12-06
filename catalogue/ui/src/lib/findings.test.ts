import { describe, expect, it } from 'vitest';
import { account, component, framework, link, offered, system, vendor } from './fixture';
import { count, findings, type Finding } from './findings';
import type { Snapshot } from './landscape';

const today = '2026-12-05';
const base: Snapshot = {
    interfaces: [],
    reported: [],
    accounts: [],
    certificates: [],
    vendors: [],
    systems: [system('shop', 'Webshop'), system('old', 'Intranet', 'Retired'), system('arc', 'Archive', 'Retiring')],
    components: [
        component('web', 'shop', 'Webapp', [['net', '10']]),
        component('db', 'shop', 'Database', [['pg', '16']]),
    ],
    frameworks: [
        framework('net', '.NET', [
            ['6', '2024-11-12'],
            ['8', '2027-05-01'],
            ['10', '2028-11-14'],
        ]),
        { ...framework('pg', 'PostgreSQL', [['16', null]]), category: 'DatabaseEngine' },
    ],
    links: [link('web', 'db', 'ReadsWrites')],
};
const codes = (s: Snapshot): string[] => findings(s, today).map((f) => `${f.code} ${f.values['component'] ?? ''}`);
const withComponents = (...extra: Snapshot['components']): Snapshot => ({
    ...base,
    components: [...base.components, ...extra],
});

describe('findings', () => {
    it('has none for a clean landscape', () => {
        expect(codes(base)).toEqual([]);
    });

    it('reports an active interface no active link reaches, not one that is reached, removed or of a decommissioned component', () => {
        const s: Snapshot = {
            ...withComponents(component('gone', 'shop', 'Service', [], 'Decommissioned')),
            interfaces: [
                offered('db', 'api'),
                offered('db', 'admin'),
                offered('db', 'old', 'Removed'),
                offered('gone', 'api'),
            ],
        };
        expect(
            findings(s, today)
                .filter((f) => f.code === 'interface-unused')
                .map((f) => f.values),
        ).toEqual([{ component: 'Webshop/db', interface: 'admin' }]);
    });

    it("shows the server's findings about components with the snapshot's labels, on their system", () => {
        const s: Snapshot = {
            ...withComponents(component('a', 'old', 'Webapp')),
            reported: [
                {
                    code: 'component-of-retired-system',
                    severity: 'Warning',
                    aggregate: 'Component',
                    id: 'a',
                    values: {},
                },
                {
                    code: 'vendor-former',
                    severity: 'Warning',
                    aggregate: 'Component',
                    id: 'web',
                    values: { vendor: 'Payco' },
                },
                // an item the snapshot doesn't hold (read between the two) is left out
                {
                    code: 'component-of-retired-system',
                    severity: 'Warning',
                    aggregate: 'Component',
                    id: 'new',
                    values: {},
                },
            ],
        };
        expect(findings(s, today).map((f) => [f.code, f.severity, f.system, f.components, f.values])).toEqual([
            ['component-of-retired-system', 'warning', 'old', ['a'], { component: 'Intranet/a', system: 'Intranet' }],
            ['vendor-former', 'warning', 'shop', ['web'], { vendor: 'Payco', item: 'Webshop/web' }],
        ]);
    });

    it('reports majors past or near their end of support, and unknown majors', () => {
        const s = withComponents(
            component('a', 'shop', 'Service', [['net', '6']]),
            component('b', 'shop', 'Service', [['net', '8']]),
            component('c', 'shop', 'Service', [['net', '9']]),
        );
        const f = findings(s, today);
        expect(f.map((x) => [x.code, x.severity, x.values['framework']])).toEqual([
            ['unknown-major', 'error', '.NET 9'],
            ['major-out-of-support', 'warning', '.NET 6'],
            ['major-support-ending', 'info', '.NET 8'],
        ]);
    });

    it("shows a link's finding on its source's system, naming both ends and the account", () => {
        const s: Snapshot = {
            ...withComponents(component('legacy', 'old', 'Service')),
            links: [...base.links, link('web', 'legacy', 'Calls')],
            reported: [
                { code: 'link-to-retired', severity: 'Warning', aggregate: 'Link', id: 'web>legacy', values: {} },
                {
                    code: 'link-with-disabled-account',
                    severity: 'Warning',
                    aggregate: 'Link',
                    id: 'web>db',
                    values: { account: 'svc-shop' },
                },
            ],
        };
        expect(findings(s, today).map((f) => [f.code, f.system, f.components, f.values])).toEqual([
            ['link-to-retired', 'shop', ['web', 'legacy'], { component: 'Webshop/web', target: 'Intranet/legacy' }],
            [
                'link-with-disabled-account',
                'shop',
                ['web', 'db'],
                { component: 'Webshop/web', target: 'Webshop/db', account: 'svc-shop' },
            ],
        ]);
    });

    it("shows an account's finding with its due date and a vendor's with the server's values", () => {
        const s: Snapshot = {
            ...base,
            accounts: [account('svc-shop', 'shop', 'Service', { rotationDays: 30, rotatedOn: '2026-10-01' })],
            vendors: [vendor('payco', ['SaasProvider'])],
            reported: [
                {
                    code: 'account-rotation-overdue',
                    severity: 'Warning',
                    aggregate: 'Account',
                    id: 'svc-shop',
                    values: { account: 'svc-shop' },
                },
                {
                    code: 'contract-expired',
                    severity: 'Warning',
                    aggregate: 'Vendor',
                    id: 'payco',
                    values: { vendor: 'payco', date: '2026-09-30' },
                },
            ],
        };
        // the client adds account-unused (no link uses it): not what this test is about
        const reported = findings(s, today).filter((f) => f.code !== 'account-unused');
        expect(reported.map((f) => [f.code, f.system, f.values])).toEqual([
            ['contract-expired', null, { vendor: 'payco', date: '2026-09-30' }],
            ['account-rotation-overdue', 'shop', { account: 'svc-shop', date: '2026-10-31' }],
        ]);
    });

    it('reports stores nothing active needs, and databases without an engine', () => {
        const s = withComponents(
            component('share', 'shop', 'Share'),
            component('db2', 'shop', 'Database', [['net', '10']]),
            component('gone', 'shop', 'Service', [], 'Decommissioned'),
        );
        const withLinks = { ...s, links: [...s.links, link('gone', 'share', 'Mounts')] };
        expect(codes(withLinks)).toEqual([
            'unused-database Webshop/db2',
            'unused-share Webshop/share',
            'database-without-engine Webshop/db2',
        ]);
    });

    it('counts per severity', () => {
        const s: Snapshot = {
            ...withComponents(component('a', 'old', 'Webapp', [['net', '9']])),
            reported: [
                {
                    code: 'component-of-retired-system',
                    severity: 'Warning',
                    aggregate: 'Component',
                    id: 'a',
                    values: {},
                },
            ],
        };
        const list: Finding[] = findings(s, today);
        expect(count(list)).toEqual({ error: 1, warning: 1, info: 0 });
    });
});
