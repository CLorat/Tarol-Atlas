import { describe, expect, it } from 'vitest';
import { host, system, wireless } from './fixture';
import type { Snapshot } from './landscape';
import { ownedByTeam, personRows, teamCard, teamRows } from './teams';
import type { PeopleRow, TeamsRow } from './api';

const team = (id: string, members: string[], more: Partial<TeamsRow> = {}): TeamsRow => ({
    id,
    name: id,
    mail: null,
    chat: null,
    phone: null,
    onCall: null,
    onCallSchedule: null,
    members,
    state: 'Active',
    ...more,
});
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

// Payments owns the webshop (live) and an old shop (retired) and a host; Platform owns another host; Anna left.
const snapshot: Snapshot = {
    teams: [team('payments', ['tobias', 'anna']), team('platform', ['anna', 'jonas'], { state: 'Disbanded' })],
    reviewCampaigns: [],
    people: [
        person('tobias', { name: 'Tobias Lang' }),
        person('anna', { name: 'Anna Berg', state: 'Left' }),
        person('jonas'),
    ],
    systems: [
        system('shop', 'Webshop', 'Live', { team: 'payments' }),
        system('old', 'Old shop', 'Retired', { team: 'payments' }),
        system('none', 'Nobody'),
    ],
    hosts: [host('web-01', null, 'Active', { team: 'payments' }), host('db-01', null, 'Active', { team: 'platform' })],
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
    notes: [],
    backups: [],
    regimes: [],
    retentions: [],
    networkDevices: [],
    haGroups: [],
    devices: [],
    subsystems: [],
    deviceConnections: [],
    wirelessNetworks: [],
};

describe('teams (D-42, D-43)', () => {
    it('collects everything a team owns, also what is no longer in use', () => {
        expect(
            ownedByTeam(snapshot)
                .get('payments')
                ?.map((i) => [i.kind, i.name, i.active]),
        ).toEqual([
            ['systems', 'Old shop', false],
            ['hosts', 'web-01', true],
            ['systems', 'Webshop', true],
        ]);
    });

    it('counts what is in use per kind, and names the active members', () => {
        const rows = new Map(teamRows(snapshot).map((r) => [r.id, r]));
        expect(rows.get('payments')?.counts).toMatchObject({ systems: 1, hosts: 1, accounts: 0 });
        expect(rows.get('payments')?.members).toEqual(['Tobias Lang']);
        expect(rows.get('platform')?.counts.hosts).toBe(1);
    });

    it('counts the SSIDs a team owns, by their SSID (D-41)', () => {
        const s: Snapshot = {
            ...snapshot,
            wirelessNetworks: [
                wireless('Corp', 'Wpa3Enterprise', 'wlan', {}, { team: 'platform' }),
                wireless('Old', 'Wpa2Personal', 'wlan', {}, { team: 'platform', state: 'Retired' }),
            ],
        };
        expect(
            ownedByTeam(s)
                .get('platform')
                ?.filter((i) => i.kind === 'wirelessNetworks')
                .map((i) => i.name),
        ).toEqual(['Corp', 'Old']);
        expect(new Map(teamRows(s).map((r) => [r.id, r])).get('platform')?.counts.wirelessNetworks).toBe(1);
    });

    it("names a person's active teams", () => {
        const rows = new Map(personRows(snapshot).map((r) => [r.id, r]));
        expect(rows.get('anna')?.teams).toEqual(['payments']);
        expect(rows.get('jonas')?.teams).toEqual([]);
    });
});

describe('contact cards (D-44)', () => {
    it('names how to reach the team and its active members, sorted, with their mail and phone', () => {
        const s: Snapshot = {
            ...snapshot,
            people: [
                ...snapshot.people.slice(0, 2),
                person('jonas', { name: 'Jonas Weber', mail: 'jonas@example.com', phone: '+49 1' }),
            ],
            teams: [team('platform', ['jonas', 'anna', 'tobias'], { mail: 'platform@example.com', onCall: '24x7' })],
        };
        expect(teamCard(s, 'platform')).toMatchObject({
            mail: 'platform@example.com',
            onCall: '24x7',
            members: [
                { id: 'jonas', name: 'Jonas Weber', mail: 'jonas@example.com', phone: '+49 1' },
                { id: 'tobias', name: 'Tobias Lang', mail: '', phone: '' },
            ],
        });
        expect(teamCard(s, 'unknown')).toBeUndefined();
    });
});
