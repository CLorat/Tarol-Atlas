import { describe, expect, it } from 'vitest';
import type { RetentionsRow } from './api';
import { system } from './fixture';
import type { Snapshot } from './landscape';
import { periodParts, retentionRows } from './retention';

// Retention (D-37): every category a system holds, with its recorded retention or none; the regimes it falls under.
const kept = (
    systemId: string,
    category: RetentionsRow['category'],
    more: Partial<RetentionsRow> = {},
): RetentionsRow => ({
    id: `${systemId}/${category}`,
    system: systemId,
    category,
    kind: 'Fixed',
    months: 36,
    basis: null,
    note: null,
    deletion: 'Manual',
    state: 'Recorded',
    ...more,
});
const snapshot: Snapshot = {
    teams: [],
    people: [],
    reviewCampaigns: [],
    interfaces: [],
    systems: [
        system('crm', 'CRM', 'Live', { dataCategories: ['PersonalData'], regimes: ['gdpr'] }),
        system('wms', 'Warehouse', 'Live', { dataCategories: ['PersonalData', 'FinancialData'], regimes: ['gdpr'] }),
        system('shop', 'Webshop', 'Live', { dataCategories: ['PaymentCardData'], regimes: ['pci', 'gdpr'] }),
        system('old', 'Intranet', 'Retired', { dataCategories: ['Credentials'] }),
    ],
    components: [],
    frameworks: [],
    links: [],
    accounts: [],
    certificates: [],
    vendors: [],
    sites: [],
    siteConnections: [],
    clientNetworks: [],
    segments: [],
    hosts: [],
    identityProviders: [],
    signIns: [],
    maintenanceWindows: [],
    notes: [],
    backups: [],
    regimes: [
        { id: 'gdpr', name: 'GDPR', team: null, description: null, state: 'Active', systems: [] },
        { id: 'pci', name: 'PCI DSS', team: null, description: null, state: 'Active', systems: [] },
    ],
    networkDevices: [],
    deviceConnections: [],
    wirelessNetworks: [],
    haGroups: [],
    devices: [],
    subsystems: [],
    retentions: [
        kept('crm', 'PersonalData'),
        kept('shop', 'PaymentCardData', { kind: 'UntilPurposeEnds', months: null, note: 'Until the order ships' }),
        // cleared: as if none were recorded
        kept('wms', 'FinancialData', { state: 'Cleared' }),
        // recorded for a category the CRM no longer says it holds
        kept('crm', 'TradeSecrets'),
    ],
};

describe('retention', () => {
    const rows = retentionRows(snapshot);
    const byId = new Map(rows.map((r) => [r.id, r]));

    it('gives every category a system holds a row, with its retention or none, and leaves retired systems out', () => {
        expect(rows.map((r) => r.id)).toEqual([
            'crm/PersonalData',
            'crm/TradeSecrets',
            'wms/PersonalData',
            'wms/FinancialData',
            'shop/PaymentCardData',
        ]);
        expect(byId.get('crm/PersonalData')?.retention).toMatchObject({ months: 36, deletion: 'Manual' });
        expect(byId.get('shop/PaymentCardData')?.retention).toMatchObject({ kind: 'UntilPurposeEnds' });
        expect(byId.get('wms/FinancialData')?.retention).toBeNull();
    });

    it('answers "which systems hold personal data without a retention period?"', () => {
        expect(rows.filter((r) => r.personal && !r.retention).map((r) => r.system)).toEqual(['Warehouse']);
    });

    it('names the regimes of each row, and a retention of a category no longer held', () => {
        expect(byId.get('shop/PaymentCardData')?.regimes).toEqual(['GDPR', 'PCI DSS']);
        expect(byId.get('crm/TradeSecrets')).toMatchObject({ held: false, personal: false });
        expect(byId.get('crm/PersonalData')).toMatchObject({ held: true, personal: true });
    });

    it('says a period in years when it is whole years', () => {
        expect(periodParts(120)).toEqual({ years: 10 });
        expect(periodParts(18)).toEqual({ months: 18 });
    });
});
