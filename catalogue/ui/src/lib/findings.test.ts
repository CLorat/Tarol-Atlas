import { describe, expect, it } from 'vitest';
import { component, framework, link, system } from './fixture';
import { count, findings, type Finding } from './findings';
import type { Snapshot } from './landscape';

const today = '2026-12-05';
const base: Snapshot = {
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

    it('reports components of retired and retiring systems', () => {
        expect(codes(withComponents(component('a', 'old', 'Webapp'), component('b', 'arc', 'Webapp')))).toEqual([
            'component-of-retired-system Intranet/a',
            'component-of-retiring-system Archive/b',
        ]);
    });

    it('ignores decommissioned components in a retired system', () => {
        expect(codes(withComponents(component('a', 'old', 'Webapp', [], 'Decommissioned')))).toEqual([]);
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

    it('reports links to retired, from decommissioned and to retiring components', () => {
        const s: Snapshot = {
            ...withComponents(
                component('gone', 'shop', 'Service', [], 'Decommissioned'),
                component('legacy', 'old', 'Service'),
                component('files', 'arc', 'Share'),
                component('own', 'arc', 'Service'),
            ),
            links: [
                ...base.links,
                link('web', 'gone', 'Calls'),
                link('web', 'legacy', 'Calls'),
                link('gone', 'db', 'Writes'),
                link('web', 'files', 'Mounts'),
                link('own', 'files', 'Mounts'),
                link('web', 'db', 'Reads', 'Removed'),
            ],
        };
        const f = findings(s, today).filter((x) => x.code.startsWith('link-'));
        expect(f.map((x) => [x.code, x.values['component'], x.values['target']])).toEqual([
            ['link-of-decommissioned', 'Webshop/gone', 'Webshop/db'],
            ['link-to-retired', 'Webshop/web', 'Webshop/gone'],
            ['link-to-retired', 'Webshop/web', 'Intranet/legacy'],
            // own (Archive) -> files (Archive): the same system, not reported
            ['link-to-retiring', 'Webshop/web', 'Archive/files'],
        ]);
        expect(f[1]!.components).toEqual(['web', 'gone']);
    });

    it('reports stores nothing active needs, and databases without an engine', () => {
        const s = withComponents(
            component('share', 'shop', 'Share'),
            component('db2', 'shop', 'Database', [['net', '10']]),
            component('gone', 'shop', 'Service', [], 'Decommissioned'),
        );
        const withLinks = { ...s, links: [...s.links, link('gone', 'share', 'Mounts')] };
        expect(codes(withLinks)).toEqual([
            'link-of-decommissioned Webshop/gone',
            'unused-database Webshop/db2',
            'unused-share Webshop/share',
            'database-without-engine Webshop/db2',
        ]);
    });

    it('reports a name used twice: systems, and components of one system', () => {
        const s: Snapshot = {
            ...withComponents(
                component('web2', 'shop', 'Service'),
                component('web3', 'old', 'Service', [], 'Decommissioned'),
            ),
            systems: [...base.systems, system('shop2', 'webshop')],
        };
        // web2 is renamed "WEB": the same name as web, case ignored; web3 has the name in another system
        const renamed: Snapshot = {
            ...s,
            components: s.components.map((c) =>
                c.id === 'web2' ? { ...c, name: 'WEB' } : c.id === 'web3' ? { ...c, name: 'web' } : c,
            ),
            links: [...s.links, link('web2', 'db', 'Reads')],
        };
        const f = findings(renamed, today).filter((x) => x.code === 'duplicate-name');
        expect(f.map((x) => [x.system, x.values['name']])).toEqual([
            ['shop2', 'webshop'],
            ['shop', 'Webshop'],
            ['shop', 'Webshop/web'],
        ]);
        expect(f[2]!.components).toEqual(['web', 'web2']);
    });

    it('counts per severity', () => {
        const list: Finding[] = findings(withComponents(component('a', 'old', 'Webapp', [['net', '9']])), today);
        expect(count(list)).toEqual({ error: 1, warning: 1, info: 0 });
    });
});
