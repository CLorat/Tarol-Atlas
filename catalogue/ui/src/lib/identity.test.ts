import { describe, expect, it } from 'vitest';
import { identityProvider, site } from './fixture';
import { identityProviderRows } from './identity';
import type { Snapshot } from './landscape';

// AD corp in Frankfurt; Entra takes its users from AD and trusts it; the customer IdP trusts Entra.
const snapshot: Snapshot = {
    systems: [],
    components: [],
    frameworks: [],
    interfaces: [],
    links: [],
    accounts: [],
    certificates: [],
    vendors: [],
    hosts: [],
    sites: [site('fra', 'DataCentre', { name: 'Frankfurt DC' })],
    siteConnections: [],
    segments: [],
    clientNetworks: [],
    maintenanceWindows: [],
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
