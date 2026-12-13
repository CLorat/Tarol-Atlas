import { describe, expect, it } from 'vitest';
import type { PeopleRow, TeamsRow } from './api';
import { emptySnapshot, host, system } from './fixture';
import type { Snapshot } from './landscape';
import { myLandscape, personFor } from './me';

const person = (id: string, more: Partial<PeopleRow> = {}): PeopleRow => ({
    id,
    name: id,
    mail: null,
    phone: null,
    identityProvider: null,
    login: null,
    state: 'Active',
    ...more,
});
const team = (id: string, members: string[], state: TeamsRow['state'] = 'Active'): TeamsRow => ({
    id,
    name: id,
    mail: null,
    chat: null,
    phone: null,
    onCall: null,
    onCallSchedule: null,
    members,
    state,
});

// Anna is in Platform and Security (and an old team); Platform owns a host and the shop, Security the shop too.
const snapshot: Snapshot = {
    ...emptySnapshot,
    people: [
        person('anna', { name: 'Anna Berg', mail: 'anna.berg@example.com', login: 'CORP\\aberg' }),
        person('jonas', { name: 'Jonas Weber', mail: 'jonas@example.com' }),
        person('left', { name: 'dev', state: 'Left' }),
    ],
    teams: [team('Platform', ['anna', 'jonas']), team('Security', ['anna']), team('Old', ['anna'], 'Disbanded')],
    systems: [
        system('shop', 'Webshop', 'Live', { team: 'Platform' }),
        system('old', 'Old shop', 'Retired', { team: 'Platform' }),
    ],
    hosts: [host('web-01', null, 'Active', { team: 'Security' }), host('db-01', null, 'Active', { team: 'Old' })],
    components: [],
    frameworks: [],
    interfaces: [],
    links: [],
    accounts: [],
    certificates: [],
    vendors: [],
    sites: [],
    siteConnections: [],
    segments: [],
    clientNetworks: [],
    identityProviders: [],
    signIns: [],
    maintenanceWindows: [],
    regimes: [],
    retentions: [],
    networkDevices: [],
    haGroups: [],
    deviceConnections: [],
    wirelessNetworks: [],
    subsystems: [],
    devices: [],
    notes: [],
    backups: [],
};

describe('who is signed in (D-45)', () => {
    it('is found by the login, then the mail, then the name, case ignored', () => {
        expect(personFor(snapshot, { subject: 'corp\\ABERG' })?.id).toBe('anna');
        expect(personFor(snapshot, { subject: 'Jonas@Example.com' })?.id).toBe('jonas');
        expect(personFor(snapshot, { subject: 'x', mail: 'anna.berg@example.com' })?.id).toBe('anna');
        expect(personFor(snapshot, { subject: 'x', name: 'Jonas Weber' })?.id).toBe('jonas');
    });

    it('is nobody when no active person matches (the development sign-in is "dev")', () => {
        expect(personFor(snapshot, { subject: 'dev' })).toBeUndefined();
    });
});

describe('my landscape (D-45)', () => {
    it("names the person's active teams and what they own in use, each item once", () => {
        const mine = myLandscape(snapshot, 'anna');
        expect(mine.teams.map((t) => t.name)).toEqual(['Platform', 'Security']);
        expect(mine.owned.map((i) => [i.kind, i.name])).toEqual([
            ['hosts', 'web-01'],
            ['systems', 'Webshop'],
        ]);
    });
});
