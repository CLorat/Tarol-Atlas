import { describe, expect, it } from 'vitest';
import { account, clientNetwork, identityProvider, signIn, site, system } from './fixture';
import { identityProviderRows, signInRows, systemSignIns } from './identity';
import type { Snapshot } from './landscape';

// AD corp in Frankfurt; Entra takes its users from AD and trusts it; the customer IdP trusts Entra. The shop's staff sign in
// through Entra (which asks for MFA), its customers through the customer IdP; the archive's staff with its own passwords,
// the warehouse's through AD (no MFA, and a removed way in that asked for it).
const snapshot: Snapshot = {
    teams: [],
    people: [],
    reviewCampaigns: [],
    systems: [
        system('shop', 'Webshop'),
        system('archive', 'Document Archive'),
        system('wms', 'Warehouse'),
        system('erp', 'ERP'),
    ],
    components: [],
    frameworks: [],
    interfaces: [],
    links: [],
    accounts: [
        account('svc-wms', null, 'Service', { identityProvider: 'ad' }),
        account('svc-old', null, 'Service', { identityProvider: 'ad', state: 'Disabled' }),
        account('svc-shop', null, 'Service', { identityProvider: 'entra' }),
    ],
    certificates: [],
    vendors: [],
    hosts: [],
    sites: [site('fra', 'DataCentre', { name: 'Frankfurt DC' })],
    siteConnections: [],
    segments: [],
    clientNetworks: [
        clientNetwork('Admins', 'Internal', true, {}, { identityProvider: 'entra' }),
        clientNetwork('Gone', 'Internal', true, {}, { identityProvider: 'entra', state: 'Retired' }),
    ],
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
    identityProviders: [
        identityProvider('ad', 'ActiveDirectory', { name: 'AD corp', site: 'fra' }),
        identityProvider('entra', 'EntraId', {
            name: 'Entra ID',
            cloud: true,
            mfa: true,
            syncedFrom: ['ad'],
            trusts: ['ad'],
        }),
        identityProvider('customers', 'OtherIdp', {
            name: 'Customer login',
            trusts: ['entra'],
            product: 'Keycloak 24',
        }),
        identityProvider('archive', 'Local', { name: 'Archive users', state: 'Retired' }),
        identityProvider('own', 'Local', { name: 'Archive passwords' }),
    ],
    signIns: [
        signIn('s1', 'shop', 'entra'),
        signIn('s2', 'shop', 'customers', { users: 'Customers' }),
        signIn('s3', 'archive', 'own', { protocol: 'LocalPassword', local: true, sso: false }),
        signIn('s4', 'wms', 'ad', { protocol: 'Kerberos' }),
        signIn('s5', 'wms', 'customers', { mfa: true, state: 'Removed' }),
        signIn('s6', 'erp', 'customers', { users: 'Partners', mfa: true }),
    ],
};

describe('identity providers', () => {
    const rows = new Map(identityProviderRows(snapshot).map((r) => [r.id, r]));

    it('names where each runs: a site, the cloud or nothing', () => {
        expect([...rows.values()].map((r) => [r.name, r.site, r.cloud])).toEqual([
            ['AD corp', 'Frankfurt DC', false],
            ['Entra ID', '', true],
            ['Customer login', '', false],
            ['Archive users', '', false],
            ['Archive passwords', '', false],
        ]);
    });

    it('names whom it takes users from and trusts, and who takes users from it or trusts it', () => {
        expect(rows.get('entra')).toMatchObject({
            syncedFrom: ['AD corp'],
            trusts: ['AD corp'],
            trustedBy: ['Customer login'],
        });
        expect(rows.get('ad')).toMatchObject({ syncedFrom: [], syncedTo: ['Entra ID'], trustedBy: ['Entra ID'] });
        expect(rows.get('customers')).toMatchObject({
            trusts: ['Entra ID'],
            syncedTo: [],
            trustedBy: [],
            product: 'Keycloak 24',
        });
    });
});

describe('sign-ins (D-31)', () => {
    it("names a provider's systems: those with an active way in through it", () => {
        const rows = new Map(identityProviderRows(snapshot).map((r) => [r.id, r]));
        expect(rows.get('customers')?.systems).toEqual(['ERP', 'Webshop']);
        expect(rows.get('ad')?.systems).toEqual(['Warehouse']);
        expect(rows.get('archive')?.systems).toEqual([]);
    });

    it('asks for a second factor itself, through its provider, or not at all', () => {
        const mfa = new Map(signInRows(snapshot).map((r) => [r.id, r.mfa]));
        expect([mfa.get('s1'), mfa.get('s4'), mfa.get('s6')]).toEqual(['provider', 'none', 'own']);
    });

    it("sums a system's ways in: its providers, own passwords, and staff without MFA", () => {
        const by = systemSignIns(snapshot);
        expect(by.get('shop')).toMatchObject({
            providers: ['Customer login', 'Entra ID'],
            ownPasswords: false,
            staffMfa: 'yes',
        });
        expect(by.get('archive')).toMatchObject({
            providers: ['Archive passwords'],
            ownPasswords: true,
            staffMfa: 'no',
        });
        // the removed way in through the customer IdP doesn't count
        expect(by.get('wms')).toMatchObject({ providers: ['AD corp'], staffMfa: 'no' });
        expect(by.get('erp')).toMatchObject({ staffMfa: null });
    });
});

describe('what depends on a provider (D-33)', () => {
    it('names its active accounts and the active client networks signing in through it', () => {
        const rows = new Map(identityProviderRows(snapshot).map((r) => [r.id, r]));
        expect(rows.get('ad')).toMatchObject({ accounts: ['svc-wms'], clientNetworks: [] });
        expect(rows.get('entra')).toMatchObject({ accounts: ['svc-shop'], clientNetworks: ['Admins'] });
    });
});
