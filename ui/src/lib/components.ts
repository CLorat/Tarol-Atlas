// D-27: devices, applications and data stores, and the interfaces between them. Retiring a component can't ask whether an
// active interface still connects it, because that asks two columns of the interfaces (from and to, Tarol-Language 40), so
// an active interface with an end that is no longer used is a to-do: retire the interface, or the component was retired too
// early.
import type { ApplicationsRow, DataStoresRow, DevicesRow, InterfacesRow } from './api';

/** An active interface whose end is no longer used, with that end's name. */
export interface DanglingInterface {
    readonly id: string;
    readonly name: string;
    readonly component: string;
}

export function interfacesToRetired(
    interfaces: readonly InterfacesRow[],
    devices: readonly DevicesRow[],
    applications: readonly ApplicationsRow[],
    dataStores: readonly DataStoresRow[],
): readonly DanglingInterface[] {
    const retired = new Map<string, string>();
    for (const c of [...devices, ...applications, ...dataStores]) if (c.state === 'Retired') retired.set(c.id, c.name);
    const ends = (i: InterfacesRow) =>
        [i.fromDevice, i.fromApplication, i.fromDataStore, i.toDevice, i.toApplication, i.toDataStore].filter(
            (e): e is string => e !== null,
        );
    return interfaces
        .filter((i) => i.state === 'Active')
        .flatMap((i) =>
            ends(i)
                .filter((e) => retired.has(e))
                .map((e) => ({ id: i.id, name: i.name, component: retired.get(e) ?? '' })),
        )
        .sort((a, b) => a.name.localeCompare(b.name) || a.component.localeCompare(b.component));
}
