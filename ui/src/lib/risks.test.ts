import { describe, expect, it } from 'vitest';
import type { RegimesRow, RisksRow } from './api';
import { acceptable, actionRequired, defaults, inherited, register, thresholds, type AssetLists } from './risks';

const regime = (id: string, actionRpn: number | null = null, actionSeverity: number | null = null): RegimesRow => ({
    id,
    name: id.toUpperCase(),
    kind: 'Law',
    reference: null,
    owner: 'o',
    state: 'Active',
    actionRpn,
    actionSeverity,
    acceptableRpn: null,
});

const risk = (
    id: string,
    s: number,
    o: number,
    d: number,
    regimes: string[],
    on: Partial<RisksRow> = {},
): RisksRow => ({
    id,
    title: `Risk ${id}`,
    spaceType: null,
    systemType: null,
    hostType: null,
    equipmentType: null,
    dataStoreType: null,
    accountType: null,
    characteristic: null,
    space: null,
    technicalSystem: null,
    application: null,
    host: null,
    equipment: null,
    dataStore: null,
    account: null,
    vpn: null,
    regimes,
    owner: 'team',
    severity: s,
    occurrence: o,
    detection: d,
    treatment: null,
    acceptedBy: null,
    acceptedOn: null,
    justification: null,
    reducedBy: [],
    residualSeverity: null,
    residualOccurrence: null,
    residualDetection: null,
    state: 'Open',
    ...on,
});

const none: AssetLists = {
    spaces: [],
    spaceCharacteristics: [],
    systems: [],
    systemCharacteristics: [],
    applications: [],
    hosts: [],
    hostCharacteristics: [],
    equipment: [],
    dataStores: [],
    accounts: [],
    vpns: [],
};

describe('risk register', () => {
    it('falls back to RPN 100, severity 9 and residual 60 for a regime without thresholds', () => {
        expect(thresholds(regime('iso'))).toEqual(defaults);
    });

    // ICH Q9(R1): not the number alone; a high severity requires action whatever the number
    it('requires action from the RPN or from the severity', () => {
        const t = thresholds(regime('iso'));
        expect(actionRequired({ severity: 5, occurrence: 5, detection: 4 }, t)).toBe(true); // 100
        expect(actionRequired({ severity: 9, occurrence: 1, detection: 1 }, t)).toBe(true); // severity
        expect(actionRequired({ severity: 8, occurrence: 3, detection: 4 }, t)).toBe(false); // 96
    });

    it('judges one risk per regime, each by its own thresholds', () => {
        const [row] = register([risk('r', 8, 3, 4, ['iso', 'gdp'])], [regime('iso'), regime('gdp', 80, 8)], {
            systems: [],
            spaces: [],
        });
        expect(row?.rpn).toBe(96);
        expect(row?.regimes.map((g) => `${g.name} ${String(g.actionRequired)}`)).toEqual(['GDP true', 'ISO false']);
        expect(row?.actionRequired).toBe(true);
    });

    it('gives an asset the risks of its type and of each characteristic it carries', () => {
        const rows = register(
            [
                risk('type', 5, 5, 5, ['iso'], { hostType: 'vmware', hostTypeName: 'VMware VM' }),
                risk('char', 5, 5, 5, ['iso'], { characteristic: 'gxp', characteristicName: 'GxP-relevant' }),
                risk('own', 5, 5, 5, ['iso'], { host: 'h1', hostName: 'tms-app-01' }),
                risk('other', 5, 5, 5, ['iso'], { host: 'h2', hostName: 'wms-app-01' }),
            ],
            [regime('iso')],
            { systems: [], spaces: [] },
        );
        const host = { id: 'h1', name: 'tms-app-01', type: 'vmware', state: 'InUse' } as AssetLists['hosts'][number];
        const carried = inherited(rows, {
            ...none,
            hosts: [host],
            hostCharacteristics: [{ id: 'h1', name: 'tms-app-01', characteristics: ['gxp'], state: 'InUse' }],
        });
        expect(carried.map((c) => `${c.risk.id} ${c.via.kind}`).sort()).toEqual([
            'char characteristic',
            'own own',
            'type type',
        ]);
    });

    it('puts a risk on a VPN on that VPN, which inherits nothing (D-101)', () => {
        const rows = register(
            [
                risk('stolen', 8, 3, 5, ['iso'], { vpn: 'v1', vpnName: 'Staff remote access' }),
                risk('type', 5, 5, 5, ['iso'], { hostType: 'vmware', hostTypeName: 'VMware VM' }),
            ],
            [regime('iso')],
            { systems: [], spaces: [] },
        );
        const vpn = { id: 'v1', name: 'Staff remote access', state: 'Active' } as AssetLists['vpns'][number];
        const carried = inherited(rows, { ...none, vpns: [vpn] });
        expect(carried.map((c) => [c.asset.kind, c.asset.href, c.risk.id, c.via.kind])).toEqual([
            ['VPN', '#/vpns/v1', 'stolen', 'own'],
        ]);
    });
});

describe('residual risk (D-85)', () => {
    it('is acceptable to a regime at or below its acceptable residual, and below its action severity', () => {
        const t = thresholds(regime('gdp', 80, 8));
        const gdp = { ...t, acceptableRpn: 40 };
        expect(acceptable({ severity: 7, occurrence: 3, detection: 2, rpn: 42 }, gdp)).toBe(false); // 42 > 40
        expect(acceptable({ severity: 7, occurrence: 2, detection: 2, rpn: 28 }, gdp)).toBe(true);
        expect(acceptable({ severity: 9, occurrence: 2, detection: 2, rpn: 36 }, gdp)).toBe(false); // severity 9 >= 8
    });

    it('judges the residual per regime, by each one’s thresholds', () => {
        const [row] = register(
            [
                risk('r', 8, 4, 5, ['iso', 'gdp'], {
                    reducedBy: ['q'],
                    residualSeverity: 7,
                    residualOccurrence: 3,
                    residualDetection: 2,
                }),
            ],
            [regime('iso'), { ...regime('gdp', 80, 8), acceptableRpn: 40 }],
            { systems: [], spaces: [] },
        );
        expect(row?.residual?.rpn).toBe(42);
        expect(row?.regimes.map((g) => `${g.name} ${String(g.residualAcceptable)}`)).toEqual(['GDP false', 'ISO true']);
    });
});
