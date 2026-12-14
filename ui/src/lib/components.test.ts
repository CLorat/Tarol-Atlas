import { describe, expect, it } from 'vitest';
import type { ApplicationsRow, DataStoresRow, DevicesRow, InterfacesRow } from './api';
import { interfacesToRetired } from './components';

const device = (name: string, state: DevicesRow['state'] = 'InUse'): DevicesRow =>
    ({ id: name, name, state }) as DevicesRow;
const application = (name: string, state: ApplicationsRow['state'] = 'InUse'): ApplicationsRow =>
    ({ id: name, name, state }) as ApplicationsRow;
const store = (name: string, state: DataStoresRow['state'] = 'InUse'): DataStoresRow =>
    ({ id: name, name, state }) as DataStoresRow;
const link = (
    name: string,
    ends: Partial<Pick<InterfacesRow, 'fromDevice' | 'fromApplication' | 'toApplication' | 'toDataStore'>>,
    state: InterfacesRow['state'] = 'Active',
): InterfacesRow =>
    ({
        id: name,
        name,
        fromDevice: null,
        fromApplication: null,
        fromDataStore: null,
        toDevice: null,
        toApplication: null,
        toDataStore: null,
        ...ends,
        state,
    }) as InterfacesRow;

describe('interfaces to retired components', () => {
    it('lists the active interfaces with an end no longer used, on either side (D-27)', () => {
        const dangling = interfacesToRetired(
            [
                link('Scale to WMS', { fromDevice: 'Old scale', toApplication: 'WMS core' }),
                link('WMS to its database', { fromApplication: 'WMS core', toDataStore: 'Old database' }),
                link('Sensor to server', { fromDevice: 'Sensor', toApplication: 'Server' }),
                link('Gone', { fromDevice: 'Old scale', toApplication: 'WMS core' }, 'Retired'),
            ],
            [device('Old scale', 'Retired'), device('Sensor')],
            [application('WMS core'), application('Server')],
            [store('Old database', 'Retired')],
        );
        expect(dangling).toEqual([
            { id: 'Scale to WMS', name: 'Scale to WMS', component: 'Old scale' },
            { id: 'WMS to its database', name: 'WMS to its database', component: 'Old database' },
        ]);
    });
});
