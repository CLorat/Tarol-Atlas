import { describe, expect, it } from 'vitest';
import { component, link, system } from './fixture';
import { componentRows, suggestedConfidentiality, systemRows, type Snapshot } from './landscape';

// The data a system holds (D-35): its categories travel along the links to the components that read them or are written
// with them, each with the systems it comes from; data suggests a confidentiality, and personal data outside production
// is named. Nothing is reported (D-22).
const snapshot: Snapshot = {
    teams: [],
    people: [],
    reviewCampaigns: [],
    interfaces: [],
    systems: [
        system('crm', 'CRM', 'Live', { dataClassification: 'Confidential', dataCategories: ['PersonalData'] }),
        system('hr', 'HR', 'Live', {
            dataClassification: 'StrictlyConfidential',
            dataCategories: ['SpecialPersonalData', 'PersonalData'],
            confidentiality: 'High',
        }),
        system('bi', 'Reporting', 'Live', { dataCategories: ['FinancialData'] }),
        system('crm-test', 'CRM Test', 'Live', { environment: 'QaTest', dataCategories: ['PersonalData'] }),
        system('lab', 'Lab', 'Live', { environment: 'Development' }),
    ],
    components: [
        component('crm-db', 'crm', 'Database'),
        component('crm-api', 'crm', 'Service'),
        component('hr-db', 'hr', 'Database'),
        component('etl', 'bi', 'Service'),
        component('dwh', 'bi', 'Database'),
        component('portal', 'bi', 'Webapp'),
        component('lab-etl', 'lab', 'Service'),
        component('old', 'lab', 'Service', [], 'Decommissioned'),
    ],
    frameworks: [],
    links: [
        // the ETL reads the CRM's and HR's databases and writes the warehouse; the portal reads the warehouse
        link('etl', 'crm-db', 'Reads'),
        link('etl', 'hr-db', 'Reads'),
        link('etl', 'dwh', 'Writes'),
        link('portal', 'dwh', 'Reads'),
        // the CRM's API reads and writes its database; a call to the portal brings its data back
        link('crm-api', 'crm-db', 'ReadsWrites'),
        link('lab-etl', 'portal', 'Calls'),
        // a decommissioned component's link carries nothing, nor a removed link
        link('old', 'hr-db', 'Reads'),
        link('crm-db', 'lab-etl', 'Writes', 'Removed'),
    ],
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
    regimes: [],
    networkDevices: [],
    deviceConnections: [],
    wirelessNetworks: [],
    haGroups: [],
    devices: [],
    subsystems: [],
    retentions: [],
};

describe('data', () => {
    const rows = new Map(componentRows(snapshot).map((r) => [r.id, r]));
    const held = (id: string) => rows.get(id)?.data.map((d) => [d.category, d.systems, d.own]);

    it("gives every component its own system's categories", () => {
        expect(held('crm-db')).toEqual([['PersonalData', ['CRM'], true]]);
        expect(held('etl')).toContainEqual(['FinancialData', ['Reporting'], true]);
    });

    it('carries categories to what reads them and to what is written with them, along every chain of links', () => {
        // the ETL reads the CRM and HR; the warehouse it writes holds their data; the portal reads it there
        expect(held('dwh')).toEqual([
            ['PersonalData', ['CRM', 'HR'], false],
            ['SpecialPersonalData', ['HR'], false],
            ['FinancialData', ['Reporting'], true],
        ]);
        expect(held('portal')).toEqual(held('dwh'));
        // a call brings the target's data back: the lab's ETL sees what the portal shows
        expect(held('lab-etl')?.map(([k]) => k)).toEqual(['PersonalData', 'SpecialPersonalData', 'FinancialData']);
    });

    it('carries nothing against the direction, nor over a removed link or from a decommissioned component', () => {
        // the CRM's database is read, not written by the ETL: it gets none of Reporting's data
        expect(held('crm-db')).toEqual([['PersonalData', ['CRM'], true]]);
        expect(held('hr-db')?.map(([k]) => k)).toEqual(['PersonalData', 'SpecialPersonalData']);
    });

    it('suggests the confidentiality the data asks for; a column marks where the need is lower', () => {
        expect(suggestedConfidentiality(null, [])).toBe('Normal');
        expect(suggestedConfidentiality('Internal', [])).toBe('Normal');
        expect(suggestedConfidentiality('Confidential', [])).toBe('High');
        expect(suggestedConfidentiality('Internal', ['PersonalData'])).toBe('High');
        expect(suggestedConfidentiality(null, ['PaymentCardData'])).toBe('VeryHigh');
        const systems = new Map(systemRows(snapshot).map((r) => [r.id, r]));
        // HR holds special categories with confidentiality high: very high is suggested
        expect(systems.get('hr')).toMatchObject({ confidentiality: 'High', dataSuggests: 'VeryHigh' });
        // the warehouse inherits HR's special categories
        expect(rows.get('dwh')?.dataSuggests).toBe('VeryHigh');
    });

    it('names personal data held outside production', () => {
        const systems = new Map(systemRows(snapshot).map((r) => [r.id, r.personalOutsideProduction]));
        expect(systems.get('crm-test')).toEqual(['PersonalData']);
        expect(systems.get('crm')).toEqual([]);
        expect(systems.get('lab')).toEqual([]);
    });
});
